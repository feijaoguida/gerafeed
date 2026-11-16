import crypto from "crypto";
import path from "path";
import OpenAI, { toFile } from "openai";
import { getConfig, DEFAULT_WORKSPACE_ID } from "@/lib/config";
import { decrypt } from "@/lib/crypto";
import { AIProviderConfigStored } from "./service";
import {
  DEFAULT_TRANSCRIPTION_MODELS,
  TranscriptionProviderType,
  TranscriptionSettingsStored,
} from "./transcription-types";

export const MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
export const MIN_AUDIO_UPLOAD_BYTES = 128;

export const ALLOWED_AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".m4a",
  ".mp4",
  ".ogg",
  ".oga",
  ".opus",
  ".wav",
  ".webm",
]);

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/webm",
  "video/mp4",
  "video/webm",
]);

export interface ValidatedAudioBuffer {
  format: "mp3" | "mp4" | "ogg" | "wav" | "webm";
  mimeType: string;
  extension: string;
  safeFilename: string;
  sizeBytes: number;
}

export interface AudioTranscriptionResult {
  transcript: string;
  providerUsed: string;
  format: string;
}

/**
 * Inspects binary Magic Bytes to verify the buffer is a legitimate audio/media file
 * (MP3, M4A/MP4, OGG/Opus, WAV, or WebM) regardless of user-supplied filename or MIME header.
 */
export function detectAudioFormatFromMagicBytes(buffer: Buffer): {
  format: "mp3" | "mp4" | "ogg" | "wav" | "webm";
  mimeType: string;
  extension: string;
} | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // 1. MP3 with ID3v2 header ("ID3")
  if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) {
    return { format: "mp3", mimeType: "audio/mpeg", extension: "mp3" };
  }

  // 2. Raw MP3 MPEG audio frame sync (11 bits set: 0xFF followed by 0xE0 mask)
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
    return { format: "mp3", mimeType: "audio/mpeg", extension: "mp3" };
  }

  // 3. M4A / MP4 ISO Base Media File Format ("ftyp" at offset 4..8)
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    return { format: "mp4", mimeType: "audio/mp4", extension: "m4a" };
  }

  // 4. OGG / Opus ("OggS" at offset 0..4)
  if (buffer.subarray(0, 4).toString("ascii") === "OggS") {
    return { format: "ogg", mimeType: "audio/ogg", extension: "ogg" };
  }

  // 5. WAV ("RIFF" at 0..4 and "WAVE" at 8..12)
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return { format: "wav", mimeType: "audio/wav", extension: "wav" };
  }

  // 6. WebM / Matroska EBML header (0x1A 0x45 0xDF 0xA3)
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { format: "webm", mimeType: "audio/webm", extension: "webm" };
  }

  return null;
}

/**
 * Validates size limits, extension/MIME allow-lists, and binary Magic Bytes for an uploaded audio buffer.
 * Generates an unpredictable random filename so user-provided names never touch downstream paths.
 */
export function validateAudioBuffer(
  buffer: Buffer,
  options?: { filename?: string; declaredMimeType?: string }
): ValidatedAudioBuffer {
  if (!buffer || buffer.length === 0) {
    throw new Error("Arquivo de áudio vazio.");
  }

  if (buffer.length < MIN_AUDIO_UPLOAD_BYTES) {
    throw new Error("Arquivo de áudio muito curto ou corrompido.");
  }

  if (buffer.length > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error("O arquivo de áudio excede o limite máximo permitido de 25 MB.");
  }

  if (options?.filename && options.filename.trim()) {
    const safeBasename = path.basename(options.filename.trim());
    const ext = path.extname(safeBasename).toLowerCase();
    if (ext && !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
      throw new Error(
        "Extensão de arquivo não permitida. Envie apenas áudios MP3, M4A, OGG, WAV ou WebM."
      );
    }
  }

  if (options?.declaredMimeType && options.declaredMimeType.trim()) {
    const baseMime = options.declaredMimeType.split(";")[0].trim().toLowerCase();
    if (baseMime && baseMime !== "application/octet-stream" && !ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
      throw new Error(
        "Tipo MIME não permitido. Envie apenas arquivos de áudio MP3, M4A, OGG, WAV ou WebM."
      );
    }
  }

  const detected = detectAudioFormatFromMagicBytes(buffer);
  if (!detected) {
    throw new Error(
      "Arquivo inválido: a assinatura binária não corresponde a um áudio MP3, M4A, OGG, WAV ou WebM válido."
    );
  }

  const safeFilename = `audio-${crypto.randomUUID()}.${detected.extension}`;

  return {
    format: detected.format,
    mimeType: detected.mimeType,
    extension: detected.extension,
    safeFilename,
    sizeBytes: buffer.length,
  };
}

