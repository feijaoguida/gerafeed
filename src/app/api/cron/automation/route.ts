import crypto from "crypto";
import { NextResponse } from "next/server";
import { ScheduledPublishingService } from "@/lib/automation/scheduled-publishing-service";
import { AutoPostService } from "@/lib/automation/auto-post-service";
import { logSystemError } from "@/lib/errors/service";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return false;
  }

  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return false;
  }

  const providedToken = authHeader.slice("Bearer ".length).trim();
  if (!providedToken) {
    return false;
  }

  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

async function handleCronExecution(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    await logSystemError({
      path: "/api/cron/automation",
      method: request.method,
      module: "AUTOMATION",
      screen: "Cron Automation",
      errorMessage: process.env.CRON_SECRET
        ? "Tentativa não autorizada de chamar /api/cron/automation (token inválido)."
        : "CRON_SECRET não configurado no servidor (modo Fail-Closed).",
      statusCode: 401,
    });
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const startedAt = Date.now();
  // Safe budget for Vercel Hobby Fluid Compute (max 300s)
  const deadlineMs = startedAt + 200_000;

  const { searchParams } = new URL(request.url);
  const jobParam = (searchParams.get("job") || "all").toLowerCase();

  let scheduledResult = null;
  let autoPostResult = null;

  try {
    if (jobParam === "all" || jobParam === "scheduled") {
      scheduledResult = await ScheduledPublishingService.processDueScheduledArticles({
        limit: 15,
        deadlineMs,
      });
    }

    if (
      (jobParam === "all" || jobParam === "autopost") &&
      Date.now() < deadlineMs
    ) {
      autoPostResult = await AutoPostService.processDueAutoPostSlots({
        deadlineMs,
        toleranceMinutes: 30,
      });
    }

    return NextResponse.json({
      ok: true,
      job: jobParam,
      durationMs: Date.now() - startedAt,
      scheduled: scheduledResult,
      autoPost: autoPostResult,
    });
  } catch (error) {
    console.error("[CRON /api/cron/automation] Error:", error);
    await logSystemError({
      path: "/api/cron/automation",
      method: request.method,
      module: "AUTOMATION",
      screen: "Cron Automation",
      errorMessage: error instanceof Error ? error.message : "Erro fatal no cron de automação.",
      errorStack: error instanceof Error ? error.stack : undefined,
      statusCode: 500,
    });
    return NextResponse.json(
      { ok: false, error: "Erro ao processar automações agendadas." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleCronExecution(request);
}

export async function POST(request: Request) {
  return handleCronExecution(request);
}

