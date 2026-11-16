import { validateSafeRemoteUrl } from "@/lib/affiliate/ssrf";
import { ParsedMediaUrl } from "./url-parser";

export interface InstagramExtractionResult {
  title: string;
  author: string | null;
  thumbnailUrl: string | null;
  caption: string | null;
  transcriptFromProvider: string | null;
  videoBuffer: Buffer | null;
  videoMimeType: string;
  extractionMethod:
    | "INSTAGRAM_EMBED_VIDEO"
    | "INSTAGRAM_EMBED_CAPTION"
    | "SUPADATA_API"
    | "NONE";
}

const MAX_VIDEO_STREAM_BYTES = 25 * 1024 * 1024; // 25 MB

function decodeEscapedText(raw: string): string {
  return raw
    .replace(/\\u0026/gi, "&")
    .replace(/\\u002F/gi, "/")
    .replace(/\\u003C/gi, "<")
    .replace(/\\u003E/gi, ">")
    .replace(/\\n/g, "\n")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .trim();
}

function stripHtmlTags(html: string): string {
  return decodeEscapedText(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
  );
}

async function fetchEmbedPage(shortcode: string): Promise<string | null> {
  const endpoints = [
    `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
    `https://www.instagram.com/reel/${shortcode}/embed/captioned/`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
        },
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const html = await res.text();
        if (html && html.length > 500) {
          return html;
        }
      }
    } catch {
      // Try next endpoint
    }
  }

  return null;
}

