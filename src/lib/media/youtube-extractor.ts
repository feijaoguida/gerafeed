import { validateSafeRemoteUrl } from "@/lib/affiliate/ssrf";
import { ParsedMediaUrl } from "./url-parser";

export interface YouTubeExtractionResult {
  title: string;
  author: string | null;
  thumbnailUrl: string;
  transcript: string | null;
  description: string | null;
  extractionMethod:
    | "YOUTUBE_CAPTIONS"
    | "SUPADATA_API"
    | "METADATA_ONLY";
}

interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  kind?: string;
}

const CAPTION_ALLOWED_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "video.google.com",
  "timedtext.youtube.com",
];

function decodeHtmlAndXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function selectBestCaptionTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  if (!Array.isArray(tracks) || tracks.length === 0) return null;

  const preferredLangs = ["pt", "pt-br", "pt-pt", "en", "en-us", "es"];
  for (const lang of preferredLangs) {
    const manualMatch = tracks.find(
      (t) =>
        t.languageCode?.toLowerCase() === lang &&
        t.kind !== "asr" &&
        typeof t.baseUrl === "string"
    );
    if (manualMatch) return manualMatch;

    const autoMatch = tracks.find(
      (t) =>
        t.languageCode?.toLowerCase().startsWith(lang.split("-")[0]) &&
        typeof t.baseUrl === "string"
    );
    if (autoMatch) return autoMatch;
  }

  return tracks.find((t) => typeof t.baseUrl === "string") || null;
}

function parseCaptionPayload(rawBody: string): string | null {
  const trimmed = rawBody.trim();
  if (!trimmed) return null;

  // Try json3 format
  if (trimmed.startsWith("{")) {
    try {
      const json = JSON.parse(trimmed) as {
        events?: Array<{ segs?: Array<{ utf8?: string }> }>;
      };
      const pieces: string[] = [];
      for (const ev of json.events || []) {
        if (!Array.isArray(ev.segs)) continue;
        const line = ev.segs
          .map((s) => s.utf8 || "")
          .join("")
          .replace(/\n+/g, " ")
          .trim();
        if (line && line !== "\n") {
          pieces.push(line);
        }
      }
      const joined = pieces.join(" ").replace(/\s+/g, " ").trim();
      if (joined.length >= 20) return joined;
    } catch {
      // Fallback to XML parsing below
    }
  }

  // Parse XML <text>...</text> (IOS/legacy) or <p>...</p> with optional nested <s> (ANDROID timedtext format 3)
  const matches = Array.from(
    trimmed.matchAll(/<(?:text|p)\b[^>]*>([\s\S]*?)<\/(?:text|p)>/gi)
  );
  if (matches.length > 0) {
    const lines = matches
      .map((m) => decodeHtmlAndXmlEntities(m[1] || ""))
      .filter(Boolean);
    const joined = lines.join(" ").replace(/\s+/g, " ").trim();
    if (joined.length >= 20) return joined;
  }

  return null;
}

async function fetchCaptionTextFromTrack(baseUrl: string): Promise<string | null> {
  try {
    const rawUrlObj = new URL(baseUrl);
    const candidateUrls = [rawUrlObj.toString()];

    if (!rawUrlObj.searchParams.has("fmt")) {
      const json3Url = new URL(baseUrl);
      json3Url.searchParams.set("fmt", "json3");
      candidateUrls.push(json3Url.toString());
    }

    for (const candidateUrl of candidateUrls) {
      await validateSafeRemoteUrl(candidateUrl, CAPTION_ALLOWED_HOSTS);

      const res = await fetch(candidateUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) continue;
      const body = await res.text();
      const parsed = parseCaptionPayload(body);
      if (parsed) return parsed;
    }

    return null;
  } catch {
    return null;
  }
}

