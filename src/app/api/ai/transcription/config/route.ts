import { NextResponse } from "next/server";
import { getConfig, setConfig } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { handleApiError } from "@/lib/errors/service";
import { AIProviderConfigStored } from "@/lib/ai/service";
import {
  resolveSafeModelForProvider,
  resolveTranscriptionCredentials,
} from "@/lib/ai/transcription";
import {
  DEFAULT_TRANSCRIPTION_MODELS,
  TranscriptionProviderType,
  TranscriptionSettingsStored,
  VALID_TRANSCRIPTION_PROVIDERS,
} from "@/lib/ai/transcription-types";

export async function GET(request: Request) {
  let workspaceId: string | null = null;
  try {
    workspaceId = await getSessionWorkspaceId();
    if (!workspaceId) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const [stored, mainAiConfig, resolved] = await Promise.all([
      getConfig<TranscriptionSettingsStored>("transcriptionSettings", workspaceId),
      getConfig<AIProviderConfigStored>("aiProvider", workspaceId),
      resolveTranscriptionCredentials(workspaceId),
    ]);

    const activeTextProvider = mainAiConfig?.provider || "openai";
    const lowerUrl = (mainAiConfig?.baseUrl || "").toLowerCase();
    let inheritedProvider: TranscriptionProviderType | null = null;
    if (activeTextProvider === "openai") inheritedProvider = "openai";
    else if (activeTextProvider === "gemini") inheritedProvider = "gemini";
    else if (activeTextProvider === "openai-compatible") {
      if (lowerUrl.includes("groq.com")) inheritedProvider = "groq";
      else if (lowerUrl.includes("openrouter.ai")) inheritedProvider = "openrouter";
    }

    const useSameKeyAsTextAi =
      stored?.useSameKeyAsTextAi !== undefined
        ? stored.useSameKeyAsTextAi
        : inheritedProvider !== null;

    const provider: TranscriptionProviderType =
      stored?.provider || inheritedProvider || "groq";

    const hasCustomApiKey = Boolean(stored?.customApiKey);
    const hasSupadataApiKey = Boolean(stored?.supadataApiKey);
    const hasEnvFallback = Boolean(
      resolved.envGroqKey || resolved.envOpenAiKey || resolved.envGeminiKey
    );

    const isConfigured = Boolean(
      (useSameKeyAsTextAi && inheritedProvider && mainAiConfig?.apiKey) ||
        hasCustomApiKey ||
        hasEnvFallback
    );

    return NextResponse.json({
      useSameKeyAsTextAi,
      provider,
      customModel: stored?.customModel || "",
      hasCustomApiKey,
      hasSupadataApiKey,
      hasSupadataEnv: Boolean(process.env.SUPADATA_API_KEY?.trim()),
      isConfigured,
      isInherited: resolved.isInherited,
      isFromEnv:
        !hasCustomApiKey &&
        !(useSameKeyAsTextAi && inheritedProvider && mainAiConfig?.apiKey) &&
        hasEnvFallback,
      textAiContext: {
        activeTextProvider,
        supportsAudioInheritance: inheritedProvider !== null,
        inheritedProvider,
        inheritedModel: inheritedProvider
          ? DEFAULT_TRANSCRIPTION_MODELS[inheritedProvider]
          : null,
        hasMainApiKey: Boolean(mainAiConfig?.apiKey),
      },
    });
  } catch (error) {
    return handleApiError(error, request, {
      module: "AI",
      screen: "Configurações IA / Áudio & Vídeo",
      workspaceId,
      userFacingMessage: "Erro ao carregar configurações de Áudio & Vídeo.",
    });
  }
}

export async function POST(request: Request) {
  let workspaceId: string | null = null;
  try {
    workspaceId = await getSessionWorkspaceId();
    if (!workspaceId) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const body = await request.json();
    const {
      useSameKeyAsTextAi,
      provider,
      customApiKey,
      customModel,
      supadataApiKey,
      clearSupadataApiKey,
    } = body;

    const finalUseSameKey =
      typeof useSameKeyAsTextAi === "boolean" ? useSameKeyAsTextAi : true;

    const existing = await getConfig<TranscriptionSettingsStored>(
      "transcriptionSettings",
      workspaceId
    );

    let finalProvider: TranscriptionProviderType =
      existing?.provider || "groq";
    if (
      typeof provider === "string" &&
      VALID_TRANSCRIPTION_PROVIDERS.includes(
        provider as TranscriptionProviderType
      )
    ) {
      finalProvider = provider as TranscriptionProviderType;
    }

    let finalEncryptedKey = existing?.customApiKey || "";
    if (
      typeof customApiKey === "string" &&
      customApiKey.trim() &&
      !customApiKey.includes("****")
    ) {
      finalEncryptedKey = encrypt(customApiKey.trim());
    }

    if (!finalUseSameKey && !finalEncryptedKey) {
      return NextResponse.json(
        {
          error:
            "Informe uma chave de API dedicada para transcrição ou marque para reaproveitar a chave principal.",
        },
        { status: 400 }
      );
    }

    let finalSupadataKey = existing?.supadataApiKey || "";
    if (clearSupadataApiKey === true) {
      finalSupadataKey = "";
    } else if (
      typeof supadataApiKey === "string" &&
      supadataApiKey.trim() &&
      !supadataApiKey.includes("****")
    ) {
      finalSupadataKey = encrypt(supadataApiKey.trim());
    }

    const trimmedCustomModel =
      typeof customModel === "string" ? customModel.trim() : "";
    const sanitizedCustomModel =
      trimmedCustomModel &&
      finalProvider !== existing?.provider &&
      resolveSafeModelForProvider(finalProvider, trimmedCustomModel) !==
        trimmedCustomModel
        ? ""
        : trimmedCustomModel;

    const newConfig: TranscriptionSettingsStored = {
      useSameKeyAsTextAi: finalUseSameKey,
      provider: finalProvider,
      customModel: sanitizedCustomModel,
      customApiKey: finalEncryptedKey || undefined,
      supadataApiKey: finalSupadataKey || undefined,
    };

    await setConfig("transcriptionSettings", newConfig, workspaceId);

    return NextResponse.json({
      success: true,
      message: "Configurações de Transcrição de Áudio & Vídeo salvas com sucesso!",
    });
  } catch (error) {
    return handleApiError(error, request, {
      module: "AI",
      screen: "Configurações IA / Áudio & Vídeo",
      workspaceId,
      userFacingMessage: "Erro ao salvar configurações de Áudio & Vídeo.",
    });
  }
}

