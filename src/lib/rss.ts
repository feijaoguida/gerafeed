import { gunzipSync } from "node:zlib";
import Parser from "rss-parser";
import { prisma } from "@/lib/prisma";
import { scrapeArticleContent } from "@/lib/scraper";
import { validateSafeRemoteUrl } from "@/lib/affiliate/ssrf";
import {
  discoverAlternateFeedUrls,
  discoverWordPressApiRoot,
  extractItemsFromHtmlListing,
  isHtmlDocument,
  parseWordPressPostsJson,
} from "./rss-html-discovery";

const RSS_FETCH_TIMEOUT_MS = 10000;
const RSS_MAX_REDIRECTS = 5;
const MIN_SUFFICIENT_DISCOVERED_ITEMS = 3;
const RSS_USER_AGENT = "Mozilla/5.0 (compatible; NewsCurator/1.0)";
const RSS_ACCEPT_HEADER =
  "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, text/html;q=0.8, */*;q=0.7";


export interface ExtractedRssItem {
  originalUrl: string;
  originalTitle: string;
  originalDescription: string | null;
  originalImageUrl: string | null;
  originalPublishedAt: Date | null;
  sourceId: string;
}

type CustomItem = {
  "media:content"?: Array<{ $: { url?: string } }> | { $: { url?: string } };
  "media:thumbnail"?: { $: { url?: string } };
  "itunes:image"?: { $: { href?: string } };
  enclosure?: { url?: string; type?: string };
  contentSnippet?: string;
  content?: string;
  description?: string;
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  timeout: 10000,
  customFields: {
    item: [
      ["media:content", "media:content", { keepArray: true }],
      ["media:thumbnail", "media:thumbnail"],
      ["itunes:image", "itunes:image"],
    ],
  },
});

function extractImageUrl(item: Parser.Item & CustomItem): string | null {
  // 1. Enclosure check
  if (item.enclosure?.url) {
    const url = item.enclosure.url;
    const type = item.enclosure.type || "";
    if (type.startsWith("image/") || url.match(/\.(jpg|jpeg|png|gif|webp|svg)/i)) {
      return url;
    }
  }

  // 2. Media content check
  if (item["media:content"]) {
    const media = item["media:content"];
    if (Array.isArray(media) && media.length > 0 && media[0]?.$?.url) {
      return media[0].$.url;
    } else if (!Array.isArray(media) && media.$?.url) {
      return media.$.url;
    }
  }

  // 3. Media thumbnail check
  if (item["media:thumbnail"]?.$?.url) {
    return item["media:thumbnail"].$.url;
  }

  // 4. iTunes image check
  if (item["itunes:image"]?.$?.href) {
    return item["itunes:image"].$.href;
  }

  // 5. Extract from HTML content/description
  const htmlContent = item.content || item.description || "";
  const imgMatch = htmlContent.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1]) {
    return imgMatch[1];
  }

  return null;
}

