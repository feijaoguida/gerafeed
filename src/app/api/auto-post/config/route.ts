import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { AutoPostService, AutoPostError } from "@/lib/automation/auto-post-service";

export async function GET() {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const state = await AutoPostService.getWorkspaceAutoPostState(workspaceId);
    return NextResponse.json(state);
  } catch (error) {
    console.error("GET /api/auto-post/config error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar configurações de autopostagem." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const body = await request.json();

    const result = await AutoPostService.saveConfig(workspaceId, {
      enabled: Boolean(body?.enabled),
      schedules: Array.isArray(body?.schedules) ? body.schedules : [],
      postsPerRun: Number(body?.postsPerRun ?? 1),
      timezone: typeof body?.timezone === "string" ? body.timezone : "America/Sao_Paulo",
      wordpressSiteId: body?.wordpressSiteId || null,
      defaultCategoryId: body?.defaultCategoryId || null,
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
    console.error("PUT /api/auto-post/config error:", error);
    return NextResponse.json(
      { error: "Erro ao salvar configurações de autopostagem." },
      { status: 500 }
    );
  }
}