interface TranscriptionCredentials {
  effectiveProvider: TranscriptionProviderType | null;
  effectiveApiKey: string;
  effectiveModel?: string;
  effectiveBaseUrl?: string;
  isInherited: boolean;
  workspaceMainProvider: string;
  supadataApiKey: string;
  envOpenAiKey: string;
  envGroqKey: string;
  envGeminiKey: string;
}

function normalizeTextAiToTranscriptionProvider(
  provider?: string,
  baseUrl?: string
): TranscriptionProviderType | null {
  if (provider === "openai") return "openai";
  if (provider === "gemini") return "gemini";
  if (provider === "openai-compatible") {
    const lowerUrl = (baseUrl || "").toLowerCase();
    if (lowerUrl.includes("groq.com")) return "groq";
    if (lowerUrl.includes("openrouter.ai")) return "openrouter";
  }
  return null;
}

function safeDecryptKey(encrypted?: string): string {
  if (!encrypted) return "";
  try {
    return decrypt(encrypted);
  } catch {
    return "";
  }
}

export async function resolveTranscriptionCredentials(
  workspaceId: string
): Promise<TranscriptionCredentials> {
  const [transcriptionConfig, mainAiConfig] = await Promise.all([
    getConfig<TranscriptionSettingsStored>("transcriptionSettings", workspaceId),
    getConfig<AIProviderConfigStored>("aiProvider", workspaceId),
  ]);

  const workspaceMainProvider = mainAiConfig?.provider || "openai";
  const inheritedProvider = normalizeTextAiToTranscriptionProvider(
    workspaceMainProvider,
    mainAiConfig?.baseUrl
  );

  const mainApiKey = safeDecryptKey(mainAiConfig?.apiKey);
  const dedicatedApiKey = safeDecryptKey(transcriptionConfig?.customApiKey);
  const supadataApiKey =
    safeDecryptKey(transcriptionConfig?.supadataApiKey) ||
    process.env.SUPADATA_API_KEY?.trim() ||
    "";

  const useSameKeyAsTextAi =
    transcriptionConfig?.useSameKeyAsTextAi !== undefined
      ? transcriptionConfig.useSameKeyAsTextAi
      : inheritedProvider !== null;

  let effectiveProvider: TranscriptionProviderType | null = null;
  let effectiveApiKey = "";
  let effectiveModel: string | undefined;
  let effectiveBaseUrl: string | undefined;
  let isInherited = false;

  if (!useSameKeyAsTextAi && transcriptionConfig?.provider && dedicatedApiKey) {
    effectiveProvider = transcriptionConfig.provider;
    effectiveApiKey = dedicatedApiKey;
    effectiveModel = transcriptionConfig.customModel?.trim() || undefined;
  } else if (useSameKeyAsTextAi && inheritedProvider && mainApiKey) {
    effectiveProvider = inheritedProvider;
    effectiveApiKey = mainApiKey;
    isInherited = true;
    effectiveBaseUrl = mainAiConfig?.baseUrl;

    if (inheritedProvider === "gemini" && mainAiConfig?.model?.trim()) {
      effectiveModel = mainAiConfig.model.trim();
    }
    if (transcriptionConfig?.customModel?.trim()) {
      effectiveModel = transcriptionConfig.customModel.trim();
    }
  } else if (transcriptionConfig?.provider && dedicatedApiKey) {
    effectiveProvider = transcriptionConfig.provider;
    effectiveApiKey = dedicatedApiKey;
    effectiveModel = transcriptionConfig.customModel?.trim() || undefined;
  }

  const envOpenAiKey =
    process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== "sk-..."
      ? process.env.OPENAI_API_KEY.trim()
      : "";
  const envGroqKey = process.env.GROQ_API_KEY?.trim() || "";
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || "";

  return {
    effectiveProvider,
    effectiveApiKey,
    effectiveModel,
    effectiveBaseUrl,
    isInherited,
    workspaceMainProvider,
    supadataApiKey,
    envOpenAiKey,
    envGroqKey,
    envGeminiKey,
  };
}

