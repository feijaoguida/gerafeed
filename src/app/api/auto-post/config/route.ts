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

function buildConfigInput(body: Record<string, unknown>) {
  return {
    id: typeof body?.id === "string" && body.id.trim() ? body.id.trim() : null,
    name: typeof body?.name === "string" ? body.name : undefined,
    enabled: Boolean(body?.enabled),
    schedules: Array.isArray(body?.schedules) ? body.schedules : [],
    postsPerRun: Number(body?.postsPerRun ?? 1),
    timezone: typeof body?.timezone === "string" ? body.timezone : "America/Sao_Paulo",
    wordpressSiteId: typeof body?.wordpressSiteId === "string" && body.wordpressSiteId ? body.wordpressSiteId : null,
    defaultCategoryId: typeof body?.defaultCategoryId === "string" && body.defaultCategoryId ? body.defaultCategoryId : null,
    sourceIds: Array.isArray(body?.sourceIds) ? body.sourceIds : [],
    publishStatus: (body?.publishStatus === "draft" ? "draft" : "publish") as "publish" | "draft",
    ignoreLowRelevance:
      body?.ignoreLowRelevance !== undefined ? Boolean(body.ignoreLowRelevance) : true,
    minAiScore: typeof body?.minAiScore === "number" ? body.minAiScore : 6,
  };
}

export async function POST(request: Request) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const result = await AutoPostService.saveConfig(workspaceId, {
      ...buildConfigInput(body),
      id: null,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AutoPostError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("POST /api/auto-post/config error:", error);
    return NextResponse.json(
      { error: "Erro ao criar configuração de autopostagem." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const result = await AutoPostService.saveConfig(workspaceId, buildConfigInput(body));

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

