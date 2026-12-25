import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { PublicationSyncService } from "@/lib/publisher";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const { id } = await params;

    let forceNewPost = false;
    try {
      const body = await request.json();
      if (body?.forceNewPost === true) {
        forceNewPost = true;
      }
    } catch {
      // Body is optional
    }

    const result = await PublicationSyncService.republishArticle(workspaceId, id, {
      forceNewPost,
    });
    if (!result.success) {
      return NextResponse.json({ error: result.error || "Falha na republicação do artigo" }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      updated: result.updated ?? true,
      message: result.updated
        ? "Matéria atualizada com sucesso no WordPress."
        : "Matéria publicada como novo post no WordPress.",
      postId: result.postId,
      postUrl: result.postUrl,
    });
  } catch (error) {
    console.error("POST /api/articles/[id]/republish error:", error);
    if (error && typeof error === "object" && "status" in error && typeof (error as { status: unknown }).status === "number") {
      const errObj = error as { status: number; message?: string; code?: string };
      return NextResponse.json(
        { error: errObj.message || "Erro na republicação", code: errObj.code },
        { status: errObj.status }
      );
    }
    const message = error instanceof Error ? error.message : "Erro ao republicar artigo";
    const status = message.includes("não está habilitado")
      ? 403
      : message.includes("não encontrado")
      ? 404
      : message.includes("sem a oferta ativa") || message.includes("oferta") || message.includes("Oferta")
      ? 409
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
