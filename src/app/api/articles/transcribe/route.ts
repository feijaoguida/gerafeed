import path from "path";
import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { BillingService, PUBLISHING_FEATURES } from "@/lib/billing";
import { handleApiError, logSystemError } from "@/lib/errors/service";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { ResolverError, SSRFSecurityError } from "@/lib/affiliate/ssrf";
import { parseAndValidateMediaUrl } from "@/lib/media/url-parser";
import { extractYouTubeContent } from "@/lib/media/youtube-extractor";
import { extractInstagramContent } from "@/lib/media/instagram-extractor";
import {
  MAX_AUDIO_UPLOAD_BYTES,
  resolveWorkspaceSupadataKey,
  transcribeAudioBuffer,
  transcribeYouTubeUrlWithGemini,
} from "@/lib/ai/transcription";
import { validateSafeRemoteUrl } from "@/lib/affiliate/ssrf";
import { validateAndOptimizeUploadedImage } from "@/lib/imageProcessor";

export const maxDuration = 300;

const SECURE_RESPONSE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

async function tryConvertRemoteThumbnailToDataUri(
  remoteUrl: string | null
): Promise<string | null> {
  if (!remoteUrl) return null;
  try {
    await validateSafeRemoteUrl(remoteUrl);
    const res = await fetch(remoteUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return null;
    const optimized = await validateAndOptimizeUploadedImage(buf, {
      generateModified: false,
      maxWidth: 1200,
    });
    return optimized.imageUrl;
  } catch {
    return null;
  }
}

function buildTitleFromFilename(rawFilename: string): string {
  const safeBase = path.basename(rawFilename.trim());
  const withoutExt = safeBase.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.toLowerCase().startsWith("gravacao")) {
    return "";
  }
  return cleaned.slice(0, 110);
}

function buildTitleFromTranscript(transcript: string): string {
  const firstLine = transcript.split(/[.!?\r\n]/)[0]?.trim() || "";
  return firstLine.slice(0, 95);
}

/**
 * POST /api/articles/transcribe
 * Unified endpoint supporting:
 * 1. multipart/form-data with `file` (.mp3, .m4a, .ogg, .wav, .webm <= 25MB)
 * 2. application/json with `url` (YouTube or Instagram public link)
 */
