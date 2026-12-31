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
import { logSystemError } from "@/lib/errors/service";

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

function inferExtensionFromContentType(contentType: string): string {
  const lower = (contentType || "").toLowerCase();
  if (lower.includes("png")) return "png";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("gif")) return "gif";
  return "jpg";
}

function getSafeRemoteImageUrlForLog(imageUrl: string): string {
  try {
    const parsed = new URL(imageUrl);
    return `${parsed.origin}${parsed.pathname}`.slice(0, 200);
  } catch {
    return imageUrl.slice(0, 120);
  }
}

async function logWpMediaError(params: {
  workspaceId?: string | null;
  articleId: string;
  suffix?: string;
  wpUrl: string;
  imageSourceType: "data-uri" | "local" | "remote";
  statusCode?: number;
  errorMessage: string;
  error?: unknown;
  extra?: Record<string, unknown>;
}) {
  await logSystemError({
    workspaceId: params.workspaceId || null,
    module: "WORDPRESS",
    screen: "Publicação / Upload de Mídia WordPress",
    path: "/wp-json/wp/v2/media",
    method: "POST",
    statusCode: params.statusCode ?? 500,
    error: params.error,
    errorMessage: params.errorMessage,
    query: {
      articleId: params.articleId,
      suffix: params.suffix || null,
      wpUrl: params.wpUrl,
      imageSourceType: params.imageSourceType,
      ...(params.extra || {}),
    },
  });
}

/**
 * Uploads an image (Data URI, local file in public/, or remote URL) to WordPress Media Library API (/wp-json/wp/v2/media).
 * Strips EXIF/IPTC/XMP metadata before upload, falls back automatically from WebP -> JPEG -> multipart/form-data,
 * applies clean editorial/SEO metadata on the WP attachment, and logs any failure to SystemErrorLog.
 * Returns { id, sourceUrl } on success or null on error.
 */
