import type { ExtractedRssItem } from "./rss";

const MAX_HTML_LISTING_ITEMS = 20;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  hellip: "…",
};

const NON_ARTICLE_PATH_REGEX =
  /^\/(?:page|pagina|categoria|category|categorias|tag|tags|autor|author|busca|search|arquivo|archive|feed|comments|wp-admin|wp-login|wp-content|wp-includes|contato|fale-conosco|sobre|institucional|politica-de-privacidade|termos|acessibilidade|mapa-do-site|servicos|banco-de-imagens)(?:\/|$)/i;

const PAGINATION_PATH_REGEX = /\/(?:page|pagina)\/\d+\/?$/i;

const ASSET_EXTENSION_REGEX =
  /\.(?:jpg|jpeg|png|gif|webp|svg|ico|pdf|zip|rar|mp3|mp4|css|js|xml|json)$/i;

const IGNORED_IMAGE_URL_REGEX = /(?:logo|icon|avatar|sprite|pixel|spacer)/i;

interface WpPostPayload {
  link?: unknown;
  title?: { rendered?: unknown };
  excerpt?: { rendered?: unknown };
  content?: { rendered?: unknown };
  date_gmt?: unknown;
  date?: unknown;
  _embedded?: {
    "wp:featuredmedia"?: Array<{ source_url?: unknown }>;
  };
}

/**
 * Checks whether a fetched response body represents an HTML document rather than XML/RSS/Atom.
 */
