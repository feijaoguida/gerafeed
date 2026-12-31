import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publishArticleToWordPress } from "@/lib/wordpress";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { logSystemError } from "@/lib/errors/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const { id } = await params;

    const existing = await prisma.article.findFirst({
      where: { id, workspaceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Notícia não encontrada" }, { status: 404 });
    }

    let forceNewPost = false;
    try {
      const body = await request.json();
      if (typeof body?.selectedImage === "string" && ["ORIGINAL", "MODIFIED", "AI_GENERATED"].includes(body.selectedImage.toUpperCase())) {
        await prisma.article.update({
          where: { id: existing.id },
          data: { selectedImage: body.selectedImage.toUpperCase() },
        });
      }
      if (body?.forceNewPost === true) {
        forceNewPost = true;
      }
    } catch {
      // Body is optional
    }

    const result = await publishArticleToWordPress(existing.id, workspaceId, {
      forceNewPost,
      publishOrigin: existing.status === "SCHEDULED" ? "MANUAL" : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/articles/[id]/approve error:", error);
    const resolvedParams = await params.catch(() => ({ id: "unknown" }));
    const errObj =
      error && typeof error === "object"
        ? (error as { status?: unknown; message?: string; code?: string })
        : null;
    const explicitStatus = typeof errObj?.status === "number" ? errObj.status : null;
    const message =
      errObj?.message ||
      (error instanceof Error ? error.message : "Erro ao aprovar e publicar notícia no WordPress");
    const status =
      explicitStatus ??
      (message.includes("não está habilitado")
        ? 403
        : message.includes("não encontrada") || message.includes("não encontrado")
        ? 404
        : message.includes("sem a oferta ativa") || message.includes("oferta") || message.includes("Oferta")
        ? 409
        : 400);

    let wsId: string | null = null;
    try {
      wsId = await getSessionWorkspaceId();
    } catch {
      wsId = null;
    }

    await logSystemError({
      workspaceId: wsId,
      path: "/api/articles/[id]/approve",
      method: "POST",
      module: "WORDPRESS",
      screen: "Aprovar e Publicar no WordPress",
      statusCode: status,
      error,
      errorMessage: message,
      query: { articleId: resolvedParams.id, code: errObj?.code || null },
    });

    if (explicitStatus !== null) {
      return NextResponse.json(
        { error: message || "Erro de validação", code: errObj?.code },
        { status: explicitStatus }
      );
    }
    return NextResponse.json({ error: message }, { status });
  }
}

