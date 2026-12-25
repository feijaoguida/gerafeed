import { prisma } from "@/lib/prisma";
import { BillingService, AUTOMATION_FEATURES } from "@/lib/billing";
import { publishArticleToWordPress } from "@/lib/wordpress";
import { logSystemError } from "@/lib/errors/service";

export const MAX_SCHEDULE_ATTEMPTS = 3;
const STALE_LOCK_MS = 5 * 60 * 1000;
const MIN_FUTURE_OFFSET_MS = 60 * 1000;

export class ScheduledPublishingError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "ScheduledPublishingError";
    this.status = status;
    this.code = code;
  }
}

export class ScheduledPublishingService {
  /**
   * Schedules or reschedules an article for future automatic publication in WordPress.
   */
  static async scheduleArticle(params: {
    workspaceId: string;
    articleId: string;
    scheduledAt: string | Date;
    timezone?: string;
    selectedImage?: string;
  }) {
    const { workspaceId, articleId } = params;

    const hasFeature = await BillingService.hasFeature(
      workspaceId,
      AUTOMATION_FEATURES.SCHEDULED_PUBLISHING
    );
    if (!hasFeature) {
      throw new ScheduledPublishingError(
        "O agendamento de postagens não está habilitado no seu plano atual. Faça upgrade para liberar.",
        403,
        "SCHEDULED_PUBLISHING_NOT_ALLOWED"
      );
    }

    const parsedDate =
      params.scheduledAt instanceof Date
        ? params.scheduledAt
        : new Date(params.scheduledAt);

    if (Number.isNaN(parsedDate.getTime())) {
      throw new ScheduledPublishingError("Data e hora de agendamento inválidas.", 400);
    }

    if (parsedDate.getTime() < Date.now() + MIN_FUTURE_OFFSET_MS) {
      throw new ScheduledPublishingError(
        "A data e hora do agendamento devem estar pelo menos 1 minuto no futuro.",
        400
      );
    }

    const article = await prisma.article.findFirst({
      where: { id: articleId, workspaceId },
      include: {
        category: true,
        suggestedCategory: true,
      },
    });

    if (!article) {
      throw new ScheduledPublishingError("Notícia não encontrada.", 404);
    }

    if (article.status === "PUBLISHED") {
      throw new ScheduledPublishingError(
        "Esta matéria já foi publicada. Use 'Atualizar no WordPress' para sincronizar alterações.",
        409
      );
    }

    if (!article.title || !article.title.trim()) {
      throw new ScheduledPublishingError(
        "O título editorial é obrigatório para agendar a postagem.",
        400
      );
    }

    if (!article.content || !article.content.trim()) {
      throw new ScheduledPublishingError(
        "O conteúdo do artigo é obrigatório para agendar a postagem.",
        400
      );
    }

    if (!article.wordpressSiteId) {
      throw new ScheduledPublishingError(
        "Selecione um Site WordPress de destino antes de agendar.",
        400
      );
    }

    if (!article.category && !article.suggestedCategory) {
      throw new ScheduledPublishingError(
        "Selecione uma Categoria do WordPress antes de agendar.",
        400
      );
    }

    const validTimezone =
      typeof params.timezone === "string" && params.timezone.trim().length > 0 && params.timezone.trim().length <= 64
        ? params.timezone.trim()
        : "America/Sao_Paulo";

    const updateData: {
      status: "SCHEDULED";
      scheduledAt: Date;
      scheduledTimezone: string;
      scheduleAttempts: number;
      scheduleLastError: null;
      publishingLockAt: null;
      publishOrigin: "SCHEDULED";
      selectedImage?: string;
    } = {
      status: "SCHEDULED",
      scheduledAt: parsedDate,
      scheduledTimezone: validTimezone,
      scheduleAttempts: 0,
      scheduleLastError: null,
      publishingLockAt: null,
      publishOrigin: "SCHEDULED",
    };

    if (
      typeof params.selectedImage === "string" &&
      ["ORIGINAL", "MODIFIED", "AI_GENERATED"].includes(params.selectedImage.toUpperCase())
    ) {
      updateData.selectedImage = params.selectedImage.toUpperCase();
    }

    const updated = await prisma.article.update({
      where: { id: article.id },
      data: updateData,
      include: {
        source: { select: { id: true, name: true, rssUrl: true, creditName: true } },
        wordpressSite: { select: { id: true, name: true, url: true } },
        suggestedCategory: { select: { id: true, name: true, slug: true, wordpressId: true } },
        category: { select: { id: true, name: true, slug: true, wordpressId: true } },
      },
    });

    return {
      success: true,
      article: updated,
    };
  }