export async function uploadMediaToWordPressWithUrl(
  config: Awaited<ReturnType<typeof getWordPressConfig>>,
  imageUrl: string,
  articleId: string,
  suffix = "",
  mediaMetadata?: WpMediaMetadata,
  workspaceId?: string
): Promise<UploadedWpMedia | null> {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  const imageSourceType: "data-uri" | "local" | "remote" = imageUrl.startsWith("data:")
    ? "data-uri"
    : imageUrl.startsWith("/")
    ? "local"
    : "remote";

  try {
    let imageBuffer: Buffer;
    const safeArticleId = path.basename(articleId).replace(/[^a-zA-Z0-9_-]/g, "");
    const safeSuffix = suffix ? `-${suffix.replace(/[^a-zA-Z0-9_-]/g, "")}` : "";
    let contentType = "image/jpeg";

    if (imageSourceType === "data-uri") {
      // Data URI (base64)
      const match = imageUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
      if (match) {
        contentType = match[1];
        imageBuffer = Buffer.from(match[2], "base64");
      } else {
        const msg = `Formato de Data URI inválido para o artigo ${articleId}.`;
        console.warn(msg);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: 400,
          errorMessage: msg,
        });
        return null;
      }
    } else if (imageSourceType === "local") {
      // Local file in public directory (strictly bounded to public/)
      const publicDir = path.resolve(process.cwd(), "public");
      const resolvedLocalPath = path.resolve(publicDir, imageUrl.replace(/^\/+/, ""));
      if (!resolvedLocalPath.startsWith(publicDir + path.sep)) {
        const msg = `Caminho de mídia local rejeitado fora de public/ para o artigo ${articleId}.`;
        console.warn(msg);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: 400,
          errorMessage: msg,
        });
        return null;
      }
      if (!fs.existsSync(resolvedLocalPath)) {
        const msg = `Arquivo de mídia local não encontrado para o artigo ${articleId}: ${path.basename(resolvedLocalPath)}.`;
        console.warn(msg);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: 404,
          errorMessage: msg,
        });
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
        const safeRemoteUrl = getSafeRemoteImageUrlForLog(imageUrl);
        const msg = `Falha ao baixar imagem remota para upload no WordPress (HTTP ${res.status}): ${safeRemoteUrl}`;
        console.warn(msg);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: res.status,
          errorMessage: msg,
          extra: { remoteUrl: safeRemoteUrl },
        });
        return null;
      }
      const arrayBuffer = await res.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
      const mime = res.headers.get("content-type");
      if (mime) contentType = mime.split(";")[0].trim();
    }

    const rawImageBuffer = imageBuffer;
    const rawContentType = contentType;
    const isGif = rawContentType.toLowerCase().includes("gif");

    // Attempt 1 optimization: strip EXIF/IPTC/XMP metadata, resize, and compress to WebP
    let activeBuffer = rawImageBuffer;
    let activeContentType = rawContentType;
    let activeExtension = inferExtensionFromContentType(rawContentType);

    if (!isGif) {
      try {
        const sanitized = await optimizeImageBuffer(rawImageBuffer, {
          format: "webp",
          maxWidth: DEFAULT_MAX_IMAGE_WIDTH,
          targetBytes: DEFAULT_IMAGE_TARGET_BYTES,
        });
        activeBuffer = sanitized.buffer;
        activeContentType = sanitized.contentType;
        activeExtension = sanitized.extension;
      } catch (sharpErr) {
        const msg = `Falha ao otimizar imagem para WebP via sharp (artigo ${articleId}); tentando enviar buffer original.`;
        console.warn(msg, sharpErr);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: 500,
          error: sharpErr,
          errorMessage: `${msg} ${sharpErr instanceof Error ? sharpErr.message : String(sharpErr)}`,
        });
        activeBuffer = rawImageBuffer;
        activeContentType = rawContentType;
        activeExtension = inferExtensionFromContentType(rawContentType);
      }
    }

    const cleanFilenameBase = mediaMetadata?.filenameBase
      ? mediaMetadata.filenameBase.replace(/[^a-zA-Z0-9_-]/g, "")
      : "";
    const buildFilename = (ext: string) =>
      cleanFilenameBase
        ? `${cleanFilenameBase}${safeSuffix}.${ext}`
        : `article-media-${safeArticleId}${safeSuffix}.${ext}`;

    let filename = buildFilename(activeExtension);
    const credentials = `${config.username}:${config.applicationPassword}`;
    const base64Auth = Buffer.from(credentials).toString("base64");
    const attemptLogs: string[] = [];

    // Attempt 1: Binary upload (WebP or original if GIF / sharp fallback)
    let wpMediaRes = await fetch(`${config.url}/wp-json/wp/v2/media`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${base64Auth}`,
        "Content-Type": activeContentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
      body: new Uint8Array(activeBuffer),
      signal: AbortSignal.timeout(25000),
    });

    if (!wpMediaRes.ok) {
      const errText = await wpMediaRes.text().catch(() => "");
      attemptLogs.push(
        `Tentativa 1 (${activeContentType} binary): HTTP ${wpMediaRes.status} — ${errText.substring(0, 300)}`
      );
    }

    // Attempt 2: Unconditional JPEG fallback when WebP fails with any status !== 401
    if (!wpMediaRes.ok && wpMediaRes.status !== 401 && activeExtension === "webp") {
      try {
        const jpegFallback = await optimizeImageBuffer(rawImageBuffer, {
          format: "jpeg",
          maxWidth: DEFAULT_MAX_IMAGE_WIDTH,
          targetBytes: DEFAULT_IMAGE_TARGET_BYTES,
        });
        activeBuffer = jpegFallback.buffer;
        activeContentType = jpegFallback.contentType;
        activeExtension = jpegFallback.extension;
      } catch (jpegSharpErr) {
        console.warn(`Fallback JPEG sharp optimization failed for article ${articleId}:`, jpegSharpErr);
        activeBuffer = rawImageBuffer;
        activeContentType = rawContentType.toLowerCase().includes("png") ? "image/png" : "image/jpeg";
        activeExtension = inferExtensionFromContentType(activeContentType);
      }
      filename = buildFilename(activeExtension);

      wpMediaRes = await fetch(`${config.url}/wp-json/wp/v2/media`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${base64Auth}`,
          "Content-Type": activeContentType,
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
        body: new Uint8Array(activeBuffer),
        signal: AbortSignal.timeout(25000),
      });

      if (!wpMediaRes.ok) {
        const errText = await wpMediaRes.text().catch(() => "");
        attemptLogs.push(
          `Tentativa 2 (${activeContentType} binary): HTTP ${wpMediaRes.status} — ${errText.substring(0, 300)}`
        );
      }
    }

    // Attempt 3: multipart/form-data fallback for WAFs / ModSecurity / shared hosts
    if (!wpMediaRes.ok && wpMediaRes.status !== 401) {
      const formData = new FormData();
      formData.append(
        "file",
        new Blob([new Uint8Array(activeBuffer)], { type: activeContentType }),
        filename
      );

      wpMediaRes = await fetch(`${config.url}/wp-json/wp/v2/media`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${base64Auth}`,
        },
        body: formData,
        signal: AbortSignal.timeout(25000),
      });

      if (!wpMediaRes.ok) {
        const errText = await wpMediaRes.text().catch(() => "");
        attemptLogs.push(
          `Tentativa 3 (${activeContentType} multipart/form-data): HTTP ${wpMediaRes.status} — ${errText.substring(0, 300)}`
        );
      }
    }

    if (!wpMediaRes.ok) {
      const summary = `Falha ao enviar mídia ao WordPress após ${attemptLogs.length} tentativa(s): ${attemptLogs.join(" | ")}`;
      console.warn(summary);
      await logWpMediaError({
        workspaceId,
        articleId,
        suffix,
        wpUrl: config.url,
        imageSourceType,
        statusCode: wpMediaRes.status,
        errorMessage: summary,
        extra: {
          attempts: attemptLogs.length,
          finalContentType: activeContentType,
          finalBytes: activeBuffer.length,
        },
      });
      return null;
    }

    const mediaData = await wpMediaRes.json();
    if (typeof mediaData?.id !== "number") {
      const msg = `Resposta inválida da API de mídia do WordPress (campo 'id' ausente) para o artigo ${articleId}.`;
      console.warn(msg);
      await logWpMediaError({
        workspaceId,
        articleId,
        suffix,
        wpUrl: config.url,
        imageSourceType,
        statusCode: 502,
        errorMessage: msg,
      });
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
        const msg = `WordPress Media metadata update failed (${updateRes.status}) for media ${mediaData.id}: ${updateErr.substring(0, 300)}`;
        console.warn(msg);
        await logWpMediaError({
          workspaceId,
          articleId,
          suffix,
          wpUrl: config.url,
          imageSourceType,
          statusCode: updateRes.status,
          errorMessage: msg,
          extra: { mediaId: mediaData.id, step: "metadata-update" },
        });
      }
    } catch (metaErr) {
      const msg = `Erro ao atualizar metadados da mídia ${mediaData.id} no WordPress: ${metaErr instanceof Error ? metaErr.message : String(metaErr)}`;
      console.warn(msg, metaErr);
      await logWpMediaError({
        workspaceId,
        articleId,
        suffix,
        wpUrl: config.url,
        imageSourceType,
        statusCode: 500,
        error: metaErr,
        errorMessage: msg,
        extra: { mediaId: mediaData.id, step: "metadata-update" },
      });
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
    const msg = `Erro inesperado ao enviar mídia ao WordPress para o artigo ${articleId}: ${error instanceof Error ? error.message : String(error)}`;
    console.warn(msg, error);
    await logWpMediaError({
      workspaceId,
      articleId,
      suffix,
      wpUrl: config.url,
      imageSourceType,
      statusCode: 500,
      error,
      errorMessage: msg,
    });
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
  mediaMetadata?: WpMediaMetadata,
  workspaceId?: string
): Promise<number | null> {
  const uploaded = await uploadMediaToWordPressWithUrl(
    config,
    imageUrl,
    articleId,
    "",
    mediaMetadata,
    workspaceId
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
  mediaMetadata?: WpMediaMetadata,
  workspaceId?: string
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
      mediaMetadata,
      workspaceId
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
    inlineMediaMetadata,
    article.workspaceId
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
      ? uploadMediaToWordPress(
          config,
          selectedImageUrl,
          articleId,
          featuredMediaMetadata,
          article.workspaceId
        )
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

  const mediaUploadWarning =
    selectedImageUrl && !featuredMediaId
      ? "A imagem de capa não pôde ser enviada ao WordPress. Verifique os detalhes em Backoffice > Erros (módulo WORDPRESS)."
      : null;

  return {
    success: true,
    updated: isUpdate,
    wordpressPostId,
    wordpressPostUrl,
    featuredMediaId,
    mediaUploadWarning,
    article: updatedArticle,
  };
}
