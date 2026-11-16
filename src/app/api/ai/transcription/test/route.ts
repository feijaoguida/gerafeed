import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { testTranscriptionConnection } from "@/lib/ai/transcription";

export async function POST() {
  try {
    const workspaceId = await getSessionWorkspaceId();
    if (!workspaceId) {
      return NextResponse.json(
        { success: false, error: "Não autorizado." },
        { status: 401 }
      );
    }

    const result = await testTranscriptionConnection(workspaceId);
    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Falha ao validar conexão de transcrição de Áudio & Vídeo.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}

