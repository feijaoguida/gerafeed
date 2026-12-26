import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { AutoPostService, AutoPostError } from "@/lib/automation/auto-post-service";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const result = await AutoPostService.saveConfig(workspaceId, {
      id,
      name: typeof body?.name === "string" ? body.name : undefined,
      enabled: Boolean(body?.enabled),
      schedules: Array.isArray(body?.schedules) ? body.schedules : [],
      postsPerRun: Number(body?.postsPerRun ?? 1),
      timezone: typeof body?.timezone === "string" ? body.timezone : "America/Sao_Paulo",
      wordpressSiteId: typeof body?.wordpressSiteId === "string" && body.wordpressSiteId ? body.wordpressSiteId : null,
      defaultCategoryId: typeof body?.defaultCategoryId === "string" && body.defaultCategoryId ? body.defaultCategoryId : null,
      sourceIds: Array.isArray(body?.sourceIds) ? body.sourceIds : [],
      publishStatus: body?.publishStatus === "draft" ? "draft" : "publish",
      ignoreLowRelevance:
        body?.ignoreLowRelevance !== undefined ? Boolean(body.ignoreLowRelevance) : true,
      minAiScore: typeof body?.minAiScore === "number" ? body.minAiScore : 6,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AutoPostError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("PUT /api/auto-post/config/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar configuração de autopostagem." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const { id } = await params;

    const result = await AutoPostService.deleteConfig(workspaceId, id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AutoPostError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("DELETE /api/auto-post/config/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir configuração de autopostagem." },
      { status: 500 }
    );
  }
}

