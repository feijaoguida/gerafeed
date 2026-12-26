import { prisma } from "@/lib/prisma";
import {
  BillingService,
  AUTOMATION_FEATURES,
  AUTO_POST_HARD_LIMITS,
} from "@/lib/billing";
import { parseFeedUrl, ExtractedRssItem } from "@/lib/rss";
import { scrapeArticleContent } from "@/lib/scraper";
import { processArticleWithAi } from "@/lib/ai";
import { publishArticleToWordPress } from "@/lib/wordpress";
import { logSystemError } from "@/lib/errors/service";

const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class AutoPostError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "AutoPostError";
    this.status = status;
    this.code = code;
  }
}

export interface AutoPostPlanCapabilities {
  enabled: boolean;
  maxSchedulesPerDay: number;
  maxPostsPerRun: number;
  maxTotalPerDay: number;
  planName: string;
  maxDailyArticles: number;
  maxMonthlyArticles: number;
}

export interface SaveAutoPostConfigInput {
  id?: string | null;
  name?: string;
  enabled: boolean;
  schedules: string[];
  postsPerRun: number;
  timezone?: string;
  wordpressSiteId?: string | null;
  defaultCategoryId?: string | null;
  sourceIds?: string[];
  publishStatus?: "publish" | "draft";
  ignoreLowRelevance?: boolean;
  minAiScore?: number;
}

function clampHardLimit(value: number | null | undefined, hardMax: number, fallback = 1): number {
  const num = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.min(hardMax, Math.max(1, num));
}

export function getLocalDateAndMinutes(
  date: Date,
  timezone = "America/Sao_Paulo"
): { runDate: string; currentMinutes: number; hhmm: string } {
  const safeTz = timezone || "America/Sao_Paulo";
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
    const year = get("year");
    const month = get("month");
    const day = get("day");
    const rawHour = get("hour");
    const hour = rawHour === "24" ? "00" : rawHour;
    const minute = get("minute");
    return {
      runDate: `${year}-${month}-${day}`,
      currentMinutes: parseInt(hour, 10) * 60 + parseInt(minute, 10),
      hhmm: `${hour}:${minute}`,
    };
  } catch {
    const iso = date.toISOString();
    const runDate = iso.slice(0, 10);
    const hour = date.getUTCHours();
    const minute = date.getUTCMinutes();
    return {
      runDate,
      currentMinutes: hour * 60 + minute,
      hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    };
  }
}

export function parseSlotMinutes(slotTime: string): number {
  const [h, m] = slotTime.split(":").map((v) => parseInt(v, 10));
  return h * 60 + m;
}

export class AutoPostService {
  /**
   * Resolves plan capabilities and hard caps (max 5 schedules × max 5 posts = 25/day).
   */
  static async getPlanCapabilities(workspaceId: string): Promise<AutoPostPlanCapabilities> {
    const [sub, enabled, schedulesLimitInfo, postsLimitInfo] = await Promise.all([
      BillingService.getWorkspaceSubscription(workspaceId),
      BillingService.hasFeature(workspaceId, AUTOMATION_FEATURES.AUTO_POST_ENABLED),
      BillingService.getFeatureLimit(
        workspaceId,
        AUTOMATION_FEATURES.AUTO_POST_MAX_SCHEDULES_PER_DAY
      ),
      BillingService.getFeatureLimit(
        workspaceId,
        AUTOMATION_FEATURES.AUTO_POST_MAX_POSTS_PER_RUN
      ),
    ]);

    if (!enabled) {
      return {
        enabled: false,
        maxSchedulesPerDay: 0,
        maxPostsPerRun: 0,
        maxTotalPerDay: 0,
        planName: sub.plan.name,
        maxDailyArticles: sub.plan.maxDailyArticles,
        maxMonthlyArticles: sub.plan.maxArticles,
      };
    }

    const maxSchedulesPerDay = clampHardLimit(
      schedulesLimitInfo.limit,
      AUTO_POST_HARD_LIMITS.MAX_SCHEDULES_PER_DAY,
      1
    );
    const maxPostsPerRun = clampHardLimit(
      postsLimitInfo.limit,
      AUTO_POST_HARD_LIMITS.MAX_POSTS_PER_RUN,
      1
    );

    return {
      enabled: true,
      maxSchedulesPerDay,
      maxPostsPerRun,
      maxTotalPerDay: maxSchedulesPerDay * maxPostsPerRun,
      planName: sub.plan.name,
      maxDailyArticles: sub.plan.maxDailyArticles,
      maxMonthlyArticles: sub.plan.maxArticles,
    };
  }