async function fetchPublicPostMeta(shortcode: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.instagram.com/p/${shortcode}/`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function extractVideoUrlFromHtml(html: string): string | null {
  const patterns = [
    /"video_url"\s*:\s*"([^"]+)"/,
    /"video_versions"\s*:\s*\[\s*\{[^}]*"url"\s*:\s*"([^"]+)"/,
    /"contentUrl"\s*:\s*"([^"]+\.mp4[^"]*)"/,
    /<meta\s+property="og:video"\s+content="([^"]+)"/i,
    /<meta\s+property="og:video:secure_url"\s+content="([^"]+)"/i,
    /<video[^>]+src="([^"]+)"/i,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    if (match && match[1]) {
      const cleaned = decodeEscapedText(match[1]);
      if (cleaned.startsWith("https://") || cleaned.startsWith("http://")) {
        return cleaned;
      }
    }
  }

  return null;
}

function extractThumbnailUrlFromHtml(html: string): string | null {
  const patterns = [
    /"display_url"\s*:\s*"([^"]+)"/,
    /"thumbnail_url"\s*:\s*"([^"]+)"/,
    /<meta\s+property="og:image"\s+content="([^"]+)"/i,
    /<img[^>]+class="[^"]*EmbeddedMediaImage[^"]*"[^>]+src="([^"]+)"/i,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    if (match && match[1]) {
      const cleaned = decodeEscapedText(match[1]);
      if (cleaned.startsWith("https://") || cleaned.startsWith("http://")) {
        return cleaned;
      }
    }
  }

  return null;
}

function extractAuthorFromHtml(html: string): string | null {
  const patterns = [
    /"owner"\s*:\s*\{[^}]*"username"\s*:\s*"([^"]+)"/,
    /<span[^>]+class="[^"]*UsernameText[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    /@([a-zA-Z0-9._]{2,30})/,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    if (match && match[1]) {
      const clean = stripHtmlTags(match[1]).replace(/^@/, "");
      if (clean && !clean.includes(" ")) {
        return `@${clean}`;
      }
    }
  }
  return null;
}

function extractCaptionFromHtml(html: string): string | null {
  // 1. JSON caption edge inside embed payload
  const jsonCaptionMatch = html.match(
    /"edge_media_to_caption"\s*:\s*\{\s*"edges"\s*:\s*\[\s*\{\s*"node"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)"/
  );
  if (jsonCaptionMatch && jsonCaptionMatch[1]) {
    try {
      const decoded = JSON.parse(`"${jsonCaptionMatch[1]}"`) as string;
      if (decoded.trim()) return decoded.trim();
    } catch {
      const decoded = decodeEscapedText(jsonCaptionMatch[1]);
      if (decoded) return decoded;
    }
  }

  // 2. HTML <div class="Caption">...</div> inside /embed/captioned/
  const divCaptionMatch = html.match(
    /<div[^>]+class="[^"]*Caption[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  if (divCaptionMatch && divCaptionMatch[1]) {
    const cleaned = stripHtmlTags(
      divCaptionMatch[1]
        .replace(/<a[^>]+class="[^"]*CaptionUsername[^"]*"[^>]*>[\s\S]*?<\/a>/gi, "")
        .replace(/<div[^>]+class="[^"]*CaptionComments[^"]*"[^>]*>[\s\S]*?<\/div>/gi, "")
    );
    if (cleaned.length >= 10) {
      return cleaned;
    }
  }

  // 3. og:description meta tag
  const ogDescMatch = html.match(
    /<meta\s+property="og:description"\s+content="([^"]+)"/i
  );
  if (ogDescMatch && ogDescMatch[1]) {
    const decoded = decodeEscapedText(ogDescMatch[1]);
    // Remove standard Instagram prefix like "1,234 likes, 56 comments - user on Date: "
    const quoteBody = decoded.match(/:\s*[“"]([\s\S]+)[”"]\s*\.?$/);
    if (quoteBody && quoteBody[1]) {
      return quoteBody[1].trim();
    }
    if (decoded.length >= 15) {
      return decoded;
    }
  }

  return null;
}

async function downloadVideoStreamSafely(
  videoUrl: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    await validateSafeRemoteUrl(videoUrl);

    const res = await fetch(videoUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    });

    // Validate final URL after redirects against SSRF
    if (res.url) {
      await validateSafeRemoteUrl(res.url);
    }

    if (!res.ok) return null;

    const contentLengthHeader = res.headers.get("content-length");
    if (contentLengthHeader) {
      const size = Number(contentLengthHeader);
      if (Number.isFinite(size) && size > MAX_VIDEO_STREAM_BYTES) {
        return null;
      }
    }

    const arrayBuffer = await res.arrayBuffer();
    if (
      arrayBuffer.byteLength === 0 ||
      arrayBuffer.byteLength > MAX_VIDEO_STREAM_BYTES
    ) {
      return null;
    }

    const mimeType =
      res.headers.get("content-type")?.split(";")[0]?.trim() || "video/mp4";
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType,
    };
  } catch {
    return null;
  }
}

async function fetchViaSupadata(
  canonicalUrl: string,
  workspaceSupadataKey?: string | null
): Promise<string | null> {
  const apiKey =
    workspaceSupadataKey?.trim() || process.env.SUPADATA_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const endpoint = `https://api.supadata.ai/v1/transcript?url=${encodeURIComponent(
      canonicalUrl
    )}&text=true`;
    const res = await fetch(endpoint, {
      headers: { "x-api-key": apiKey },
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      content?: string | Array<{ text?: string }>;
      text?: string;
    };

    if (typeof data.content === "string" && data.content.trim()) {
      return data.content.trim();
    }
    if (Array.isArray(data.content)) {
      const joined = data.content
        .map((c) => c.text || "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (joined) return joined;
    }
    if (typeof data.text === "string" && data.text.trim()) {
      return data.text.trim();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts caption, thumbnail, and downloadable video stream (or Supadata transcript)
 * from a public Instagram Reel or Post without requiring login.
 */
export async function extractInstagramContent(
  parsed: ParsedMediaUrl,
  options?: { supadataApiKey?: string | null }
): Promise<InstagramExtractionResult> {
  const embedHtml = await fetchEmbedPage(parsed.id);
  const publicHtml = embedHtml ? null : await fetchPublicPostMeta(parsed.id);
  const combinedHtml = embedHtml || publicHtml || "";

  let caption = combinedHtml ? extractCaptionFromHtml(combinedHtml) : null;
  let thumbnailUrl = combinedHtml
    ? extractThumbnailUrlFromHtml(combinedHtml)
    : null;
  let author = combinedHtml ? extractAuthorFromHtml(combinedHtml) : null;
  let videoUrl = combinedHtml ? extractVideoUrlFromHtml(combinedHtml) : null;

  // If embed had caption/thumb but missed videoUrl, try public meta HTML as secondary source
  if (embedHtml && (!videoUrl || !caption)) {
    const secondaryHtml = await fetchPublicPostMeta(parsed.id);
    if (secondaryHtml) {
      if (!videoUrl) videoUrl = extractVideoUrlFromHtml(secondaryHtml);
      if (!caption) caption = extractCaptionFromHtml(secondaryHtml);
      if (!thumbnailUrl) {
        thumbnailUrl = extractThumbnailUrlFromHtml(secondaryHtml);
      }
      if (!author) author = extractAuthorFromHtml(secondaryHtml);
    }
  }

  let videoBuffer: Buffer | null = null;
  let videoMimeType = "video/mp4";

  if (videoUrl) {
    const stream = await downloadVideoStreamSafely(videoUrl);
    if (stream) {
      videoBuffer = stream.buffer;
      videoMimeType = stream.mimeType;
    }
  }

  const title =
    caption?.split(/\r?\n/)[0]?.trim().slice(0, 110) ||
    (author ? `Publicação de ${author} no Instagram` : `Post Instagram (${parsed.id})`);

  if (videoBuffer) {
    return {
      title,
      author,
      thumbnailUrl,
      caption,
      transcriptFromProvider: null,
      videoBuffer,
      videoMimeType,
      extractionMethod: "INSTAGRAM_EMBED_VIDEO",
    };
  }

  // Fallback to Supadata API if configured
  const supadataTranscript = await fetchViaSupadata(
    parsed.canonicalUrl,
    options?.supadataApiKey
  );
  if (supadataTranscript) {
    return {
      title,
      author,
      thumbnailUrl,
      caption,
      transcriptFromProvider: supadataTranscript,
      videoBuffer: null,
      videoMimeType: "video/mp4",
      extractionMethod: "SUPADATA_API",
    };
  }

  if (caption) {
    return {
      title,
      author,
      thumbnailUrl,
      caption,
      transcriptFromProvider: null,
      videoBuffer: null,
      videoMimeType: "video/mp4",
      extractionMethod: "INSTAGRAM_EMBED_CAPTION",
    };
  }

  return {
    title,
    author,
    thumbnailUrl,
    caption: null,
    transcriptFromProvider: null,
    videoBuffer: null,
    videoMimeType: "video/mp4",
    extractionMethod: "NONE",
  };
}

