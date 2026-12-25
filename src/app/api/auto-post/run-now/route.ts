import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  AutoPostService,
  AutoPostError,
  getLocalDateAndMinutes,
} from "@/lib/automation/auto-post-service";

export const maxDuration = 300;

export async function POST() {
  try {
    const workspaceId = await getSessionWorkspaceId();

    const rate = checkRateLimit(`auto-post-run-now:${workspaceId}`, {
      maxRequests: 3,
      windowMs: 5 * 60 * 1000,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Aguarde ${rate.retryAfterSeconds}s antes de disparar outra execução manual de autopostagem.`,
        },
        { status: 429 }
      );
    }

    const config = await prisma.autoPostConfig.findUnique({
      where: { workspaceId },
    });

    if (!config) {
      return NextResponse.json(
        { error: "Salve suas configurações de autopostagem antes de executar um teste." },
        { status: 400 }
      );
    }

    const now = new Date();
    const { runDate } = getLocalDateAndMinutes(now, config.timezone);
    const slotTime = `MANUAL-${now.getTime()}`;

    const result = await AutoPostService.executeAutoPostRun({
      workspaceId,
      configId: config.id,
      runDate,
      slotTime,
      triggerType: "MANUAL",
      deadlineMs: Date.now() + 200_000,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AutoPostError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("POST /api/auto-post/run-now error:", error);
    return NextResponse.json(
      { error: "Erro ao executar autopostagem manual." },
      { status: 500 }
    );
  }
}