function decodeXmlBuffer(rawBuffer: Buffer, contentType: string | null): string {
  // Defensive gzip decompression in case a server sends raw gzip bytes without Content-Encoding
  const buffer =
    rawBuffer.length >= 2 && rawBuffer[0] === 0x1f && rawBuffer[1] === 0x8b
      ? gunzipSync(rawBuffer)
      : rawBuffer;

  let charset = "utf-8";
  const contentTypeMatch = contentType?.match(/charset\s*=\s*["']?([^"';\s]+)/i);
  if (contentTypeMatch?.[1]) {
    charset = contentTypeMatch[1].trim();
  } else {
    const headerSample = buffer.subarray(0, 256).toString("latin1");
    const xmlEncodingMatch = headerSample.match(/<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i);
    if (xmlEncodingMatch?.[1]) {
      charset = xmlEncodingMatch[1].trim();
    }
  }

  let decoded: string;
  try {
    decoded = new TextDecoder(charset).decode(buffer);
  } catch {
    decoded = new TextDecoder("utf-8").decode(buffer);
  }

  return decoded.replace(/^\uFEFF/, "");
}

interface RemoteDocument {
  text: string;
  finalUrl: string;
  contentType: string | null;
}

async function fetchRemoteDocument(
  initialUrl: string,
  acceptHeader: string = RSS_ACCEPT_HEADER
): Promise<RemoteDocument> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RSS_FETCH_TIMEOUT_MS);

  try {
    let currentUrl = initialUrl;

    for (let redirectCount = 0; redirectCount <= RSS_MAX_REDIRECTS; redirectCount++) {
      await validateSafeRemoteUrl(currentUrl);

      const response = await fetch(currentUrl, {
        method: "GET",
        headers: {
          "User-Agent": RSS_USER_AGENT,
          Accept: acceptHeader,
        },
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => {});

        if (!location) {
          throw new Error(`Status code ${response.status}`);
        }
        if (redirectCount === RSS_MAX_REDIRECTS) {
          throw new Error("Too many redirects");
        }

        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new Error(`Status code ${response.status}`);
      }

      const rawBuffer = Buffer.from(await response.arrayBuffer());
      const contentType = response.headers.get("content-type");
      return {
        text: decodeXmlBuffer(rawBuffer, contentType),
        finalUrl: currentUrl,
        contentType,
      };
    }

    throw new Error("Too many redirects");
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeParsedFeed(
  feed: Parser.Output<CustomItem>,
  sourceId: string
): ExtractedRssItem[] {
  const items: ExtractedRssItem[] = [];

  for (const item of feed.items) {
    const link = item.link || item.guid;
    const title = item.title;

    if (!link || !title) continue;

    const rawDescription =
      item.contentSnippet || item.summary || item.content || item.description || "";
    // Strip HTML tags for clean description if needed
    const cleanDescription = rawDescription.replace(/<[^>]*>/g, "").trim() || null;

    let publishedAt: Date | null = null;
    if (item.isoDate) {
      publishedAt = new Date(item.isoDate);
    } else if (item.pubDate) {
      publishedAt = new Date(item.pubDate);
    }

    const imageUrl = extractImageUrl(item);

    items.push({
      originalUrl: link.trim(),
      originalTitle: title.trim(),
      originalDescription: cleanDescription,
      originalImageUrl: imageUrl,
      originalPublishedAt: publishedAt && !isNaN(publishedAt.getTime()) ? publishedAt : null,
      sourceId,
    });
  }

  return items;
}

async function tryParseRssFeedUrl(
  feedUrl: string,
  sourceId: string
): Promise<ExtractedRssItem[]> {
  try {
    const doc = await fetchRemoteDocument(feedUrl);
    if (isHtmlDocument(doc.text, doc.contentType)) {
      return [];
    }
    const feed = await parser.parseString(doc.text);
    return normalizeParsedFeed(feed, sourceId);
  } catch (error) {
    console.warn(`[RSS] Falha ao ler feed descoberto em ${feedUrl}:`, error);
    return [];
  }
}

async function discoverItemsFromHtmlPage(
  html: string,
  finalUrl: string,
  sourceId: string
): Promise<ExtractedRssItem[]> {
  let bestItems: ExtractedRssItem[] = [];
  const triedFeedUrls = new Set<string>();

  // Layer 1: RSS/Atom <link rel="alternate"> auto-discovery
  const feedUrls = discoverAlternateFeedUrls(html, finalUrl).slice(0, 2);
  for (const feedUrl of feedUrls) {
    triedFeedUrls.add(feedUrl);
    const items = await tryParseRssFeedUrl(feedUrl, sourceId);
    if (items.length > bestItems.length) {
      bestItems = items;
    }
    if (bestItems.length >= MIN_SUFFICIENT_DISCOVERED_ITEMS) {
      return bestItems;
    }
  }

  // Layer 2: WordPress REST API (api.w.org)
  const wpApiRoot = discoverWordPressApiRoot(html, finalUrl);
  if (wpApiRoot) {
    try {
      const wpPostsUrl = `${wpApiRoot.replace(/\/+$/, "")}/wp/v2/posts?per_page=15&_embed`;
      const wpDoc = await fetchRemoteDocument(wpPostsUrl, "application/json");
      const wpItems = parseWordPressPostsJson(wpDoc.text, sourceId);
      if (wpItems.length > bestItems.length) {
        bestItems = wpItems;
      }
      if (bestItems.length >= MIN_SUFFICIENT_DISCOVERED_ITEMS) {
        return bestItems;
      }
    } catch (error) {
      console.warn(`[RSS] Falha ao consultar WP REST API em ${wpApiRoot}:`, error);
    }
  }

  // Layer 3: Generic HTML listing extraction
  const htmlItems = extractItemsFromHtmlListing(html, finalUrl, sourceId);
  if (htmlItems.length > bestItems.length) {
    bestItems = htmlItems;
  }
  if (bestItems.length >= MIN_SUFFICIENT_DISCOVERED_ITEMS) {
    return bestItems;
  }

  // Layer 4: Root origin /feed/ fallback for subpages/multisite portals
  if (bestItems.length === 0) {
    try {
      const parsedFinal = new URL(finalUrl);
      if (parsedFinal.pathname !== "/") {
        const rootFeedUrl = new URL("/feed/", parsedFinal.origin).toString();
        if (!triedFeedUrls.has(rootFeedUrl)) {
          const rootItems = await tryParseRssFeedUrl(rootFeedUrl, sourceId);
          if (rootItems.length > bestItems.length) {
            bestItems = rootItems;
          }
        }
      }
    } catch {
      // Ignore malformed finalUrl
    }
  }

  return bestItems;
}

/**
 * Reads and parses an RSS/Atom feed URL or news listing page, returning normalized items.
 */
export async function parseFeedUrl(url: string, sourceId: string): Promise<ExtractedRssItem[]> {
  try {
    const doc = await fetchRemoteDocument(url);

    if (isHtmlDocument(doc.text, doc.contentType)) {
      return await discoverItemsFromHtmlPage(doc.text, doc.finalUrl, sourceId);
    }

    try {
      const feed = await parser.parseString(doc.text);
      return normalizeParsedFeed(feed, sourceId);
    } catch (parseError) {
      if (/<html\b|<head\b|<body\b|<article\b|<link\b/i.test(doc.text)) {
        return await discoverItemsFromHtmlPage(doc.text, doc.finalUrl, sourceId);
      }
      throw parseError;
    }
  } catch (error) {
    console.error(`Error parsing RSS feed at ${url}:`, error);
    // Return empty array so an error in one feed doesn't break all other feeds
    return [];
  }
}

/**
 * Fetches active RSS sources, and for each source individually selects up to
 * `limitPerFeed` new items (default 5), deduplicating by originalUrl against the DB.
 * This ensures each feed contributes up to `limitPerFeed` articles.
 */
export async function processRssSources(
  limitPerFeed: number = 5,
  workspaceId: string = "default-workspace"
) {
  // 1. Find all active sources for this workspace with their default WP site
  const activeSources = await prisma.source.findMany({
    where: {
      workspaceId,
      active: true,
    },
    include: {
      wordpressSiteSources: {
        where: { workspaceId },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { wordpressSiteId: true },
      },
    },
  });

  if (activeSources.length === 0) {
    return {
      success: true,
      processedCount: 0,
      itemsFound: 0,
      itemsInserted: 0,
      sourcesCount: 0,
      articles: [],
      message: "Nenhuma fonte RSS ativa encontrada neste workspace.",
    };
  }

  // 2. Process each source independently, applying limit per feed
  const createdArticles = [];
  const seenUrlsAcrossSources = new Set<string>();
  const processedUrlsInRun = new Set<string>();

  for (const source of activeSources) {
    const items = await parseFeedUrl(source.rssUrl, source.id);

    if (items.length === 0) continue;

    // Deduplicate within the feed itself
    const uniqueMap = new Map<string, ExtractedRssItem>();
    for (const item of items) {
      if (!uniqueMap.has(item.originalUrl)) {
        uniqueMap.set(item.originalUrl, item);
      }
    }
    const uniqueItems = Array.from(uniqueMap.values());
    for (const item of uniqueItems) {
      seenUrlsAcrossSources.add(item.originalUrl);
    }

    // Check which URLs already exist in DB for this workspace
    const candidateUrls = uniqueItems.map((c) => c.originalUrl);
    const existingArticles = await prisma.article.findMany({
      where: {
        workspaceId,
        originalUrl: { in: candidateUrls },
      },
      select: { originalUrl: true },
    });

    const existingUrlsSet = new Set(existingArticles.map((a) => a.originalUrl));
    const newItems = uniqueItems.filter(
      (c) => !existingUrlsSet.has(c.originalUrl) && !processedUrlsInRun.has(c.originalUrl)
    );

    // Apply limit per feed
    const selectedItems = newItems.slice(0, limitPerFeed);

    // Retrieve default WordPress site from pre-fetched relation
    const defaultWpSiteId = source.wordpressSiteSources?.[0]?.wordpressSiteId || null;

    // Persist selected articles with status PENDING and extract full content
    for (const item of selectedItems) {
      let scrapedContent: string | null = null;
      try {
        scrapedContent = await scrapeArticleContent(item.originalUrl);
      } catch (scrapeErr) {
        console.warn(`[RSS] Erro ao extrair conteúdo da URL ${item.originalUrl}:`, scrapeErr);
      }

      try {
        const article = await prisma.article.create({
          data: {
            workspaceId,
            sourceId: item.sourceId,
            wordpressSiteId: defaultWpSiteId,
            originalUrl: item.originalUrl,
            originalTitle: item.originalTitle,
            originalDescription: item.originalDescription,
            originalContent: scrapedContent,
            originalImageUrl: item.originalImageUrl,
            originalPublishedAt: item.originalPublishedAt,
            status: "PENDING",
          },
        });
        processedUrlsInRun.add(item.originalUrl);
        createdArticles.push(article);
      } catch (createErr: unknown) {
        if (
          typeof createErr === "object" &&
          createErr !== null &&
          "code" in createErr &&
          (createErr as { code?: string }).code === "P2002"
        ) {
          console.warn(
            `[RSS] Artigo duplicado ignorado (workspace=${workspaceId}, url=${item.originalUrl})`
          );
          processedUrlsInRun.add(item.originalUrl);
          continue;
        }
        throw createErr;
      }
    }
  }

  const itemsFound = seenUrlsAcrossSources.size;
  const itemsInserted = createdArticles.length;

  if (itemsFound === 0) {
    return {
      success: true,
      processedCount: 0,
      itemsFound: 0,
      itemsInserted: 0,
      sourcesCount: activeSources.length,
      articles: [],
      message: "Nenhuma notícia encontrada nos feeds ativos no momento.",
    };
  }

  if (itemsInserted === 0) {
    return {
      success: true,
      processedCount: 0,
      itemsFound,
      itemsInserted: 0,
      sourcesCount: activeSources.length,
      articles: [],
      message: "Todas as notícias coletadas já foram salvas anteriormente (deduplicadas).",
    };
  }

  return {
    success: true,
    processedCount: itemsInserted,
    itemsFound,
    itemsInserted,
    sourcesCount: activeSources.length,
    articles: createdArticles,
    message: `${itemsInserted} notícia(s) processada(s) e salva(s) com sucesso.`,
  };
}