export function isHtmlDocument(content: string, contentType: string | null): boolean {
  const trimmed = content.trimStart();
  if (/^<!doctype\s+html\b|^<html\b/i.test(trimmed)) {
    return true;
  }

  const normalizedType = (contentType || "").toLowerCase();
  if (
    normalizedType.includes("text/html") &&
    !/^<\?xml\b|^<rss\b|^<feed\b|^<rdf:rdf\b/i.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/**
 * Decodes numeric and common named HTML entities in extracted text or attribute values.
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }

    if (entity.startsWith("#")) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }

    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function cleanHtmlText(raw: string): string {
  const stripped = raw.replace(/<[^>]*>/g, " ");
  return decodeHtmlEntities(stripped).replace(/\s+/g, " ").trim();
}

function getHtmlAttr(attrs: string, name: string): string | null {
  const pattern = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\\`]+))`,
    "i"
  );
  const match = attrs.match(pattern);
  if (!match) return null;
  const value = match[1] ?? match[2] ?? match[3] ?? "";
  return decodeHtmlEntities(value).trim();
}

function resolveHttpUrl(rawUrl: string, baseUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("#") || /^(?:javascript|mailto|tel|data):/i.test(trimmed)) {
    return null;
  }

  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * Discovers alternate RSS/Atom feed URLs declared via `<link rel="alternate" ...>` tags.
 */
export function discoverAlternateFeedUrls(html: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();

  for (const match of html.matchAll(/<link\b([^>]+)>/gi)) {
    const attrs = match[1];
    const rel = getHtmlAttr(attrs, "rel");
    if (!rel || !rel.toLowerCase().split(/\s+/).includes("alternate")) {
      continue;
    }

    const type = getHtmlAttr(attrs, "type");
    if (!type || !/^application\/(rss|atom)\+xml\b/i.test(type)) {
      continue;
    }

    const href = getHtmlAttr(attrs, "href");
    if (!href) continue;

    const title = getHtmlAttr(attrs, "title") || "";
    if (
      /\/comments\/feed\b|comments-feed/i.test(href) ||
      /coment[aá]rios|comments\s+feed/i.test(title)
    ) {
      continue;
    }

    const resolved = resolveHttpUrl(href, baseUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      urls.push(resolved);
    }
  }

  return urls;
}

/**
 * Discovers the WordPress REST API root URL from `<link rel="https://api.w.org/" ...>`.
 */
export function discoverWordPressApiRoot(html: string, baseUrl: string): string | null {
  for (const match of html.matchAll(/<link\b([^>]+)>/gi)) {
    const attrs = match[1];
    const rel = getHtmlAttr(attrs, "rel");
    if (!rel) continue;

    const tokens = rel.toLowerCase().split(/\s+/);
    if (!tokens.includes("https://api.w.org/")) {
      continue;
    }

    const href = getHtmlAttr(attrs, "href");
    if (!href) continue;

    const resolved = resolveHttpUrl(href, baseUrl);
    if (resolved) {
      return resolved;
    }
  }

  return null;
}

function parseWpDate(dateGmt: unknown, dateLocal: unknown): Date | null {
  if (typeof dateGmt === "string" && dateGmt.trim()) {
    const raw = dateGmt.trim();
    const iso =
      raw.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`;
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  if (typeof dateLocal === "string" && dateLocal.trim()) {
    const parsed = new Date(dateLocal.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return null;
}

function extractFirstImageFromHtmlSnippet(html: string): string | null {
  for (const match of html.matchAll(/<img\b([^>]+)>/gi)) {
    const attrs = match[1];
    const src =
      getHtmlAttr(attrs, "data-src") ||
      getHtmlAttr(attrs, "data-lazy-src") ||
      getHtmlAttr(attrs, "src");
    if (!src || src.startsWith("data:")) continue;
    if (/^https?:\/\//i.test(src)) {
      return src;
    }
  }
  return null;
}

/**
 * Parses WordPress REST API `/wp/v2/posts` JSON payloads into normalized items.
 */
export function parseWordPressPostsJson(jsonText: string, sourceId: string): ExtractedRssItem[] {
  let payload: unknown;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    return [];
  }

  if (!Array.isArray(payload)) {
    return [];
  }

  const items: ExtractedRssItem[] = [];
  const seenUrls = new Set<string>();

  for (const entry of payload) {
    if (!entry || typeof entry !== "object") continue;
    const post = entry as WpPostPayload;

    if (typeof post.link !== "string" || !post.link.trim()) continue;
    const originalUrl = post.link.trim();
    if (seenUrls.has(originalUrl)) continue;

    const rawTitle = post.title?.rendered;
    if (typeof rawTitle !== "string") continue;
    const originalTitle = cleanHtmlText(rawTitle);
    if (!originalTitle) continue;

    const rawExcerpt = post.excerpt?.rendered;
    const originalDescription =
      typeof rawExcerpt === "string" ? cleanHtmlText(rawExcerpt) || null : null;

    let originalImageUrl: string | null = null;
    const featuredMediaUrl = post._embedded?.["wp:featuredmedia"]?.[0]?.source_url;
    if (
      typeof featuredMediaUrl === "string" &&
      /^https?:\/\//i.test(featuredMediaUrl.trim())
    ) {
      originalImageUrl = featuredMediaUrl.trim();
    } else if (typeof post.content?.rendered === "string") {
      originalImageUrl = extractFirstImageFromHtmlSnippet(post.content.rendered);
    }

    const originalPublishedAt = parseWpDate(post.date_gmt, post.date);

    seenUrls.add(originalUrl);
    items.push({
      originalUrl,
      originalTitle,
      originalDescription,
      originalImageUrl,
      originalPublishedAt,
      sourceId,
    });
  }

  return items;
}

function stripBoilerplateHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, " ")
    .replace(/<template\b[^<]*(?:(?!<\/template>)<[^<]*)*<\/template>/gi, " ")
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, " ")
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ")
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
    .replace(/<aside\b[^<]*(?:(?!<\/aside>)<[^<]*)*<\/aside>/gi, " ");
}

function isSameLogicalDomain(hostA: string, hostB: string): boolean {
  const a = hostA.toLowerCase().replace(/^www\./, "");
  const b = hostB.toLowerCase().replace(/^www\./, "");
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

function isLikelyArticleUrl(rawHref: string, baseUrl: string): string | null {
  const resolvedStr = resolveHttpUrl(rawHref, baseUrl);
  if (!resolvedStr) return null;

  try {
    const resolved = new URL(resolvedStr);
    const base = new URL(baseUrl);

    resolved.hash = "";

    if (!isSameLogicalDomain(resolved.hostname, base.hostname)) {
      return null;
    }

    const normalizedResolvedPath = resolved.pathname.replace(/\/+$/, "") || "/";
    const normalizedBasePath = base.pathname.replace(/\/+$/, "") || "/";
    if (
      resolved.origin === base.origin &&
      normalizedResolvedPath === normalizedBasePath
    ) {
      return null;
    }

    if (normalizedResolvedPath === "/") {
      return null;
    }

    if (
      NON_ARTICLE_PATH_REGEX.test(resolved.pathname) ||
      PAGINATION_PATH_REGEX.test(resolved.pathname) ||
      ASSET_EXTENSION_REGEX.test(resolved.pathname)
    ) {
      return null;
    }

    return resolved.toString();
  } catch {
    return null;
  }
}

function isValidHeadline(title: string): boolean {
  return title.length >= 18 && title.length <= 300 && title.split(/\s+/).length >= 3;
}

function extractBestImageFromHtml(fragment: string, baseUrl: string): string | null {
  for (const match of fragment.matchAll(/<img\b([^>]+)>/gi)) {
    const attrs = match[1];
    const rawSrc =
      getHtmlAttr(attrs, "data-src") ||
      getHtmlAttr(attrs, "data-lazy-src") ||
      getHtmlAttr(attrs, "src");
    if (!rawSrc || rawSrc.startsWith("data:")) continue;

    const resolved = resolveHttpUrl(rawSrc, baseUrl);
    if (!resolved) continue;

    if (/\.svg(?:\?|$)/i.test(resolved) || IGNORED_IMAGE_URL_REGEX.test(resolved)) {
      continue;
    }

    return resolved;
  }
  return null;
}

function extractAnchorCandidate(
  attrs: string,
  innerHtml: string,
  pageUrl: string
): { url: string; title: string } | null {
  const href = getHtmlAttr(attrs, "href");
  if (!href) return null;

  const url = isLikelyArticleUrl(href, pageUrl);
  if (!url) return null;

  let title = cleanHtmlText(innerHtml);
  if (!title) {
    title = cleanHtmlText(getHtmlAttr(attrs, "title") || "");
  }

  if (!isValidHeadline(title)) return null;
  return { url, title };
}

function extractFromArticleBlocks(
  scopedHtml: string,
  pageUrl: string,
  sourceId: string
): ExtractedRssItem[] {
  const items: ExtractedRssItem[] = [];
  const seenUrls = new Set<string>();

  for (const articleMatch of scopedHtml.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)) {
    const block = articleMatch[1];
    let candidate: { url: string; title: string } | null = null;

    const hLinkMatch = block.match(
      /<h[1-4]\b[^>]*>(?:(?!<\/h[1-4]>)[\s\S])*?<a\b([^>]+)>([\s\S]*?)<\/a>/i
    );
    if (hLinkMatch) {
      candidate = extractAnchorCandidate(hLinkMatch[1], hLinkMatch[2], pageUrl);
    }

    if (!candidate) {
      const aHMatch = block.match(
        /<a\b([^>]+)>(?:(?!<\/a>)[\s\S])*?<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>(?:(?!<\/a>)[\s\S])*?<\/a>/i
      );
      if (aHMatch) {
        candidate = extractAnchorCandidate(aHMatch[1], aHMatch[2], pageUrl);
      }
    }

    if (!candidate) {
      for (const aMatch of block.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/gi)) {
        const found = extractAnchorCandidate(aMatch[1], aMatch[2], pageUrl);
        if (found) {
          candidate = found;
          break;
        }
      }
    }

    if (!candidate || seenUrls.has(candidate.url)) continue;

    let originalDescription: string | null = null;
    for (const pMatch of block.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const pText = cleanHtmlText(pMatch[1]);
      if (pText.length >= 30 && pText !== candidate.title) {
        originalDescription = pText;
        break;
      }
    }

    let originalPublishedAt: Date | null = null;
    const timeMatch = block.match(/<time\b([^>]+)>/i);
    if (timeMatch) {
      const datetime = getHtmlAttr(timeMatch[1], "datetime");
      if (datetime) {
        const parsed = new Date(datetime);
        if (!Number.isNaN(parsed.getTime())) {
          originalPublishedAt = parsed;
        }
      }
    }

    seenUrls.add(candidate.url);
    items.push({
      originalUrl: candidate.url,
      originalTitle: candidate.title,
      originalDescription,
      originalImageUrl: extractBestImageFromHtml(block, pageUrl),
      originalPublishedAt,
      sourceId,
    });

    if (items.length >= MAX_HTML_LISTING_ITEMS) break;
  }

  return items;
}

function extractFromHeadingLinks(
  scopedHtml: string,
  pageUrl: string,
  sourceId: string,
  existing: ExtractedRssItem[]
): ExtractedRssItem[] {
  const items = [...existing];
  const seenUrls = new Set(items.map((item) => item.originalUrl));

  const addCandidate = (
    attrs: string,
    titleHtml: string,
    anchorBodyHtml: string
  ) => {
    if (items.length >= MAX_HTML_LISTING_ITEMS) return;
    const candidate = extractAnchorCandidate(attrs, titleHtml, pageUrl);
    if (!candidate || seenUrls.has(candidate.url)) return;

    seenUrls.add(candidate.url);
    items.push({
      originalUrl: candidate.url,
      originalTitle: candidate.title,
      originalDescription: null,
      originalImageUrl: extractBestImageFromHtml(anchorBodyHtml, pageUrl),
      originalPublishedAt: null,
      sourceId,
    });
  };

  for (const match of scopedHtml.matchAll(
    /<h[1-4]\b[^>]*>(?:(?!<\/h[1-4]>)[\s\S])*?<a\b([^>]+)>([\s\S]*?)<\/a>/gi
  )) {
    addCandidate(match[1], match[2], match[2]);
    if (items.length >= MAX_HTML_LISTING_ITEMS) break;
  }

  for (const match of scopedHtml.matchAll(
    /<a\b([^>]+)>((?:(?!<\/a>)[\s\S])*?<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>(?:(?!<\/a>)[\s\S])*?)<\/a>/gi
  )) {
    addCandidate(match[1], match[3], match[2]);
    if (items.length >= MAX_HTML_LISTING_ITEMS) break;
  }

  return items;
}

/**
 * Extracts news listing items directly from an HTML page when no RSS or WP REST feed is sufficient.
 */
export function extractItemsFromHtmlListing(
  html: string,
  pageUrl: string,
  sourceId: string
): ExtractedRssItem[] {
  const cleanedHtml = stripBoilerplateHtml(html);
  const mainMatch = cleanedHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const hasMainScope = Boolean(mainMatch?.[1] && mainMatch[1].length > 500);
  const primaryScope = hasMainScope ? mainMatch![1] : cleanedHtml;

  const collectFromScope = (scope: string): ExtractedRssItem[] => {
    const articleItems = extractFromArticleBlocks(scope, pageUrl, sourceId);
    if (articleItems.length >= 3) {
      return articleItems.slice(0, MAX_HTML_LISTING_ITEMS);
    }
    return extractFromHeadingLinks(scope, pageUrl, sourceId, articleItems).slice(
      0,
      MAX_HTML_LISTING_ITEMS
    );
  };

  let items = collectFromScope(primaryScope);
  if (hasMainScope && items.length < 3) {
    const fullPageItems = collectFromScope(cleanedHtml);
    if (fullPageItems.length > items.length) {
      items = fullPageItems;
    }
  }

  return items;
}

