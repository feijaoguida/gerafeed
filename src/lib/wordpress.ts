import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getConfig, DEFAULT_WORKSPACE_ID } from "@/lib/config";
import { decrypt } from "@/lib/crypto";
import { getWordPressSiteConfig, getWordPressSites } from "@/lib/wordpress-sites";
import { ArticlePlacementService } from "@/lib/affiliate/placement-service";
import { CanonicalDocument, CanonicalDocumentService } from "@/lib/affiliate/canonical-document";
import { editorHtmlToDocument } from "@/lib/affiliate/editor-document";
import { WordPressAffiliateRenderer } from "@/lib/publisher/wordpress-renderer";
import { PublicationSyncService } from "@/lib/publisher/publication-sync";
import { BillingService, AFFILIATE_FEATURES } from "@/lib/billing";
import {
  DEFAULT_IMAGE_TARGET_BYTES,
  DEFAULT_MAX_IMAGE_WIDTH,
  optimizeImageBuffer,
} from "@/lib/imageProcessor";

export interface WpCategory {
  id: number;
  name: string;
  slug: string;
}

export interface WordPressConnectionConfigStored {
  url: string;
  username: string;
  applicationPassword?: string;
}

/**
 * Returns active WordPress configuration for a specific workspace.
 * Checks DB configuration first (decrypting application password server-side).
 * Falls back to environment variables if no DB configuration exists.
 */
export async function getWordPressConfig(workspaceId: string = DEFAULT_WORKSPACE_ID) {
  // 1. Try DB configuration first
  const dbConfig = await getConfig<WordPressConnectionConfigStored>("wordpressConnection", workspaceId);

  if (dbConfig && dbConfig.url && dbConfig.username) {
    let plainPassword = "";
    if (dbConfig.applicationPassword) {
      try {
        plainPassword = decrypt(dbConfig.applicationPassword);
      } catch (err) {
        console.error("Erro ao descriptografar Application Password do WordPress:", err);
      }
    }

    if (plainPassword) {
      return {
        url: dbConfig.url.replace(/\/+$/, ""),
        username: dbConfig.username,
        applicationPassword: plainPassword,
      };
    }
  }

  // 2. Fallback to Environment Variables (Apenas para o tenant principal ou compatibilidade legada)
  if (workspaceId === DEFAULT_WORKSPACE_ID) {
    const url = process.env.WORDPRESS_URL;
    const username = process.env.WORDPRESS_USERNAME;
    const applicationPassword = process.env.WORDPRESS_APPLICATION_PASSWORD;

    if (url && username && applicationPassword) {
      return {
        url: url.replace(/\/+$/, ""),
        username,
        applicationPassword,
      };
    }
  }

  throw new Error("Configuração do WordPress não encontrada para esta Empresa.");


}


function getAuthHeaders(config: Awaited<ReturnType<typeof getWordPressConfig>>): Record<string, string> {
  const credentials = `${config.username}:${config.applicationPassword}`;
  const base64Auth = Buffer.from(credentials).toString("base64");

  return {
    Authorization: `Basic ${base64Auth}`,
    "Content-Type": "application/json",
  };
}

export interface UploadedWpMedia {
  id: number;
  sourceUrl: string | null;
}

export interface WpMediaMetadata {
  portalName?: string | null;
  label?: string | null;
  title?: string | null;
  altText?: string | null;
  caption?: string | null;
  description?: string | null;
  filenameBase?: string | null;
}

function cleanMediaText(value?: string | null): string {
  if (!value || typeof value !== "string") return "";
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateAtWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
}

/**
 * Generates an ASCII SEO-friendly filename base (without extension).
 */
export function slugifyMediaFilename(text: string, maxLength = 55): string {
  const cleaned = cleanMediaText(text);
  if (!cleaned) return "";
  const slug = cleaned
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug;
}

/**
 * Builds clean editorial WordPress media metadata (label, portal name, caption, and SEO fields).
 */