export async function POST(request: Request) {
  let workspaceId: string | null = null;

  try {
    workspaceId = await getSessionWorkspaceId();
    if (!workspaceId) {
      return NextResponse.json(
        { error: "Não autorizado. Faça login para transcrever conteúdos." },
        { status: 401, headers: SECURE_RESPONSE_HEADERS }
      );
    }

    const hasManualCreation = await BillingService.hasFeature(
      workspaceId,
      PUBLISHING_FEATURES.MANUAL_CREATION
    );
    if (!hasManualCreation) {
      return NextResponse.json(
        {
          error:
            "O módulo Criar Matéria / Pauta não está habilitado no seu plano atual.",
          limitReached: true,
          resource: PUBLISHING_FEATURES.MANUAL_CREATION,
        },
        { status: 403, headers: SECURE_RESPONSE_HEADERS }
      );
    }

    const clientIp = extractClientIp(request);
    const rate = checkRateLimit(`transcribe:${workspaceId}:${clientIp}`, {
      maxRequests: 20,
      windowMs: 5 * 60 * 1000,
    });

    if (!rate.allowed) {
      await logSystemError({
        workspaceId,
        screen: "Criar Matéria / Transcrição Multimídia",
        path: "/api/articles/transcribe",
        method: "POST",
        module: "AI",
        statusCode: 429,
        errorMessage: "Limite temporário de transcrições atingido.",
        ipAddress: clientIp,
      });

      return NextResponse.json(
        {
          error: `Muitas solicitações de transcrição em sequência. Aguarde ${rate.retryAfterSeconds}s e tente novamente.`,
        },
        {
          status: 429,
          headers: {
            ...SECURE_RESPONSE_HEADERS,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const contentType = request.headers.get("content-type") || "";

    // =========================================================
    // MODO 1: Upload de Arquivo de Áudio (MP3 / M4A / OGG / WAV / WebM)
    // =========================================================
    if (contentType.includes("multipart/form-data")) {
      const hasAudioFeature = await BillingService.hasFeature(
        workspaceId,
        PUBLISHING_FEATURES.AUDIO_TRANSCRIPTION
      );
      if (!hasAudioFeature) {
        return NextResponse.json(
          {
            error:
              "A transcrição de Áudio MP3 / Voz não está habilitada no seu plano atual. Faça upgrade para liberar este recurso.",
            limitReached: true,
            resource: PUBLISHING_FEATURES.AUDIO_TRANSCRIPTION,
          },
          { status: 403, headers: SECURE_RESPONSE_HEADERS }
        );
      }

      // TODO(security): Integrar scanner antimalware externo (ex.: ClamAV/ICAP) caso
      // uploads de áudio passem a ser persistidos em disco ou object storage futuramente;
      // atualmente o buffer é validado por Magic Bytes em memória e nunca gravado nem executado.
      const formData = await request.formData();
      const file = formData.get("file");

      if (!file || !(file instanceof Blob)) {
        return NextResponse.json(
          { error: "Nenhum arquivo de áudio foi enviado." },
          { status: 400, headers: SECURE_RESPONSE_HEADERS }
        );
      }

      if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "O arquivo de áudio excede o limite máximo de 25 MB." },
          { status: 400, headers: SECURE_RESPONSE_HEADERS }
        );
      }

      const rawName =
        "name" in file && typeof file.name === "string" ? file.name : "audio.mp3";
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const result = await transcribeAudioBuffer({
        buffer,
        filename: rawName,
        declaredMimeType: file.type,
        workspaceId,
      });

      const suggestedTitle =
        buildTitleFromFilename(rawName) ||
        buildTitleFromTranscript(result.transcript);

      return NextResponse.json(
        {
          success: true,
          sourceType: "AUDIO_FILE",
          title: suggestedTitle,
          transcript: result.transcript,
          thumbnailUrl: null,
          author: null,
          canonicalUrl: null,
          providerUsed: result.providerUsed,
          warning: null,
        },
        { headers: SECURE_RESPONSE_HEADERS }
      );
    }

    // =========================================================
    // MODO 2: Link do YouTube ou Instagram
    // =========================================================
    const hasLinkFeature = await BillingService.hasFeature(
      workspaceId,
      PUBLISHING_FEATURES.MEDIA_LINK_TRANSCRIPTION
    );
    if (!hasLinkFeature) {
      return NextResponse.json(
        {
          error:
            "A transcrição de links do YouTube / Instagram não está habilitada no seu plano atual. Faça upgrade para liberar este recurso.",
          limitReached: true,
          resource: PUBLISHING_FEATURES.MEDIA_LINK_TRANSCRIPTION,
        },
        { status: 403, headers: SECURE_RESPONSE_HEADERS }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";

    let parsedUrl;
    try {
      parsedUrl = await parseAndValidateMediaUrl(rawUrl);
    } catch (urlErr) {
      if (urlErr instanceof SSRFSecurityError) {
        await logSystemError({
          workspaceId,
          screen: "Criar Matéria / Transcrição Multimídia",
          path: "/api/articles/transcribe",
          method: "POST",
          module: "AI",
          statusCode: 400,
          query: { url: rawUrl.slice(0, 200) },
          error: urlErr,
          ipAddress: clientIp,
        });
      }
      if (urlErr instanceof ResolverError) {
        return NextResponse.json(
          { error: urlErr.message },
          { status: 400, headers: SECURE_RESPONSE_HEADERS }
        );
      }
      throw urlErr;
    }

    // ---------------------------------------------------------
    // 2A. YouTube (Vídeo, Shorts, Live)
    // ---------------------------------------------------------
    const supadataApiKey = await resolveWorkspaceSupadataKey(workspaceId);

    if (parsedUrl.platform === "YOUTUBE") {
      const yt = await extractYouTubeContent(parsedUrl, { supadataApiKey });

      if (yt.transcript) {
        return NextResponse.json(
          {
            success: true,
            sourceType: "YOUTUBE",
            title: yt.title,
            transcript: yt.transcript,
            thumbnailUrl: yt.thumbnailUrl,
            author: yt.author,
            canonicalUrl: parsedUrl.canonicalUrl,
            providerUsed:
              yt.extractionMethod === "SUPADATA_API"
                ? "Supadata API (YouTube)"
                : "Legendas Nativas do YouTube",
            warning: null,
          },
          { headers: SECURE_RESPONSE_HEADERS }
        );
      }

      // Fallback 1: Google Gemini Multimodal direto via URL pública do YouTube
      const geminiResult = await transcribeYouTubeUrlWithGemini(
        parsedUrl.canonicalUrl,
        workspaceId
      );

      if (geminiResult.status === "ok" && geminiResult.transcript) {
        return NextResponse.json(
          {
            success: true,
            sourceType: "YOUTUBE",
            title: yt.title,
            transcript: geminiResult.transcript,
            thumbnailUrl: yt.thumbnailUrl,
            author: yt.author,
            canonicalUrl: parsedUrl.canonicalUrl,
            providerUsed:
              geminiResult.providerUsed || "Google Gemini Video (YouTube URL)",
            warning: null,
          },
          { headers: SECURE_RESPONSE_HEADERS }
        );
      }

      // Fallback 2: Descrição detalhada do vídeo se disponível
      if (yt.description && yt.description.length >= 60) {
        const descriptionWarning =
          geminiResult.status === "error"
            ? `Não foi possível extrair legendas públicas e o Google Gemini retornou um erro (${geminiResult.errorMessage}). Importamos o título e a descrição oficial do vídeo.`
            : "Este vídeo não disponibilizou legendas automáticas públicas. Importamos o título e a descrição oficial; para transcrever o áudio de vídeos sem legenda, configure uma chave do Google Gemini ou Supadata em Configurações > Inteligência Artificial > Áudio & Vídeo.";

        return NextResponse.json(
          {
            success: true,
            sourceType: "YOUTUBE",
            title: yt.title,
            transcript: `Título do Vídeo: ${yt.title}\nCanal: ${
              yt.author || "YouTube"
            }\n\nDescrição / Roteiro informado no vídeo:\n${yt.description}`,
            thumbnailUrl: yt.thumbnailUrl,
            author: yt.author,
            canonicalUrl: parsedUrl.canonicalUrl,
            providerUsed: "Metadados e Descrição do YouTube",
            warning: descriptionWarning,
          },
          { headers: SECURE_RESPONSE_HEADERS }
        );
      }

      await logSystemError({
        workspaceId,
        screen: "Criar Matéria / Transcrição YouTube",
        path: "/api/articles/transcribe",
        method: "POST",
        module: "AI",
        statusCode: 422,
        query: {
          url: parsedUrl.canonicalUrl,
          geminiStatus: geminiResult.status,
          geminiHttpStatus: geminiResult.httpStatus ?? null,
          geminiModel: geminiResult.modelUsed ?? null,
          geminiError: geminiResult.errorMessage ?? null,
        },
        errorMessage:
          geminiResult.status === "error"
            ? `YouTube sem legendas acessíveis; fallback Gemini falhou: ${geminiResult.errorMessage}`
            : "YouTube sem legendas acessíveis e sem fallback Gemini ativo.",
        ipAddress: clientIp,
      });

      const userErrorMessage =
        geminiResult.status === "error"
          ? `Não foi possível extrair legendas públicas deste vídeo do YouTube e o fallback do Google Gemini falhou: ${geminiResult.errorMessage} Como alternativa, configure uma chave da Supadata em Configurações > Inteligência Artificial > Áudio & Vídeo ou envie o áudio MP3.`
          : "Não foi possível extrair legendas públicas deste vídeo do YouTube. O Groq/OpenAI Whisper funciona apenas com arquivos de áudio (MP3); para links do YouTube sem legenda acessível, configure uma chave do Google Gemini ou Supadata em Configurações > Inteligência Artificial > Áudio & Vídeo, ou envie o áudio MP3.";

      return NextResponse.json(
        {
          error: userErrorMessage,
        },
        { status: 422, headers: SECURE_RESPONSE_HEADERS }
      );
    }

    // ---------------------------------------------------------
    // 2B. Instagram (Reels / Posts públicos)
    // ---------------------------------------------------------
    const ig = await extractInstagramContent(parsedUrl, { supadataApiKey });
    const safeIgThumbnail = await tryConvertRemoteThumbnailToDataUri(
      ig.thumbnailUrl
    );

    if (ig.videoBuffer) {
      const audioResult = await transcribeAudioBuffer({
        buffer: ig.videoBuffer,
        declaredMimeType: ig.videoMimeType,
        workspaceId,
      });

      const combinedTranscript = ig.caption
        ? `Transcrição do áudio do vídeo:\n${audioResult.transcript}\n\nLegenda da publicação (${
            ig.author || "Instagram"
          }):\n${ig.caption}`
        : audioResult.transcript;

      return NextResponse.json(
        {
          success: true,
          sourceType: "INSTAGRAM",
          title: ig.title,
          transcript: combinedTranscript,
          thumbnailUrl: safeIgThumbnail,
          author: ig.author,
          canonicalUrl: parsedUrl.canonicalUrl,
          providerUsed: `Instagram Embed + ${audioResult.providerUsed}`,
          warning: null,
        },
        { headers: SECURE_RESPONSE_HEADERS }
      );
    }

    if (ig.transcriptFromProvider) {
      const combinedTranscript =
        ig.caption && !ig.transcriptFromProvider.includes(ig.caption.slice(0, 30))
          ? `Transcrição do vídeo:\n${ig.transcriptFromProvider}\n\nLegenda da publicação (${
              ig.author || "Instagram"
            }):\n${ig.caption}`
          : ig.transcriptFromProvider;

      return NextResponse.json(
        {
          success: true,
          sourceType: "INSTAGRAM",
          title: ig.title,
          transcript: combinedTranscript,
          thumbnailUrl: safeIgThumbnail,
          author: ig.author,
          canonicalUrl: parsedUrl.canonicalUrl,
          providerUsed: "Supadata API (Instagram)",
          warning: null,
        },
        { headers: SECURE_RESPONSE_HEADERS }
      );
    }

    if (ig.caption) {
      return NextResponse.json(
        {
          success: true,
          sourceType: "INSTAGRAM",
          title: ig.title,
          transcript: `Publicação do Instagram (${
            ig.author || "Perfil Público"
          }):\n\n${ig.caption}`,
          thumbnailUrl: safeIgThumbnail,
          author: ig.author,
          canonicalUrl: parsedUrl.canonicalUrl,
          providerUsed: "Legenda Pública do Instagram",
          warning:
            "A legenda do post foi importada, mas o Instagram não liberou o download direto do áudio deste Reel. Se houver fala importante no vídeo, envie o áudio na aba Áudio MP3.",
        },
        { headers: SECURE_RESPONSE_HEADERS }
      );
    }

    await logSystemError({
      workspaceId,
      screen: "Criar Matéria / Transcrição Instagram",
      path: "/api/articles/transcribe",
      method: "POST",
      module: "AI",
      statusCode: 422,
      query: { url: parsedUrl.canonicalUrl },
      errorMessage:
        "Instagram retornou página bloqueada/privada sem caption ou video_url.",
      ipAddress: clientIp,
    });

    return NextResponse.json(
      {
        error:
          "Não foi possível acessar os dados deste link do Instagram (o post pode ser privado, exigir login ou estar temporariamente limitado pela Meta). Como alternativa rápida no celular, envie o áudio na aba Áudio MP3 ou cole a legenda na aba Texto.",
      },
      { status: 422, headers: SECURE_RESPONSE_HEADERS }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("assinatura binária") ||
        error.message.includes("excede o limite") ||
        error.message.includes("Extensão de arquivo") ||
        error.message.includes("Tipo MIME") ||
        error.message.includes("Arquivo de áudio") ||
        error.message.includes("Arquivo inválido") ||
        error.message.includes("Nenhum provedor de IA compatível"))
    ) {
      await logSystemError({
        workspaceId,
        screen: "Criar Matéria / Transcrição Multimídia",
        path: "/api/articles/transcribe",
        method: "POST",
        module: "AI",
        statusCode: 400,
        error,
      });

      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: SECURE_RESPONSE_HEADERS }
      );
    }

    return handleApiError(error, request, {
      module: "AI",
      screen: "Criar Matéria / Transcrição Multimídia (YouTube/Instagram/MP3)",
      workspaceId,
      userFacingMessage:
        "Não foi possível transcrever este conteúdo no momento. Tente novamente ou cole o texto manualmente.",
    });
  }
}
