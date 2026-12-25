import { NextResponse } from "next/server";
import { getSessionWorkspaceId } from "@/lib/workspace";
import {
  ScheduledPublishingService,
  ScheduledPublishingError,
} from "@/lib/automation/scheduled-publishing-service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    if (!body?.scheduledAt) {
      return NextResponse.json(
        { error: "Informe a data e hora de agendamento (scheduledAt)." },
        { status: 400 }
      );
    }

    const result = await ScheduledPublishingService.scheduleArticle({
      workspaceId,
      articleId: id,
      scheduledAt: body.scheduledAt,
      timezone: typeof body.timezone === "string" ? body.timezone : "America/Sao_Paulo",
      selectedImage: typeof body.selectedImage === "string" ? body.selectedImage : undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ScheduledPublishingError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("POST /api/articles/[id]/schedule error:", error);
    return NextResponse.json(
      { error: "Erro ao agendar postagem." },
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

    const result = await ScheduledPublishingService.cancelSchedule({
      workspaceId,
      articleId: id,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ScheduledPublishingError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("DELETE /api/articles/[id]/schedule error:", error);
    return NextResponse.json(
      { error: "Erro ao cancelar agendamento." },
      { status: 500 }
    );
  }
}