export function buildWordPressMediaMetadata(input: {
  articleTitle: string;
  summary?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoFocusKeyword?: string | null;
  portalName?: string | null;
  sourceCreditName?: string | null;
  selectedImage?: string | null;
  isInline?: boolean;
}): WpMediaMetadata {
  const portalName = cleanMediaText(input.portalName) || "Portal";
  const sourceCredit = cleanMediaText(input.sourceCreditName);

  const label =
    input.selectedImage === "AI_GENERATED"
      ? "Imagem ilustrativa"
      : sourceCredit
      ? `Foto: ${sourceCredit}`
      : "Divulgação";

  const articleTitleClean = cleanMediaText(input.articleTitle);
  const seoTitleClean = cleanMediaText(input.seoTitle);
  const baseTitle = seoTitleClean || articleTitleClean || "Imagem da matéria";
  const shortTitle = truncateAtWordBoundary(articleTitleClean || baseTitle, 105);

  const rawCaption = `${label}: ${shortTitle} | ${portalName}`;
  const caption = truncateAtWordBoundary(rawCaption, 165);

  const focusKeyword = cleanMediaText(input.seoFocusKeyword);
  const rawAlt =
    focusKeyword && !baseTitle.toLowerCase().includes(focusKeyword.toLowerCase())
      ? `${baseTitle} - ${focusKeyword}`
      : baseTitle;
  const altText = truncateAtWordBoundary(rawAlt, 125);

  const descBase =
    cleanMediaText(input.seoDescription) ||
    cleanMediaText(input.summary) ||
    baseTitle;
  const description = descBase.toLowerCase().includes(portalName.toLowerCase())
    ? descBase
    : `${descBase} | ${portalName}`;

  const filenameBase = slugifyMediaFilename(focusKeyword || baseTitle);

  return {
    portalName,
    label,
    title: baseTitle,
    altText,
    caption,
    description,
    filenameBase: filenameBase || null,
  };
}

/**
 * Uploads an image (Data URI, local file in public/, or remote URL) to WordPress Media Library API (/wp-json/wp/v2/media).
 * Strips EXIF/IPTC/XMP metadata before upload and applies clean editorial/SEO metadata on the WP attachment.
 * Returns { id, sourceUrl } on success or null on error.
 */
