import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { ImageGenerationService } from "@/lib/images";
import { formatAiProviderErrorForUser } from "@/lib/ai";
import { logSystemError } from "@/lib/errors/service";

export async function POST() {
  let workspaceId: string | undefined;
  try {
    workspaceId = await getSessionWorkspaceId();
    if (!workspaceId) {
      return NextResponse.json(
        { success: false, error: "Não autorizado." },
        { status: 401 }
      );
    }

    const testPrompt =
      "Single horizontal 16:9 editorial photograph of a ceramic coffee cup on a rustic wooden newsroom desk beside a closed notebook, warm morning window light, shallow depth of field, pure visual scene with no text or watermarks.";

    const result = await ImageGenerationService.generateImage({
      prompt: testPrompt,
      workspaceId,
      style: "REALISTIC",
    });

    return NextResponse.json({
      success: true,
      provider: result.provider,
      model: result.model,
      imageUrl: result.imageUrl,
      message: `Imagem gerada com sucesso via ${result.provider} (${result.model})!`,
    });
  } catch (error) {
    console.error("POST /api/images/test error:", error);
    const formattedErr = formatAiProviderErrorForUser(error);
    const statusCode = formattedErr?.statusCode || 400;
    try {
      await logSystemError({
        workspaceId: workspaceId ?? null,
        path: "/api/images/test",
        method: "POST",
        module: "AI",
        screen: "Configurações de IA - Imagens",
        error,
        statusCode,
      });
    } catch (logErr) {
      console.error("Falha ao registrar erro em SystemErrorLog:", logErr);
    }
    const message =
      formattedErr?.message ||
      (error instanceof Error
        ? error.message
        : "Erro ao testar geração de imagem com o provedor configurado.");
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: statusCode }
    );
  }
}