export async function resolveWorkspaceSupadataKey(
  workspaceId: string
): Promise<string | null> {
  const creds = await resolveTranscriptionCredentials(workspaceId);
  return creds.supadataApiKey || null;
}

async function transcribeBufferWithOpenRouter(params: {
  buffer: Buffer;
  format: "mp3" | "mp4" | "ogg" | "wav" | "webm";
  apiKey: string;
  model?: string;
  baseUrl?: string;
}): Promise<string> {
  const endpoint = params.baseUrl?.includes("/chat/completions")
    ? params.baseUrl
    : "https://openrouter.ai/api/v1/chat/completions";
  const model = params.model || DEFAULT_TRANSCRIPTION_MODELS.openrouter;
  const audioFormat = params.format === "mp4" ? "m4a" : params.format;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Transcreva fielmente todo o conteúdo falado deste áudio em texto claro e bem pontuado (em português, ou no idioma original falado). Não invente fatos nem resuma; entregue apenas a transcrição.",
            },
            {
              type: "input_audio",
              input_audio: {
                data: params.buffer.toString("base64"),
                format: audioFormat,
              },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Falha na transcrição via OpenRouter (${res.status}): ${errText.slice(0, 180)}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  if (!text) {
    throw new Error(
      "O modelo configurado no OpenRouter não retornou transcrição para este áudio."
    );
  }
  return text;
}

async function transcribeWithOpenAIWhisper(params: {
  buffer: Buffer;
  safeFilename: string;
  mimeType: string;
  apiKey: string;
  baseUrl?: string;
  model: string;
}): Promise<string> {
  const client = new OpenAI({
    apiKey: params.apiKey,
    baseURL: params.baseUrl || undefined,
    timeout: 60000,
  });

  const file = await toFile(params.buffer, params.safeFilename, {
    type: params.mimeType,
  });

  const response = await client.audio.transcriptions.create({
    file,
    model: params.model,
    language: "pt",
  });

  const text = typeof response.text === "string" ? response.text.trim() : "";
  if (!text) {
    throw new Error("O serviço Whisper não retornou texto transcrito.");
  }
  return text;
}