export async function uploadMediaToWordPressWithUrl(
  config: Awaited<ReturnType<typeof getWordPressConfig>>,
  imageUrl: string,
  articleId: string,
  suffix = "",
  mediaMetadata?: WpMediaMetadata
): Promise<UploadedWpMedia | null> {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  try {
    let imageBuffer: Buffer;
    const safeArticleId = path.basename(articleId).replace(/[^a-zA-Z0-9_-]/g, "");
    const safeSuffix = suffix ? `-${suffix.replace(/[^a-zA-Z0-9_-]/g, "")}` : "";
    let contentType = "image/jpeg";

    if (imageUrl.startsWith("data:")) {
      // Data URI (base64)
      const match = imageUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
      if (match) {
        contentType = match[1];
        imageBuffer = Buffer.from(match[2], "base64");
      } else {
        console.warn(`Invalid data URI format for article ${articleId}`);
        return null;
      }
    } else if (imageUrl.startsWith("/")) {
      // Local file in public directory (strictly bounded to public/)
      const publicDir = path.resolve(process.cwd(), "public");
      const resolvedLocalPath = path.resolve(publicDir, imageUrl.replace(/^\/+/, ""));
      if (!resolvedLocalPath.startsWith(publicDir + path.sep)) {
        console.warn(`Rejected local media path outside public directory for article ${articleId}`);
        return null;
      }
      if (!fs.existsSync(resolvedLocalPath)) {
        console.warn(`Local media file not found at ${resolvedLocalPath}`);
        return null;
      }
      imageBuffer = await fs.promises.readFile(resolvedLocalPath);
    } else {
      // Remote URL
      const res = await fetch(imageUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        console.warn(`Failed to fetch remote image for WP media upload: HTTP ${res.status}`);
        return null;
      }
      const arrayBuffer = await res.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
      const mime = res.headers.get("content-type");
      if (mime) contentType = mime;
    }

    // Always strip EXIF/IPTC/XMP metadata, resize, and compress to WebP before uploading to WordPress
    const rawImageBuffer = imageBuffer;
    const isGif = contentType.toLowerCase().includes("gif");
    const sanitized = isGif
      ? { buffer: rawImageBuffer, contentType, extension: "gif" }
      : await optimizeImageBuffer(rawImageBuffer, {
          format: "webp",
          maxWidth: DEFAULT_MAX_IMAGE_WIDTH,
          targetBytes: DEFAULT_IMAGE_TARGET_BYTES,
        });
    imageBuffer = sanitized.buffer;
    contentType = sanitized.contentType;

    const cleanFilenameBase = mediaMetadata?.filenameBase
      ? mediaMetadata.filenameBase.replace(/[^a-zA-Z0-9_-]/g, "")
      : "";
    let filename = cleanFilenameBase
      ? `${cleanFilenameBase}${safeSuffix}.${sanitized.extension}`
      : `article-media-${safeArticleId}${safeSuffix}.${sanitized.extension}`;

    const credentials = `${config.username}:${config.applicationPassword}`;
    const base64Auth = Buffer.from(credentials).toString("base64");

    let wpMediaRes = await fetch(`${config.url}/wp-json/wp/v2/media`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${base64Auth}`,
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
      body: new Uint8Array(imageBuffer),
      signal: AbortSignal.timeout(25000),
    });

    if (!wpMediaRes.ok && sanitized.extension === "webp") {
      const firstErrText = await wpMediaRes.text().catch(() => "");
      const webpRejected =
        [400, 415, 500].includes(wpMediaRes.status) &&
        /webp|mime|file type|não permitido|not allowed/i.test(firstErrText);

      if (webpRejected) {
        const jpegFallback = await optimizeImageBuffer(rawImageBuffer, {
          format: "jpeg",
          maxWidth: DEFAULT_MAX_IMAGE_WIDTH,
          targetBytes: DEFAULT_IMAGE_TARGET_BYTES,
        });
        filename = cleanFilenameBase
          ? `${cleanFilenameBase}${safeSuffix}.${jpegFallback.extension}`
          : `article-media-${safeArticleId}${safeSuffix}.${jpegFallback.extension}`;

        wpMediaRes = await fetch(`${config.url}/wp-json/wp/v2/media`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${base64Auth}`,
            "Content-Type": jpegFallback.contentType,
            "Content-Disposition": `attachment; filename="${filename}"`,
          },
          body: new Uint8Array(jpegFallback.buffer),
          signal: AbortSignal.timeout(25000),
        });
      } else {
        console.warn(`WordPress Media API upload failed (${wpMediaRes.status}): ${firstErrText.substring(0, 200)}`);
        return null;
      }
    }

    if (!wpMediaRes.ok) {
      const errText = await wpMediaRes.text().catch(() => "");
      console.warn(`WordPress Media API upload failed (${wpMediaRes.status}): ${errText.substring(0, 200)}`);
      return null;
    }

    const mediaData = await wpMediaRes.json();
    if (typeof mediaData?.id !== "number") {
      return null;
    }

    // Apply clean editorial caption, label, portal name and SEO metadata on the WP media attachment
    const wpMediaUpdatePayload: Record<string, string> = {
      caption: mediaMetadata?.caption?.trim() || "",
    };
    if (mediaMetadata?.title?.trim()) {
      wpMediaUpdatePayload.title = mediaMetadata.title.trim();
    }
    if (mediaMetadata?.altText?.trim()) {
      wpMediaUpdatePayload.alt_text = mediaMetadata.altText.trim();
    }
    if (mediaMetadata?.description?.trim()) {
      wpMediaUpdatePayload.description = mediaMetadata.description.trim();
    }

    try {
      const updateRes = await fetch(`${config.url}/wp-json/wp/v2/media/${mediaData.id}`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${base64Auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(wpMediaUpdatePayload),
        signal: AbortSignal.timeout(15000),
      });
      if (!updateRes.ok) {
        const updateErr = await updateRes.text().catch(() => "");
        console.warn(
          `WordPress Media metadata update failed (${updateRes.status}) for media ${mediaData.id}: ${updateErr.substring(0, 200)}`
        );
      }
    } catch (metaErr) {
      console.warn(
        `Error updating WordPress Media metadata for media ${mediaData.id}:`,
        metaErr
      );
    }

    const sourceUrl =
      typeof mediaData?.source_url === "string"
        ? mediaData.source_url
        : typeof mediaData?.guid?.rendered === "string"
        ? mediaData.guid.rendered
        : null;

    return {
      id: mediaData.id,
      sourceUrl,
    };
  } catch (error) {
    console.warn(`Error uploading media to WordPress for article ${articleId}:`, error);
    return null;
  }
}