async function fetchYouTubeOEmbed(canonicalUrl: string): Promise<{
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
} | null> {
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      canonicalUrl
    )}&format=json`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  } catch {
    return null;
  }
}

async function fetchInnertubePlayerData(
  videoId: string,
  innertubeApiKey?: string
): Promise<{
  title?: string;
  author?: string;
  shortDescription?: string;
  captionTracks?: CaptionTrack[];
} | null> {
  const endpoint = innertubeApiKey
    ? `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(innertubeApiKey)}&prettyPrint=false`
    : "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";

  const clients: Array<{
    userAgent: string;
    client: Record<string, unknown>;
    thirdParty?: { embedUrl: string };
  }> = [
    {
      userAgent:
        "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
      client: {
        clientName: "ANDROID",
        clientVersion: "20.10.38",
        androidSdkVersion: 34,
        hl: "pt",
        gl: "BR",
      },
    },
    {
      userAgent:
        "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 17_5 like Mac OS X;)",
      client: {
        clientName: "IOS",
        clientVersion: "20.10.4",
        deviceModel: "iPhone16,2",
        hl: "pt",
        gl: "BR",
      },
    },
    {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      client: {
        clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
        clientVersion: "2.0",
        hl: "pt",
        gl: "BR",
      },
      thirdParty: { embedUrl: "https://www.youtube.com/" },
    },
  ];

  let fallbackMeta: {
    title?: string;
    author?: string;
    shortDescription?: string;
  } | null = null;

  for (const cfg of clients) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": cfg.userAgent,
        },
        body: JSON.stringify({
          context: {
            client: cfg.client,
            ...(cfg.thirdParty ? { thirdParty: cfg.thirdParty } : {}),
          },
          videoId,
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) continue;
      const data = (await res.json()) as {
        videoDetails?: {
          title?: string;
          author?: string;
          shortDescription?: string;
        };
        captions?: {
          playerCaptionsTracklistRenderer?: {
            captionTracks?: CaptionTrack[];
          };
        };
      };

      const tracks =
        data.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      fallbackMeta = {
        title: data.videoDetails?.title,
        author: data.videoDetails?.author,
        shortDescription: data.videoDetails?.shortDescription,
      };

      if (tracks.length > 0) {
        return {
          ...fallbackMeta,
          captionTracks: tracks,
        };
      }
    } catch {
      // Try next Innertube client
    }
  }

  return fallbackMeta ? { ...fallbackMeta, captionTracks: [] } : null;
}

async function fetchWatchPageMetadata(videoId: string): Promise<{
  title?: string;
  shortDescription?: string;
  captionTracks?: CaptionTrack[];
  innertubeApiKey?: string;
} | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/watch?v=${videoId}&hl=pt-BR`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
        },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return null;
    const html = await res.text();

    const innertubeApiKey = html.match(
      /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/
    )?.[1];

    let captionTracks: CaptionTrack[] = [];
    const captionsMatch = html.match(/"captionTracks":(\[[\s\S]*?\])/);
    if (captionsMatch && captionsMatch[1]) {
      try {
        captionTracks = JSON.parse(captionsMatch[1]) as CaptionTrack[];
      } catch {
        captionTracks = [];
      }
    }

    const titleMatch = html.match(
      /<meta\s+property="og:title"\s+content="([^"]+)"/i
    );
    const descMatch =
      html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/) ||
      html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/i);

    let shortDescription: string | undefined;
    if (descMatch && descMatch[1]) {
      try {
        shortDescription = JSON.parse(`"${descMatch[1]}"`);
      } catch {
        shortDescription = decodeHtmlAndXmlEntities(descMatch[1]);
      }
    }

    return {
      title: titleMatch?.[1]
        ? decodeHtmlAndXmlEntities(titleMatch[1])
        : undefined,
      shortDescription,
      captionTracks,
      innertubeApiKey,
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
 * Extracts metadata, native closed captions, and optional Supadata fallback from a YouTube video.
 * Gemini multimodal URL transcription fallback is handled downstream when transcript is null.
 */
export async function extractYouTubeContent(
  parsed: ParsedMediaUrl,
  options?: { supadataApiKey?: string | null }
): Promise<YouTubeExtractionResult> {
  const [oEmbed, pageMeta] = await Promise.all([
    fetchYouTubeOEmbed(parsed.canonicalUrl),
    fetchWatchPageMetadata(parsed.id),
  ]);

  const innertube = await fetchInnertubePlayerData(
    parsed.id,
    pageMeta?.innertubeApiKey
  );

  const title =
    oEmbed?.title?.trim() ||
    innertube?.title?.trim() ||
    pageMeta?.title?.trim() ||
    `Vídeo YouTube (${parsed.id})`;
  const author = oEmbed?.author_name?.trim() || innertube?.author?.trim() || null;
  const thumbnailUrl =
    oEmbed?.thumbnail_url?.trim() ||
    `https://i.ytimg.com/vi/${parsed.id}/hqdefault.jpg`;
  const description =
    innertube?.shortDescription?.trim() ||
    pageMeta?.shortDescription?.trim() ||
    null;

  // Prefer Innertube ANDROID/IOS tracks (non-POT timedtext URLs) before HTML tracks
  const candidateTrackLists: CaptionTrack[][] = [
    innertube?.captionTracks || [],
    pageMeta?.captionTracks || [],
  ];

  // Layer 1: Native YouTube Closed Captions
  for (const trackList of candidateTrackLists) {
    const bestTrack = selectBestCaptionTrack(trackList);
    if (!bestTrack) continue;
    const captionText = await fetchCaptionTextFromTrack(bestTrack.baseUrl);
    if (captionText) {
      return {
        title,
        author,
        thumbnailUrl,
        transcript: captionText,
        description,
        extractionMethod: "YOUTUBE_CAPTIONS",
      };
    }
  }

  // Layer 2: Optional Supadata Managed API
  const supadataTranscript = await fetchViaSupadata(
    parsed.canonicalUrl,
    options?.supadataApiKey
  );
  if (supadataTranscript) {
    return {
      title,
      author,
      thumbnailUrl,
      transcript: supadataTranscript,
      description,
      extractionMethod: "SUPADATA_API",
    };
  }

  // Layer 3: Metadata only (downstream service may use Gemini fileUri or fallback to description)
  return {
    title,
    author,
    thumbnailUrl,
    transcript: null,
    description,
    extractionMethod: "METADATA_ONLY",
  };
}