  /**
   * Loads AutoPostConfigs along with workspace options (sites, categories, active sources) and plan capabilities.
   */
  static async getWorkspaceAutoPostState(workspaceId: string) {
    const [capabilities, configs, sites, categories, sources, recentRuns] = await Promise.all([
      this.getPlanCapabilities(workspaceId),
      prisma.autoPostConfig.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.wordPressSite.findMany({
        where: { workspaceId, active: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { id: true, name: true, url: true, isDefault: true },
      }),
      prisma.wordPressCategory.findMany({
        where: { workspaceId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, wordpressSiteId: true },
      }),
      prisma.source.findMany({
        where: { workspaceId, active: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, rssUrl: true },
      }),
      prisma.autoPostRun.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          config: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    return {
      capabilities,
      configs,
      config: configs[0] ?? null,
      sites,
      categories,
      sources,
      recentRuns,
    };
  }

  /**
   * Validates and persists (create or update) an AutoPostConfig with strict server-side plan limit enforcement.
   * When enabled === true, enforces workspace-wide totals across all active configurations.
   */
  static async saveConfig(workspaceId: string, input: SaveAutoPostConfigInput) {
    const capabilities = await this.getPlanCapabilities(workspaceId);

    if (!capabilities.enabled) {
      throw new AutoPostError(
        `A Autopostagem Automática não está habilitada no plano ${capabilities.planName}. Faça upgrade para ativar.`,
        403,
        "AUTO_POST_NOT_ALLOWED"
      );
    }

    const existingId = typeof input.id === "string" && input.id.trim() ? input.id.trim() : null;
    if (existingId) {
      const existing = await prisma.autoPostConfig.findFirst({
        where: { id: existingId, workspaceId },
        select: { id: true },
      });
      if (!existing) {
        throw new AutoPostError("Configuração de autopostagem não encontrada neste workspace.", 404);
      }
    }

    const name =
      typeof input.name === "string" && input.name.trim()
        ? input.name.trim().slice(0, 80)
        : "Autopostagem Padrão";

    const enabled = Boolean(input.enabled);
    const rawSchedules = Array.isArray(input.schedules) ? input.schedules : [];
    const normalizedSchedulesSet = new Set<string>();

    for (const raw of rawSchedules) {
      if (typeof raw !== "string" || !TIME_SLOT_REGEX.test(raw.trim())) {
        throw new AutoPostError(
          `Horário inválido "${String(raw)}". Utilize o formato HH:MM (ex: 08:00, 14:30).`,
          400
        );
      }
      normalizedSchedulesSet.add(raw.trim());
    }

    const schedules = Array.from(normalizedSchedulesSet).sort();

    if (schedules.length > capabilities.maxSchedulesPerDay) {
      throw new AutoPostError(
        `Seu plano (${capabilities.planName}) permite no máximo ${capabilities.maxSchedulesPerDay} horário(s) de autopostagem por dia.`,
        403,
        "AUTO_POST_SCHEDULES_LIMIT_EXCEEDED"
      );
    }

    if (enabled && schedules.length === 0) {
      throw new AutoPostError(
        "Adicione pelo menos 1 horário para ativar a autopostagem.",
        400
      );
    }

    const postsPerRun = Number.isFinite(Number(input.postsPerRun))
      ? Math.floor(Number(input.postsPerRun))
      : 1;

    if (postsPerRun < 1 || postsPerRun > capabilities.maxPostsPerRun) {
      throw new AutoPostError(
        `A quantidade de posts por execução deve estar entre 1 e ${capabilities.maxPostsPerRun} para o plano ${capabilities.planName}.`,
        403,
        "AUTO_POST_POSTS_LIMIT_EXCEEDED"
      );
    }

    // Enforce workspace-wide plan limits across all active configs when enabling
    if (enabled) {
      const otherActiveConfigs = await prisma.autoPostConfig.findMany({
        where: {
          workspaceId,
          enabled: true,
          ...(existingId ? { id: { not: existingId } } : {}),
        },
        select: { schedules: true, postsPerRun: true },
      });

      const usedSchedules = otherActiveConfigs.reduce((acc, c) => acc + c.schedules.length, 0);
      if (usedSchedules + schedules.length > capabilities.maxSchedulesPerDay) {
        throw new AutoPostError(
          `Seu plano (${capabilities.planName}) permite até ${capabilities.maxSchedulesPerDay} horário(s) ativo(s) no total. Você já possui ${usedSchedules} horário(s) em outras automações ativas.`,
          403,
          "AUTO_POST_SCHEDULES_LIMIT_EXCEEDED"
        );
      }

      const usedDailyPosts = otherActiveConfigs.reduce(
        (acc, c) => acc + c.schedules.length * c.postsPerRun,
        0
      );
      if (usedDailyPosts + schedules.length * postsPerRun > capabilities.maxTotalPerDay) {
        throw new AutoPostError(
          `Seu plano (${capabilities.planName}) permite até ${capabilities.maxTotalPerDay} autopostagem(ns)/dia no total. As outras automações ativas já somam ${usedDailyPosts}/dia.`,
          403,
          "AUTO_POST_POSTS_LIMIT_EXCEEDED"
        );
      }
    }

    let wordpressSiteId = input.wordpressSiteId || null;
    if (wordpressSiteId) {
      const site = await prisma.wordPressSite.findFirst({
        where: { id: wordpressSiteId, workspaceId, active: true },
        select: { id: true },
      });
      if (!site) {
        throw new AutoPostError("Site WordPress selecionado não encontrado neste workspace.", 404);
      }
    } else if (enabled) {
      const defaultSite = await prisma.wordPressSite.findFirst({
        where: { workspaceId, active: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { id: true },
      });
      if (!defaultSite) {
        throw new AutoPostError(
          "Configure pelo menos um Site WordPress ativo antes de ligar a autopostagem.",
          400
        );
      }
      wordpressSiteId = defaultSite.id;
    }

    const defaultCategoryId = input.defaultCategoryId || null;
    if (defaultCategoryId) {
      const cat = await prisma.wordPressCategory.findFirst({
        where: { id: defaultCategoryId, workspaceId },
        select: { id: true },
      });
      if (!cat) {
        throw new AutoPostError("Categoria fallback selecionada não pertence ao workspace.", 404);
      }
    } else if (enabled) {
      throw new AutoPostError(
        "Selecione uma Categoria fallback do WordPress para garantir publicação sem falhas.",
        400
      );
    }

    let sourceIds: string[] = [];
    if (Array.isArray(input.sourceIds) && input.sourceIds.length > 0) {
      const uniqueIds = Array.from(new Set(input.sourceIds.filter((s) => typeof s === "string" && s.trim())));
      const validSources = await prisma.source.findMany({
        where: { id: { in: uniqueIds }, workspaceId },
        select: { id: true },
      });
      sourceIds = validSources.map((s) => s.id);
    }

    const publishStatus = input.publishStatus === "draft" ? "draft" : "publish";
    const timezone =
      typeof input.timezone === "string" && input.timezone.trim().length > 0 && input.timezone.trim().length <= 64
        ? input.timezone.trim()
        : "America/Sao_Paulo";
    const ignoreLowRelevance = input.ignoreLowRelevance !== undefined ? Boolean(input.ignoreLowRelevance) : true;
    const minAiScore =
      typeof input.minAiScore === "number" && input.minAiScore >= 0 && input.minAiScore <= 10
        ? input.minAiScore
        : 6;

    const data = {
      name,
      enabled,
      schedules,
      postsPerRun,
      timezone,
      wordpressSiteId,
      defaultCategoryId,
      sourceIds,
      publishStatus,
      ignoreLowRelevance,
      minAiScore,
    };

    const config = existingId
      ? await prisma.autoPostConfig.update({
          where: { id: existingId },
          data,
        })
      : await prisma.autoPostConfig.create({
          data: {
            workspaceId,
            ...data,
          },
        });

    return {
      success: true,
      config,
      capabilities,
    };
  }

  /**
   * Deletes an AutoPostConfig owned by the workspace (cascades runs).
   */
  static async deleteConfig(workspaceId: string, configId: string) {
    const existing = await prisma.autoPostConfig.findFirst({
      where: { id: configId, workspaceId },
      select: { id: true },
    });

    if (!existing) {
      throw new AutoPostError("Configuração de autopostagem não encontrada neste workspace.", 404);
    }

    await prisma.autoPostConfig.delete({
      where: { id: existing.id },
    });

    return { success: true };
  }

  /**
   * Executes a single AutoPost run (CRON slot or MANUAL test) for a workspace.
   */
  static async executeAutoPostRun(params: {
    workspaceId: string;
    configId: string;
    runDate: string;
    slotTime: string;
    triggerType: "CRON" | "MANUAL";
    deadlineMs?: number;
  }) {
    const { workspaceId, configId, runDate, slotTime, triggerType, deadlineMs } = params;

    const [capabilities, config] = await Promise.all([
      this.getPlanCapabilities(workspaceId),
      prisma.autoPostConfig.findFirst({
        where: { id: configId, workspaceId },
      }),
    ]);

    if (!config) {
      throw new AutoPostError("Configuração de autopostagem não encontrada.", 404);
    }

    if (!capabilities.enabled) {
      throw new AutoPostError(
        `A Autopostagem Automática não está habilitada no plano ${capabilities.planName}.`,
        403
      );
    }

    const effectivePostsPerRun = Math.min(
      Math.max(1, config.postsPerRun),
      capabilities.maxPostsPerRun
    );

    // 1. Create idempotent AutoPostRun record
    let runRecord;
    try {
      runRecord = await prisma.autoPostRun.create({
        data: {
          configId: config.id,
          workspaceId,
          runDate,
          slotTime,
          triggerType,
          status: "RUNNING",
        },
      });
    } catch (err: unknown) {
      if (
        err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: string }).code === "P2002"
      ) {
        return {
          success: true,
          skipped: true,
          reason: "ALREADY_EXECUTED",
          publishedCount: 0,
        };
      }
      throw err;
    }

    let collectedCount = 0;
    let generatedCount = 0;
    let publishedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const publishedArticleIds: string[] = [];
    const errors: string[] = [];

    try {
      // 2. Fetch active RSS sources (filtered by config.sourceIds if specified)
      const sources = await prisma.source.findMany({
        where: {
          workspaceId,
          active: true,
          ...(config.sourceIds.length > 0 ? { id: { in: config.sourceIds } } : {}),
        },
        include: {
          wordpressSiteSources: {
            where: { workspaceId },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { wordpressSiteId: true },
          },
        },
      });

      if (sources.length === 0) {
        const finished = await prisma.autoPostRun.update({
          where: { id: runRecord.id },
          data: {
            status: "SKIPPED",
            errorSummary: "Nenhuma fonte RSS ativa configurada para autopostagem.",
            finishedAt: new Date(),
          },
        });
        return { success: true, run: finished, publishedCount: 0 };
      }

      // 3. Parse feeds in parallel and deduplicate per source against DB
      const perSourceQueues: Array<Array<ExtractedRssItem & { defaultWpSiteId: string | null }>> = [];

      const parsedPerSource = await Promise.all(
        sources.map(async (source) => {
          const items = await parseFeedUrl(source.rssUrl, source.id);
          return { source, items };
        })
      );

      const allCandidateUrls = new Set<string>();
      for (const entry of parsedPerSource) {
        for (const item of entry.items) {
          allCandidateUrls.add(item.originalUrl);
        }
      }

      const existingArticles =
        allCandidateUrls.size > 0
          ? await prisma.article.findMany({
              where: {
                workspaceId,
                originalUrl: { in: Array.from(allCandidateUrls) },
              },
              select: { originalUrl: true },
            })
          : [];
      const existingUrls = new Set(existingArticles.map((a) => a.originalUrl).filter(Boolean));
      const seenInBatch = new Set<string>();

      for (const { source, items } of parsedPerSource) {
        const defaultWpSiteId =
          config.wordpressSiteId || source.wordpressSiteSources?.[0]?.wordpressSiteId || null;
        const freshItems: Array<ExtractedRssItem & { defaultWpSiteId: string | null }> = [];
        for (const item of items) {
          if (!existingUrls.has(item.originalUrl) && !seenInBatch.has(item.originalUrl)) {
            seenInBatch.add(item.originalUrl);
            freshItems.push({ ...item, defaultWpSiteId });
          }
        }
        if (freshItems.length > 0) {
          perSourceQueues.push(freshItems);
        }
      }

      // Interleave candidates round-robin across feeds
      const candidates: Array<ExtractedRssItem & { defaultWpSiteId: string | null }> = [];
      let round = 0;
      let added = true;
      while (added && candidates.length < effectivePostsPerRun * 3) {
        added = false;
        for (const queue of perSourceQueues) {
          if (queue[round]) {
            candidates.push(queue[round]);
            added = true;
          }
        }
        round++;
      }

      collectedCount = candidates.length;

      if (candidates.length === 0) {
        const finished = await prisma.autoPostRun.update({
          where: { id: runRecord.id },
          data: {
            status: "SKIPPED",
            collectedCount: 0,
            errorSummary: "Nenhuma notícia nova encontrada nos feeds RSS selecionados.",
            finishedAt: new Date(),
          },
        });
        await prisma.autoPostConfig.update({
          where: { id: config.id },
          data: { lastRunAt: new Date() },
        });
        return { success: true, run: finished, publishedCount: 0 };
      }

      // 4. Process candidates up to effectivePostsPerRun (with cap of effectivePostsPerRun * 2 attempts)
      const maxAttempts = effectivePostsPerRun * 2;
      let attempts = 0;

      for (const item of candidates) {
        if (publishedCount >= effectivePostsPerRun || attempts >= maxAttempts) {
          break;
        }
        if (deadlineMs && Date.now() >= deadlineMs) {
          errors.push("Orçamento de tempo da execução atingido; itens restantes aguardam próximo ciclo.");
          break;
        }

        // Check daily & monthly quotas before generating each article
        const [dailyCheck, monthlyCheck] = await Promise.all([
          BillingService.checkLimit(workspaceId, "ARTICLES_DAILY"),
          BillingService.checkLimit(workspaceId, "ARTICLES"),
        ]);

        if (!dailyCheck.allowed) {
          errors.push(dailyCheck.message || "Limite diário de artigos do plano atingido.");
          break;
        }
        if (!monthlyCheck.allowed) {
          errors.push(monthlyCheck.message || "Limite mensal de artigos do plano atingido.");
          break;
        }

        attempts++;

        try {
          let scrapedContent: string | null = null;
          try {
            scrapedContent = await scrapeArticleContent(item.originalUrl);
          } catch {
            // Best-effort scraping
          }

          let article;
          try {
            article = await prisma.article.create({
              data: {
                workspaceId,
                sourceId: item.sourceId,
                wordpressSiteId: item.defaultWpSiteId,
                originalUrl: item.originalUrl,
                originalTitle: item.originalTitle,
                originalDescription: item.originalDescription,
                originalContent: scrapedContent,
                originalImageUrl: item.originalImageUrl,
                originalPublishedAt: item.originalPublishedAt,
                status: "PENDING",
                publishOrigin: "AUTO_POST",
              },
            });
          } catch (createErr: unknown) {
            if (
              createErr &&
              typeof createErr === "object" &&
              "code" in createErr &&
              (createErr as { code?: string }).code === "P2002"
            ) {
              skippedCount++;
              continue;
            }
            throw createErr;
          }

          const aiResult = await processArticleWithAi(article.id, workspaceId, {
            force: !config.ignoreLowRelevance,
          });

          if (!aiResult.success && aiResult.notRelevant) {
            await prisma.article.update({
              where: { id: article.id },
              data: { status: "REJECTED" },
            });
            skippedCount++;
            continue;
          }

          generatedCount++;

          // Ensure fallback category if AI didn't suggest one
          const refreshed = await prisma.article.findUnique({
            where: { id: article.id },
            select: { categoryId: true, suggestedCategoryId: true, wordpressSiteId: true },
          });

          if (!refreshed?.categoryId && !refreshed?.suggestedCategoryId && config.defaultCategoryId) {
            await prisma.article.update({
              where: { id: article.id },
              data: { categoryId: config.defaultCategoryId },
            });
          }

          if (!refreshed?.wordpressSiteId && config.wordpressSiteId) {
            await prisma.article.update({
              where: { id: article.id },
              data: { wordpressSiteId: config.wordpressSiteId },
            });
          }

          await publishArticleToWordPress(article.id, workspaceId, {
            publishStatus: config.publishStatus === "draft" ? "draft" : "publish",
            publishOrigin: "AUTO_POST",
          });

          publishedCount++;
          publishedArticleIds.push(article.id);
        } catch (itemErr) {
          failedCount++;
          const errMsg =
            itemErr instanceof Error ? itemErr.message : "Erro desconhecido ao autopostar item.";
          errors.push(`${item.originalTitle.slice(0, 60)}: ${errMsg.slice(0, 160)}`);

          await logSystemError({
            workspaceId,
            path: triggerType === "CRON" ? "/api/cron/automation" : "/api/auto-post/run-now",
            method: "POST",
            module: "AUTOMATION",
            screen: "Autopostagem RSS",
            errorMessage: `Falha na autopostagem do item "${item.originalTitle}": ${errMsg}`,
            errorStack: itemErr instanceof Error ? itemErr.stack : undefined,
            statusCode: 500,
            query: { configId: config.id, originalUrl: item.originalUrl },
          });
        }
      }

      const finalStatus =
        publishedCount > 0 && failedCount === 0
          ? "COMPLETED"
          : publishedCount > 0 && failedCount > 0
          ? "PARTIAL"
          : failedCount > 0
          ? "FAILED"
          : "SKIPPED";

      const finished = await prisma.autoPostRun.update({
        where: { id: runRecord.id },
        data: {
          status: finalStatus,
          collectedCount,
          generatedCount,
          publishedCount,
          skippedCount,
          failedCount,
          publishedArticleIds,
          errorSummary: errors.length > 0 ? errors.join(" | ").slice(0, 2000) : null,
          finishedAt: new Date(),
        },
      });

      await prisma.autoPostConfig.update({
        where: { id: config.id },
        data: { lastRunAt: new Date() },
      });

      return {
        success: finalStatus !== "FAILED",
        run: finished,
        publishedCount,
      };
    } catch (fatalErr) {
      const msg = fatalErr instanceof Error ? fatalErr.message : "Erro fatal na autopostagem.";
      await prisma.autoPostRun.update({
        where: { id: runRecord.id },
        data: {
          status: "FAILED",
          collectedCount,
          generatedCount,
          publishedCount,
          skippedCount,
          failedCount: failedCount + 1,
          publishedArticleIds,
          errorSummary: msg.slice(0, 2000),
          finishedAt: new Date(),
        },
      });

      await logSystemError({
        workspaceId,
        path: triggerType === "CRON" ? "/api/cron/automation" : "/api/auto-post/run-now",
        method: "POST",
        module: "AUTOMATION",
        screen: "Autopostagem RSS",
        errorMessage: `Erro fatal no lote de autopostagem: ${msg}`,
        errorStack: fatalErr instanceof Error ? fatalErr.stack : undefined,
        statusCode: 500,
        query: { configId: config.id },
      });

      return {
        success: false,
        publishedCount,
        error: msg,
      };
    }
  }

  /**
   * Scans all active AutoPostConfigs and executes due slots within the tolerance window.
   */
  static async processDueAutoPostSlots(options?: {
    deadlineMs?: number;
    toleranceMinutes?: number;
  }) {
    const toleranceMinutes = options?.toleranceMinutes ?? 30;
    const now = new Date();

    const activeConfigs = await prisma.autoPostConfig.findMany({
      where: {
        enabled: true,
        workspace: { active: true },
      },
      orderBy: { lastRunAt: "asc" },
    });

    let slotsChecked = 0;
    let slotsExecuted = 0;
    let totalPublished = 0;
    let errorsCount = 0;

    for (const config of activeConfigs) {
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) {
        break;
      }

      if (!config.schedules || config.schedules.length === 0) {
        continue;
      }

      const { runDate, currentMinutes } = getLocalDateAndMinutes(now, config.timezone);

      for (const slotTime of config.schedules) {
        if (!TIME_SLOT_REGEX.test(slotTime)) continue;
        slotsChecked++;

        const slotMinutes = parseSlotMinutes(slotTime);
        const diff = currentMinutes - slotMinutes;
        if (diff < 0 || diff > toleranceMinutes) {
          continue;
        }

        // Fast check before attempting run
        const alreadyExists = await prisma.autoPostRun.findUnique({
          where: {
            configId_runDate_slotTime: {
              configId: config.id,
              runDate,
              slotTime,
            },
          },
          select: { id: true },
        });

        if (alreadyExists) {
          continue;
        }

        if (options?.deadlineMs && Date.now() >= options.deadlineMs) {
          break;
        }

        try {
          const res = await this.executeAutoPostRun({
            workspaceId: config.workspaceId,
            configId: config.id,
            runDate,
            slotTime,
            triggerType: "CRON",
            deadlineMs: options?.deadlineMs,
          });

          if (!res.skipped) {
            slotsExecuted++;
            totalPublished += res.publishedCount || 0;
          }
        } catch (err) {
          errorsCount++;
          await logSystemError({
            workspaceId: config.workspaceId,
            path: "/api/cron/automation",
            method: "GET",
            module: "AUTOMATION",
            screen: "Cron / Autopostagem",
            errorMessage:
              err instanceof Error ? err.message : "Erro ao disparar slot de autopostagem.",
            errorStack: err instanceof Error ? err.stack : undefined,
            statusCode: 500,
            query: { configId: config.id, runDate, slotTime },
          });
        }
      }
    }

    return {
      configsActive: activeConfigs.length,
      slotsChecked,
      slotsExecuted,
      totalPublished,
      errorsCount,
    };
  }
}