/**
 * Uploads an image (either local file or remote URL) to WordPress Media Library API (/wp-json/wp/v2/media).
 * Returns WordPress media ID on success or null on error.
 */
export async function uploadMediaToWordPress(
  config: Awaited<ReturnType<typeof getWordPressConfig>>,
  imageUrl: string,
  articleId: string,
  mediaMetadata?: WpMediaMetadata
): Promise<number | null> {
  const uploaded = await uploadMediaToWordPressWithUrl(
    config,
    imageUrl,
    articleId,
    "",
    mediaMetadata
  );
  return uploaded ? uploaded.id : null;
}

/**
 * Finds inline <img src="data:image/..." /> occurrences inside article HTML content,
 * uploads each to WordPress Media Library, and replaces the Data URI with the hosted WP source_url.
 */
export async function replaceInlineDataUriImagesWithWordPressMedia(
  config: Awaited<ReturnType<typeof getWordPressConfig>>,
  htmlContent: string,
  articleId: string,
  mediaMetadata?: WpMediaMetadata
): Promise<string> {
  if (!htmlContent || !htmlContent.includes("data:image/")) {
    return htmlContent;
  }

  const dataUriRegex = /src=["'](data:image\/[a-zA-Z0-9.+-]+;base64,[^"']+)["']/gi;
  const matches = Array.from(htmlContent.matchAll(dataUriRegex));
  if (matches.length === 0) {
    return htmlContent;
  }

  const uniqueDataUris = Array.from(new Set(matches.map((m) => m[1])));
  let updatedHtml = htmlContent;

  for (let i = 0; i < uniqueDataUris.length; i++) {
    const dataUri = uniqueDataUris[i];
    const uploaded = await uploadMediaToWordPressWithUrl(
      config,
      dataUri,
      articleId,
      `inline-${i + 1}`,
      mediaMetadata
    );
    if (uploaded?.sourceUrl) {
      updatedHtml = updatedHtml.split(dataUri).join(uploaded.sourceUrl);
    }
  }

  return updatedHtml;
}

/**
 * Resolves or creates tags in WordPress REST API, returning an array of tag IDs.
 */