  /**
   * Cancels a scheduled article and returns it to PENDING status.
   */
  static async cancelSchedule(params: { workspaceId: string; articleId: string }) {
    const { workspaceId, articleId } = params;

    const article = await prisma.article.findFirst({
      where: { id: articleId, workspaceId },
      select: { id: true, status: true },
    });

    if (!article) {
      throw new ScheduledPublishingError("Notícia não encontrada.", 404);
    }

    if (article.status !== "SCHEDULED") {
      throw new ScheduledPublishingError(
        "Apenas matérias com status AGENDADA podem ter o agendamento cancelado.",
        400
      );
    }

    const updated = await prisma.article.update({
      where: { id: article.id },
      data: {
        status: "PENDING",
        scheduledAt: null,
        scheduleAttempts: 0,
        scheduleLastError: null,
        publishingLockAt: null,
        publishOrigin: "MANUAL",
      },
    });

    return {
      success: true,
      article: updated,
    };
  }

  /**
   * Processes due scheduled articles with optimistic DB locking and retry tracking.
   */
  static async processDueScheduledArticles(options?: {
    limit?: number;
    deadlineMs?: number;
  }) {
    const limit = Math.min(25, Math.max(1, options?.limit ?? 10));
    const now = new Date();
    const staleLockCutoff = new Date(now.getTime() - STALE_LOCK_MS);

    const dueCandidates = await prisma.article.findMany({
      where: {
        status: "SCHEDULED",
        scheduledAt: { lte: now },
        scheduleAttempts: { lt: MAX_SCHEDULE_ATTEMPTS },
        OR: [{ publishingLockAt: null }, { publishingLockAt: { lt: staleLockCutoff } }],
      },
      orderBy: { scheduledAt: "asc" },
      take: limit,
      select: {
        id: true,
        workspaceId: true,
        title: true,
        scheduleAttempts: true,
        workspace: { select: { active: true } },
      },
    });

    let processed = 0;
    let published = 0;
    let failed = 0;
    let skipped = 0;
    const errors: Array<{ articleId: string; message: string }> = [];

    for (const candidate of dueCandidates) {
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) {
        break;
      }

      // Atomic optimistic lock claim
      const claim = await prisma.article.updateMany({
        where: {
          id: candidate.id,
          status: "SCHEDULED",
          OR: [{ publishingLockAt: null }, { publishingLockAt: { lt: staleLockCutoff } }],
        },
        data: {
          publishingLockAt: new Date(),
        },
      });

      if (claim.count === 0) {
        skipped++;
        continue;
      }

      processed++;

      try {
        if (!candidate.workspace?.active) {
          throw new Error("Workspace inativo no momento do disparo agendado.");
        }

        const hasFeature = await BillingService.hasFeature(
          candidate.workspaceId,
          AUTOMATION_FEATURES.SCHEDULED_PUBLISHING
        );
        if (!hasFeature) {
          await prisma.article.update({
            where: { id: candidate.id },
            data: {
              scheduleAttempts: MAX_SCHEDULE_ATTEMPTS,
              scheduleLastError: "Recurso de agendamento indisponível no plano atual.",
              publishingLockAt: null,
            },
          });
          failed++;
          errors.push({
            articleId: candidate.id,
            message: "Recurso de agendamento indisponível no plano atual.",
          });
          continue;
        }

        await publishArticleToWordPress(candidate.id, candidate.workspaceId, {
          publishOrigin: "SCHEDULED",
        });

        published++;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Erro desconhecido ao publicar artigo agendado.";
        const nextAttempts = candidate.scheduleAttempts + 1;

        await prisma.article.update({
          where: { id: candidate.id },
          data: {
            scheduleAttempts: nextAttempts,
            scheduleLastError: message.slice(0, 1000),
            publishingLockAt: null,
          },
        });

        failed++;
        errors.push({ articleId: candidate.id, message: message.slice(0, 200) });

        await logSystemError({
          workspaceId: candidate.workspaceId,
          path: "/api/cron/automation",
          method: "GET",
          module: "AUTOMATION",
          screen: "Cron / Agendamento Manual",
          errorMessage: `Falha ao publicar artigo agendado ${candidate.id} (tentativa ${nextAttempts}/${MAX_SCHEDULE_ATTEMPTS}): ${message}`,
          errorStack: err instanceof Error ? err.stack : undefined,
          statusCode: 500,
          query: { articleId: candidate.id, attempts: nextAttempts },
        });
      }
    }

    return {
      found: dueCandidates.length,
      processed,
      published,
      failed,
      skipped,
      errors,
    };
  }
}

