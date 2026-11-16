import {
  validateSafeRemoteUrl,
  ResolverError,
  SSRFSecurityError,
} from "@/lib/affiliate/ssrf";

export type MediaPlatform = "YOUTUBE" | "INSTAGRAM";

export interface ParsedMediaUrl {
  platform: MediaPlatform;
  id: string;
  canonicalUrl: string;
  originalUrl: string;
}

const YOUTUBE_ALLOWED_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
];

const INSTAGRAM_ALLOWED_HOSTS = ["instagram.com", "www.instagram.com"];

export const ALLOWED_MEDIA_HOSTS = [
  ...YOUTUBE_ALLOWED_HOSTS,
  ...INSTAGRAM_ALLOWED_HOSTS,
];

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const INSTAGRAM_SHORTCODE_REGEX = /^[a-zA-Z0-9_-]{5,35}$/;

/**
 * Extracts a 11-character YouTube video ID from standard watch, youtu.be, shorts, live, or embed URLs.
 */
export function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.includes(host)) {
    return null;
  }

  let candidate: string | null = null;

  if (host === "youtu.be") {
    const parts = url.pathname.split("/").filter(Boolean);
    candidate = parts[0] || null;
  } else {
    const pathParts = url.pathname.split("/").filter(Boolean);
    if (url.pathname === "/watch" || url.searchParams.has("v")) {
      candidate = url.searchParams.get("v");
    } else if (
      pathParts.length >= 2 &&
      ["shorts", "live", "embed", "v"].includes(pathParts[0].toLowerCase())
    ) {
      candidate = pathParts[1];
    }
  }

  if (candidate && YOUTUBE_ID_REGEX.test(candidate)) {
    return candidate;
  }
  return null;
}

/**
 * Extracts an Instagram shortcode from /reel/, /reels/, /p/, or /tv/ URLs.
 */
export function extractInstagramShortcode(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!INSTAGRAM_ALLOWED_HOSTS.includes(host)) {
    return null;
  }

  const pathParts = url.pathname.split("/").filter(Boolean);
  // Supports /reel/{code}, /reels/{code}, /p/{code}, /tv/{code}
  // Also supports /{username}/reel/{code} or /{username}/p/{code}
  for (let i = 0; i < pathParts.length - 1; i++) {
    const segment = pathParts[i].toLowerCase();
    if (["reel", "reels", "p", "tv"].includes(segment)) {
      const candidate = pathParts[i + 1];
      if (candidate && INSTAGRAM_SHORTCODE_REGEX.test(candidate)) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Synchronous structural validation and parsing of a YouTube or Instagram URL.
 * Rejects non-HTTP(S) schemes, embedded credentials, and non-allowlisted domains.
 */
export function parseMediaUrlSync(rawUrl: string): ParsedMediaUrl {
  if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new ResolverError("Informe a URL do vídeo do YouTube ou Instagram.", "INVALID_URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ResolverError(
      "URL inválida. Cole um link completo começando com https://",
      "INVALID_URL"
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SSRFSecurityError(
      "Protocolo inválido. Utilize apenas links http:// ou https://"
    );
  }

  if (parsed.username || parsed.password) {
    throw new SSRFSecurityError(
      "URLs com credenciais embutidas não são permitidas."
    );
  }

  const host = parsed.hostname.toLowerCase();

  if (YOUTUBE_ALLOWED_HOSTS.includes(host)) {
    const videoId = extractYouTubeVideoId(parsed);
    if (!videoId) {
      throw new ResolverError(
        "Link do YouTube inválido. Use um link de vídeo, Shorts ou Live (ex: youtube.com/watch?v=... ou youtu.be/...).",
        "INVALID_URL"
      );
    }

    return {
      platform: "YOUTUBE",
      id: videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      originalUrl: rawUrl.trim(),
    };
  }

  if (INSTAGRAM_ALLOWED_HOSTS.includes(host)) {
    const shortcode = extractInstagramShortcode(parsed);
    if (!shortcode) {
      throw new ResolverError(
        "Link do Instagram inválido. Envie um link público de Reel ou Post (ex: instagram.com/reel/... ou instagram.com/p/...).",
        "INVALID_URL"
      );
    }

    return {
      platform: "INSTAGRAM",
      id: shortcode,
      canonicalUrl: `https://www.instagram.com/p/${shortcode}/`,
      originalUrl: rawUrl.trim(),
    };
  }

  throw new SSRFSecurityError(
    "Domínio não suportado. Envie apenas links oficiais do YouTube ou do Instagram."
  );
}

/**
 * Full async validation of a media URL combining structural parsing and DNS/IP SSRF verification.
 */
export async function parseAndValidateMediaUrl(
  rawUrl: string
): Promise<ParsedMediaUrl> {
  const parsed = parseMediaUrlSync(rawUrl);
  await validateSafeRemoteUrl(parsed.canonicalUrl, ALLOWED_MEDIA_HOSTS);
  return parsed;
}