export async function getOrCreateWordPressTagIds(
  config: Awaited<ReturnType<typeof getWordPressConfig>>,
  headers: Record<string, string>,
  tagNames: string[]
): Promise<number[]> {
  if (!tagNames || tagNames.length === 0) return [];

  const uniqueCleanNames = Array.from(
    new Set(tagNames.map((n) => n.trim()).filter((n) => n.length > 0))
  );

  const tagIdResults = await Promise.all(
    uniqueCleanNames.map(async (cleanName) => {
      try {
        // Search for existing tag
        const searchRes = await fetch(
          `${config.url}/wp-json/wp/v2/tags?search=${encodeURIComponent(cleanName)}`,
          { method: "GET", headers, cache: "no-store", signal: AbortSignal.timeout(15000) }
        );

        if (searchRes.ok) {
          const found = (await searchRes.json()) as Array<{ id: number; name: string }>;
          const exactMatch = found.find(
            (t) => t.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (exactMatch) {
            return exactMatch.id;
          }
        }

        // Create tag if not found
        const createRes = await fetch(`${config.url}/wp-json/wp/v2/tags`, {
          method: "POST",
          headers,
          body: JSON.stringify({ name: cleanName }),
          signal: AbortSignal.timeout(15000),
        });

        if (createRes.ok) {
          const newTag = await createRes.json();
          if (newTag?.id) {
            return newTag.id as number;
          }
        }
      } catch (err) {
        console.warn(`Aviso: Erro ao resolver tag "${cleanName}" no WordPress:`, err);
      }
      return null;
    })
  );

  return tagIdResults.filter((id): id is number => typeof id === "number");
}

/**
 * Tests connection to WordPress REST API using active configuration for a specific workspace.
 */
export async function testWordPressConnection(
  workspaceId: string = DEFAULT_WORKSPACE_ID
) {
  const config = await getWordPressConfig(workspaceId);
  const headers = getAuthHeaders(config);


  const res = await fetch(`${config.url}/wp-json/wp/v2/users/me`, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    console.error(`Erro detalhado do WordPress [${res.status} ${res.statusText}]:`, errorText.substring(0, 500));
    
    let userFriendlyMessage = "Erro desconhecido ao tentar acessar a API do WordPress.";
    if (res.status === 401) {
      userFriendlyMessage = "Credenciais incorretas ou o servidor está bloqueando a autenticação. Verifique o Usuário e a Senha de Aplicativo. Em alguns servidores, pode ser necessário habilitar o cabeçalho Authorization no arquivo .htaccess.";
    } else if (res.status === 404) {
      userFriendlyMessage = "A API REST do WordPress não foi encontrada. Verifique se a URL do site está correta e não possui redirecionamentos inesperados.";
    } else if (res.status === 403) {
      userFriendlyMessage = "Acesso negado. Um plugin de segurança (ex: Wordfence, iThemes) ou o firewall do servidor pode estar bloqueando o acesso à API REST.";
    }
    
    throw new Error(`Falha na conexão com o WordPress (${res.status}): ${userFriendlyMessage}`);
  }

  const user = await res.json();
  return {
    connected: true,
    wordpressUrl: config.url,
    user: {
      id: user.id,
      name: user.name,
      slug: user.slug,
    },
  };
}

/**
 * Fetches all categories directly from WordPress REST API (/wp-json/wp/v2/categories).
 */
export async function fetchWordPressCategories(
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  siteId?: string
): Promise<WpCategory[]> {
  let config;
  if (siteId) {
    config = await getWordPressSiteConfig(workspaceId, siteId);
    if (!config) throw new Error(`Configuração do site WordPress ${siteId} não encontrada.`);
  } else {
    config = await getWordPressConfig(workspaceId);
  }
  const headers = getAuthHeaders(config);

  const allCategories: WpCategory[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const res = await fetch(`${config.url}/wp-json/wp/v2/categories?per_page=100&page=${page}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      throw new Error(`Erro ao buscar categorias do WordPress: ${errorText.substring(0, 200)}`);
    }

    const totalPagesHeader = res.headers.get("x-wp-totalpages");
    if (totalPagesHeader) {
      totalPages = parseInt(totalPagesHeader, 10) || 1;
    }

    const categories = (await res.json()) as Array<{ id: number; name: string; slug: string }>;
    for (const cat of categories) {
      allCategories.push({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
      });
    }

    page++;
  } while (page <= totalPages);

  return allCategories;
}

/**
 * Syncs WordPress categories into Prisma DB for a specific workspace.
 * Iterates through all active WordPress sites for the workspace.
 */
export async function syncWordPressCategories(
  workspaceId: string = DEFAULT_WORKSPACE_ID
) {
  const sites = await getWordPressSites(workspaceId, { activeOnly: true });

  if (sites.length === 0) {
    // If it's the default workspace, we might still want to try the legacy global fallback
    if (workspaceId === DEFAULT_WORKSPACE_ID) {
      try {
        const categories = await fetchWordPressCategories(workspaceId);
        const synced = categories.length > 0
          ? await prisma.$transaction(
              categories.map((cat) =>
                prisma.wordPressCategory.upsert({
                  where: {
                    workspaceId_wordpressId: { workspaceId, wordpressId: cat.id },
                  },
                  update: { name: cat.name, slug: cat.slug },
                  create: { workspaceId, wordpressId: cat.id, name: cat.name, slug: cat.slug },
                })
              )
            )
          : [];
        return { success: true, syncedCount: synced.length, categories: synced };
      } catch (err) {
        throw new Error("Configuração do WordPress não encontrada para esta Empresa.");
      }
    }
    throw new Error("Configuração do WordPress não encontrada para esta Empresa.");
  }

  const synced = [];
  for (const site of sites) {
    try {
      const categories = await fetchWordPressCategories(workspaceId, site.id);
      if (categories.length > 0) {
        const batchSynced = await prisma.$transaction(
          categories.map((cat) =>
            prisma.wordPressCategory.upsert({
              where: {
                workspaceId_wordpressId: {
                  workspaceId,
                  wordpressId: cat.id,
                },
              },
              update: {
                name: cat.name,
                slug: cat.slug,
                wordpressSiteId: site.id,
              },
              create: {
                workspaceId,
                wordpressSiteId: site.id,
                wordpressId: cat.id,
                name: cat.name,
                slug: cat.slug,
              },
            })
          )
        );
        synced.push(...batchSynced);
      }
    } catch (err) {
      console.warn(`Erro ao sincronizar categorias do site ${site.id}:`, err);
    }
  }

  return {
    success: true,
    syncedCount: synced.length,
    categories: synced,
  };
}

export interface PublishToWordPressOptions {
  publishStatus?: "publish" | "draft";
  forceNewPost?: boolean;
  publishOrigin?: "MANUAL" | "SCHEDULED" | "AUTO_POST";
}

export class WordPressPublishError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "WordPressPublishError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Validates required fields, appends source credit, uploads selected featured media,
 * publishes or updates article post in WordPress with Yoast SEO meta fields,
 * and updates DB status to PUBLISHED with wordpressPostId and wordpressPostUrl.
 */
export async function publishArticleToWordPress(
  articleId: string,
  workspaceId?: string,
  options?: PublishToWordPressOptions
) {
  const article = await prisma.article.findUnique({
    where: {
      id: articleId,
      ...(workspaceId ? { workspaceId } : {}),
    },
    include: {
      workspace: { select: { name: true } },
      category: true,
      suggestedCategory: true,
      source: true,
      affiliatePlacements: {
        include: {
          product: {
            include: { category: true },
          },
          offer: true,
        },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!article) {
    throw new Error(`Artigo com ID ${articleId} não encontrado.`);
  }

  if (!article.title || !article.title.trim()) {
    throw new Error("O título editorial é obrigatório para aprovação e publicação.");
  }

  if (!article.content || !article.content.trim()) {
    throw new Error("O conteúdo do artigo é obrigatório para aprovação e publicação.");
  }

  const categoryToUse = article.category || article.suggestedCategory;
  if (!categoryToUse) {
    throw new Error("Selecione uma categoria válida do WordPress antes de aprovar.");
  }

  let config: { url: string; username: string; applicationPassword: string };
  let sitePortalName: string | null = null;
  if (article.wordpressSiteId) {
    const siteConfig = await getWordPressSiteConfig(article.workspaceId, article.wordpressSiteId);
    if (!siteConfig) {
      throw new Error(`Configuração do site WordPress não encontrada.`);
    }
    config = siteConfig;
    sitePortalName = siteConfig.name;
  } else {
    try {
      config = await getWordPressConfig(article.workspaceId);
    } catch (err) {
      const sites = await getWordPressSites(article.workspaceId, { activeOnly: true });
      if (sites.length > 0) {
        const siteConfig = await getWordPressSiteConfig(article.workspaceId, sites[0].id);
        if (!siteConfig) throw new Error("Configuração do WordPress não encontrada.");
        config = siteConfig;
        sitePortalName = siteConfig.name;
        
        // Autocorrect article in background
        prisma.article.update({
          where: { id: articleId },
          data: { wordpressSiteId: sites[0].id }
        }).catch(() => {});
      } else {
        throw new Error("Configuração do WordPress não encontrada para esta Empresa. Configure em Configurações > WordPress.");
      }
    }
  }

  let fallbackHostname = "";
  try {
    fallbackHostname = new URL(config.url).hostname.replace(/^www\./i, "");
  } catch {
    fallbackHostname = "";
  }
  const portalName =
    sitePortalName?.trim() || article.workspace?.name?.trim() || fallbackHostname || "Portal";

  const headers = getAuthHeaders(config);

  // 1. Resolve content: Commercial Canonical Document OR RSS with Source Credit & Placements
  let finalContent = "";
  let canonicalDoc: CanonicalDocument | null = null;

  if (article.canonicalContent) {
    try {
      canonicalDoc = CanonicalDocumentService.validateDocument(article.canonicalContent);
    } catch {
      canonicalDoc = null;
    }
  } else if (article.content && article.content.includes("<!-- gerafeed-block:")) {
    try {
      canonicalDoc = editorHtmlToDocument(article.content);
    } catch {
      canonicalDoc = null;
    }
  }

  const referencedProductIds = canonicalDoc
    ? CanonicalDocumentService.extractReferencedProductIds(canonicalDoc)
    : [];

  if (referencedProductIds.length > 0) {
    // Assert AFFILIATE_MODULE, resolve current active offers, inject single disclosure and tracking
    finalContent = await WordPressAffiliateRenderer.renderToHtml(
      article.workspaceId,
      canonicalDoc!,
      { articleId: article.id }
    );

    const creditName = article.source?.creditName || article.source?.name;
    if (creditName && !finalContent.toLowerCase().includes("fonte:")) {
      finalContent += `<br><br><p><em>Fonte: ${creditName}</em></p>`;
    }
  } else if (canonicalDoc && article.commercialType) {
    finalContent = CanonicalDocumentService.renderToHtml(canonicalDoc, []);
  } else {
    finalContent = (article.content || "").trim();

    // Inject active affiliate product placements if present
    if (article.affiliatePlacements && article.affiliatePlacements.length > 0) {
      await BillingService.assertFeature(
        article.workspaceId,
        AFFILIATE_FEATURES.MODULE,
        "O módulo de afiliados não está habilitado no seu plano."
      );
      finalContent = ArticlePlacementService.renderPlacementsInHtml(
        finalContent,
        article.affiliatePlacements
      );
    }

    const creditName = article.source?.creditName || article.source?.name;
    if (creditName && !finalContent.toLowerCase().includes("fonte:")) {
      finalContent += `<br><br><p><em>Fonte: ${creditName}</em></p>`;
    }
  }

  const inlineMediaMetadata = buildWordPressMediaMetadata({
    articleTitle: article.title,
    summary: article.summary,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    seoFocusKeyword: article.seoFocusKeyword,
    portalName,
    sourceCreditName: article.source?.creditName || article.source?.name,
    selectedImage: "AI_GENERATED",
    isInline: true,
  });

  // 1b. Upload any inline Data URI images (<img src="data:image/..." />) to WordPress Media Library
  finalContent = await replaceInlineDataUriImagesWithWordPressMedia(
    config,
    finalContent,
    articleId,
    inlineMediaMetadata
  );

  // 2. Resolve selected featured media image
  let selectedImageUrl: string | null = null;
  const articleWithAi = article as typeof article & { generatedImageUrl?: string | null };
  if (article.selectedImage === "AI_GENERATED" && articleWithAi.generatedImageUrl) {
    selectedImageUrl = articleWithAi.generatedImageUrl;
  } else if (article.selectedImage === "MODIFIED" && article.modifiedImageUrl) {
    selectedImageUrl = article.modifiedImageUrl;
  } else if (article.originalImageUrl) {
    selectedImageUrl = article.originalImageUrl;
  }

  const featuredMediaMetadata = buildWordPressMediaMetadata({
    articleTitle: article.title,
    summary: article.summary,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    seoFocusKeyword: article.seoFocusKeyword,
    portalName,
    sourceCreditName: article.source?.creditName || article.source?.name,
    selectedImage: article.selectedImage,
  });

  // 2 & 3. Upload featured media and resolve tags in parallel
  const [featuredMediaId, wpTagIds] = await Promise.all([
    selectedImageUrl
      ? uploadMediaToWordPress(config, selectedImageUrl, articleId, featuredMediaMetadata)
      : Promise.resolve(null),
    getOrCreateWordPressTagIds(config, headers, article.tags || []),
  ]);

  // 4. Map Yoast SEO post meta fields
  const meta: Record<string, string> = {};
  if (article.seoTitle && article.seoTitle.trim()) {
    meta._yoast_wpseo_title = article.seoTitle.trim();
  }
  if (article.seoDescription && article.seoDescription.trim()) {
    meta._yoast_wpseo_metadesc = article.seoDescription.trim();
  }
  if (article.seoFocusKeyword && article.seoFocusKeyword.trim()) {
    meta._yoast_wpseo_focuskw = article.seoFocusKeyword.trim();
  }

  const wpPostData: Record<string, unknown> = {
    title: article.title,
    content: finalContent,
    excerpt: article.summary || "",
    status: options?.publishStatus === "draft" ? "draft" : "publish",
    categories: [categoryToUse.wordpressId],
  };

  if (featuredMediaId) {
    wpPostData.featured_media = featuredMediaId;
  }

  if (wpTagIds.length > 0) {
    wpPostData.tags = wpTagIds;
  }

  if (Object.keys(meta).length > 0) {
    wpPostData.meta = meta;
  }

  const isUpdate = Boolean(article.wordpressPostId && !options?.forceNewPost);
  const endpoint = isUpdate
    ? `${config.url}/wp-json/wp/v2/posts/${article.wordpressPostId}`
    : `${config.url}/wp-json/wp/v2/posts`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(wpPostData),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    if (isUpdate && res.status === 404) {
      throw new WordPressPublishError(
        "O post original não foi encontrado no WordPress (pode ter sido excluído lá). Você pode republicar como um novo post.",
        404,
        "WORDPRESS_POST_NOT_FOUND"
      );
    }
    throw new WordPressPublishError(
      `Erro na API do WordPress ao ${isUpdate ? "atualizar" : "publicar"} post (${res.status}): ${errorText.substring(0, 200)}`,
      res.status >= 400 && res.status < 600 ? res.status : 400
    );
  }

  const wpPost = await res.json();
  const wordpressPostId = typeof wpPost?.id === "number" ? wpPost.id : article.wordpressPostId;
  const wordpressPostUrl =
    typeof wpPost?.link === "string" && wpPost.link.trim()
      ? wpPost.link.trim()
      : article.wordpressPostUrl || (wordpressPostId ? `${config.url}/?p=${wordpressPostId}` : null);

  const updatedArticle = await PublicationSyncService.recordPublication({
    articleId,
    workspaceId: article.workspaceId,
    renderedHtml: finalContent,
    wordpressPostId,
    wordpressPostUrl,
    wordpressSiteId: article.wordpressSiteId,
    categoryId: categoryToUse.id,
    publishOrigin: options?.publishOrigin,
  });

  return {
    success: true,
    updated: isUpdate,
    wordpressPostId,
    wordpressPostUrl,
    featuredMediaId,
    article: updatedArticle,
  };
}