async function transcribeBufferWithGemini(params: {
  buffer: Buffer;
  mimeType: string;
  apiKey: string;
  model?: string;
  baseUrl?: string;
}): Promise<string> {
  const baseUrl = (
    params.baseUrl || "https://generativelanguage.googleapis.com/v1beta"
  ).replace(/\/+$/, "");
  const model = params.model || "gemini-1.5-flash";
  const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType,
                data: params.buffer.toString("base64"),
              },
            },
            {
              text: "Transcreva fielmente todo o conteúdo falado deste áudio em texto claro e organizado em português (ou no idioma original falado, se não for português). Não invente fatos nem resuma; entregue a transcrição completa com pontuação correta.",
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Falha na transcrição via Gemini (${res.status}): ${errText.slice(0, 180)}`
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  if (!text) {
    throw new Error("A API do Gemini não retornou texto na transcrição do áudio.");
  }
  return text;
}

/**
 * Transcribes a validated audio buffer (MP3, M4A, OGG, WAV, WebM) using the workspace's configured AI provider
 * or configured environment fallbacks (OpenAI Whisper, Groq Whisper, or Google Gemini Multimodal).
 */
export async function transcribeAudioBuffer(params: {
  buffer: Buffer;
  filename?: string;
  declaredMimeType?: string;
  workspaceId?: string;
}): Promise<AudioTranscriptionResult> {
  const validated = validateAudioBuffer(params.buffer, {
    filename: params.filename,
    declaredMimeType: params.declaredMimeType,
  });

  const workspaceId = params.workspaceId || DEFAULT_WORKSPACE_ID;
  const creds = await resolveTranscriptionCredentials(workspaceId);

  type EngineCandidate = {
    label: string;
    run: () => Promise<string>;
  };

  const candidates: EngineCandidate[] = [];

  // 1. Prioritize the Workspace's configured audio/video provider (dedicated or inherited)
  if (creds.effectiveProvider === "gemini" && creds.effectiveApiKey) {
    candidates.push({
      label: "Google Gemini Multimodal",
      run: () =>
        transcribeBufferWithGemini({
          buffer: params.buffer,
          mimeType: validated.mimeType,
          apiKey: creds.effectiveApiKey,
          model: creds.effectiveModel || DEFAULT_TRANSCRIPTION_MODELS.gemini,
          baseUrl: creds.effectiveBaseUrl,
        }),
    });
  } else if (creds.effectiveProvider === "groq" && creds.effectiveApiKey) {
    candidates.push({
      label: "Groq Whisper",
      run: () =>
        transcribeWithOpenAIWhisper({
          buffer: params.buffer,
          safeFilename: validated.safeFilename,
          mimeType: validated.mimeType,
          apiKey: creds.effectiveApiKey,
          baseUrl: "https://api.groq.com/openai/v1",
          model: creds.effectiveModel || DEFAULT_TRANSCRIPTION_MODELS.groq,
        }),
    });
  } else if (creds.effectiveProvider === "openai" && creds.effectiveApiKey) {
    candidates.push({
      label: "OpenAI Whisper",
      run: () =>
        transcribeWithOpenAIWhisper({
          buffer: params.buffer,
          safeFilename: validated.safeFilename,
          mimeType: validated.mimeType,
          apiKey: creds.effectiveApiKey,
          baseUrl: creds.effectiveBaseUrl,
          model: creds.effectiveModel || DEFAULT_TRANSCRIPTION_MODELS.openai,
        }),
    });
  } else if (
    creds.effectiveProvider === "openrouter" &&
    creds.effectiveApiKey
  ) {
    candidates.push({
      label: "OpenRouter Multimodal",
      run: () =>
        transcribeBufferWithOpenRouter({
          buffer: params.buffer,
          format: validated.format,
          apiKey: creds.effectiveApiKey,
          model: creds.effectiveModel || DEFAULT_TRANSCRIPTION_MODELS.openrouter,
          baseUrl: creds.effectiveBaseUrl,
        }),
    });
  }

  // 2. Environment fallbacks (Groq -> OpenAI -> Gemini)
  if (creds.envGroqKey && creds.envGroqKey !== creds.effectiveApiKey) {
    candidates.push({
      label: "Groq Whisper",
      run: () =>
        transcribeWithOpenAIWhisper({
          buffer: params.buffer,
          safeFilename: validated.safeFilename,
          mimeType: validated.mimeType,
          apiKey: creds.envGroqKey,
          baseUrl: "https://api.groq.com/openai/v1",
          model: DEFAULT_TRANSCRIPTION_MODELS.groq,
        }),
    });
  }

  if (
    creds.envOpenAiKey &&
    creds.envOpenAiKey !== creds.effectiveApiKey
  ) {
    candidates.push({
      label: "OpenAI Whisper",
      run: () =>
        transcribeWithOpenAIWhisper({
          buffer: params.buffer,
          safeFilename: validated.safeFilename,
          mimeType: validated.mimeType,
          apiKey: creds.envOpenAiKey,
          model: DEFAULT_TRANSCRIPTION_MODELS.openai,
        }),
    });
  }

  if (
    creds.envGeminiKey &&
    creds.envGeminiKey !== creds.effectiveApiKey
  ) {
    candidates.push({
      label: "Google Gemini Multimodal",
      run: () =>
        transcribeBufferWithGemini({
          buffer: params.buffer,
          mimeType: validated.mimeType,
          apiKey: creds.envGeminiKey,
          model: DEFAULT_TRANSCRIPTION_MODELS.gemini,
        }),
    });
  }

  if (candidates.length === 0) {
    throw new Error(
      "Nenhum provedor de IA compatível com transcrição de áudio (Groq Whisper, Google Gemini, OpenAI Whisper ou OpenRouter Multimodal) está configurado neste Workspace. Configure na aba Configurações > Inteligência Artificial > Áudio & Vídeo."
    );
  }

  let lastError: unknown = null;
  for (const candidate of candidates) {
    try {
      const transcript = await candidate.run();
      return {
        transcript,
        providerUsed: candidate.label,
        format: validated.format,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Não foi possível transcrever o arquivo de áudio.");
}

/**
 * Transcribes a public YouTube URL directly using Google Gemini's native fileData.fileUri support.
 * Used as a serverless-friendly fallback when native YouTube captions are unavailable or rate-limited.
 */
export async function transcribeYouTubeUrlWithGemini(
  canonicalYouTubeUrl: string,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<{ transcript: string; providerUsed: string } | null> {
  const creds = await resolveTranscriptionCredentials(workspaceId);

  const geminiApiKey =
    creds.effectiveProvider === "gemini" && creds.effectiveApiKey
      ? creds.effectiveApiKey
      : creds.envGeminiKey;

  if (!geminiApiKey) {
    return null;
  }

  const baseUrl = (
    (creds.effectiveProvider === "gemini" ? creds.effectiveBaseUrl : undefined) ||
    "https://generativelanguage.googleapis.com/v1beta"
  ).replace(/\/+$/, "");

  const model =
    (creds.effectiveProvider === "gemini" ? creds.effectiveModel : undefined) ||
    DEFAULT_TRANSCRIPTION_MODELS.gemini;

  const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": geminiApiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              fileData: {
                mimeType: "video/*",
                fileUri: canonicalYouTubeUrl,
              },
            },
            {
              text: "Assista e ouça este vídeo do YouTube e gere uma transcrição completa, fiel e bem pontuada de tudo o que é falado (em português, ou no idioma original falado). Inclua os pontos principais ditos no vídeo sem inventar informações.",
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  if (!text) {
    return null;
  }

  return {
    transcript: text,
    providerUsed: "Google Gemini Video (YouTube URL)",
  };
}

/**
 * Verifies the configured or inherited Audio & Video transcription credentials for the workspace
 * by querying the provider's authenticated metadata endpoint with strict timeouts.
 */
export async function testTranscriptionConnection(
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<{
  provider: TranscriptionProviderType;
  model: string;
  inherited: boolean;
  message: string;
}> {
  const creds = await resolveTranscriptionCredentials(workspaceId);

  const provider =
    creds.effectiveProvider ||
    (creds.envGroqKey
      ? "groq"
      : creds.envOpenAiKey
      ? "openai"
      : creds.envGeminiKey
      ? "gemini"
      : null);

  const apiKey =
    creds.effectiveApiKey ||
    creds.envGroqKey ||
    creds.envOpenAiKey ||
    creds.envGeminiKey;

  if (!provider || !apiKey) {
    throw new Error(
      "Nenhuma chave configurada para transcrição de Áudio & Vídeo. Escolha um provedor (Groq Whisper, Google Gemini, OpenAI ou OpenRouter) ou marque para reaproveitar uma chave principal compatível."
    );
  }

  const model =
    creds.effectiveModel || DEFAULT_TRANSCRIPTION_MODELS[provider];

  if (provider === "gemini") {
    const baseUrl = (
      creds.effectiveBaseUrl || "https://generativelanguage.googleapis.com/v1beta"
    ).replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/models`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(
        `A API do Google Gemini recusou a chave configurada (HTTP ${res.status}).`
      );
    }
  } else {
    const endpoint =
      provider === "groq"
        ? "https://api.groq.com/openai/v1/models"
        : provider === "openrouter"
        ? "https://openrouter.ai/api/v1/models"
        : "https://api.openai.com/v1/models";

    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(
        `O provedor ${provider.toUpperCase()} recusou a chave configurada (HTTP ${res.status}).`
      );
    }
  }

  return {
    provider,
    model,
    inherited: creds.isInherited,
    message: `Conexão validada com sucesso via ${provider.toUpperCase()} (${model})${
      creds.isInherited ? " — herdando chave principal" : ""
    }!`,
  };
}

