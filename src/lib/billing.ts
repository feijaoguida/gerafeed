import { prisma } from "@/lib/prisma";
import { DEFAULT_WORKSPACE_ID } from "@/lib/workspace";
import { PlanHistoryService } from "@/lib/plan-history";
import { logSystemError } from "@/lib/errors/service";
import { getDiscountBillingCycles } from "@/lib/coupon-pricing";
import {
  LimitResource,
  LimitCheckResult,
  SEED_PLANS,
} from "./billing-constants";

export * from "./billing-constants";


export const SEED_FEATURES = [
  {
    key: "affiliate_module",
    name: "Módulo de Afiliados",
    description: "Habilita acesso à plataforma e ferramentas de curadoria e conteúdo de afiliados",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "affiliate_analytics",
    name: "Analytics de Afiliados",
    description: "Métricas e rastreamento de cliques e conversões de links afiliados",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "affiliate_max_products",
    name: "Limite de Produtos Afiliados",
    description: "Quantidade máxima de produtos cadastrados no catálogo de afiliados",
    valueType: "QUANTITY" as const,
    active: true,
  },
  {
    key: "affiliate_max_programs",
    name: "Limite de Programas de Afiliados",
    description: "Quantidade máxima de programas/marketplaces de afiliados ativos",
    valueType: "QUANTITY" as const,
    active: true,
  },
  {
    key: "ai_unlimited_niches",
    name: "Nichos de Portal Ilimitados",
    description: "Permite selecionar qualquer área de atuação do portal. Quando desabilitado, somente Política, Negócios e Meio Ambiente estão disponíveis.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "ai_unlimited_styles",
    name: "Estilos de Escrita Ilimitados",
    description: "Permite selecionar qualquer estilo de escrita. Quando desabilitado, somente Sério, Informativo, Alegre e Atraente estão disponíveis.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "ai_advanced_providers",
    name: "Provedores de IA Avançados",
    description: "Permite selecionar Gemini e Anthropic como provedores. Quando desabilitado, somente OpenAI e OpenAI-Compatible estão disponíveis.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "manual_article_creation",
    name: "Criar Matéria / Pauta Manual",
    description: "Habilita a tela Criar Matéria / Pauta a partir de textos, anotações, entrevistas e upload de fotos.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "media_link_transcription",
    name: "Transcrição YouTube / Instagram",
    description: "Habilita a aba YouTube / Instagram na criação de matérias para ler legendas e transcrever vídeos/Reels.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "audio_mp3_transcription",
    name: "Transcrição Áudio MP3 / Voz",
    description: "Habilita a aba Áudio MP3 / Voz (upload de áudio e gravação direta por microfone) na criação de matérias.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "scheduled_publishing",
    name: "Agendamento de Postagens",
    description: "Permite agendar data e hora futuras para publicação automática de matérias revisadas no WordPress.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "auto_post_enabled",
    name: "Autopostagem Automática RSS",
    description: "Habilita leitura automática de feeds RSS, geração com IA e publicação programada em horários diários.",
    valueType: "BOOLEAN" as const,
    active: true,
  },
  {
    key: "auto_post_max_schedules_per_day",
    name: "Horários de Autopostagem / Dia",
    description: "Quantidade máxima de horários diários de autopostagem permitidos no plano (1 a 5).",
    valueType: "QUANTITY" as const,
    active: true,
  },
  {
    key: "auto_post_max_posts_per_run",
    name: "Posts por Autopostagem",
    description: "Quantidade máxima de posts gerados e publicados em cada horário de autopostagem (1 a 5).",
    valueType: "QUANTITY" as const,
    active: true,
  },
];

export class BillingService {
  /**
   * Ensures default features exist in the database.
   */
  static async ensureDefaultFeatures() {
    for (const feat of SEED_FEATURES) {
      const existing = await prisma.feature.findUnique({
        where: { key: feat.key },
      });
      if (!existing) {
        await prisma.feature.create({
          data: feat,
        });
      }
    }
  }

  /**
   * Ensures default plans and features exist in the database.
   * If a plan already exists, its database configuration is preserved (does not overwrite custom edits).
   * Missing features for existing plans are linked without overriding existing associations.
   */
  static async ensureDefaultPlans() {
    await this.ensureDefaultFeatures();

    const allFeatures = await prisma.feature.findMany();
    const featureMap = new Map(allFeatures.map((f) => [f.key, f]));

    for (const seedPlan of SEED_PLANS) {
      const { features: planFeaturesSeed, ...planData } = seedPlan;

      const existingPlan = await prisma.plan.findUnique({
        where: { slug: seedPlan.slug },
      });

      if (!existingPlan) {
        // Plan doesn't exist: create it with seed defaults
        const newPlan = await prisma.plan.create({
          data: {
            slug: planData.slug,
            name: planData.name,
            description: planData.description,
            price: planData.price,
            monthlyPrice: planData.monthlyPrice,
            annualDiscountPercent: planData.annualDiscountPercent,
            periodicity: planData.periodicity ?? "MONTHLY",
            active: planData.active ?? true,
            highlight: planData.highlight ?? false,
            maxArticles: planData.maxArticles,
            maxDailyArticles: planData.maxDailyArticles,
            maxSources: planData.maxSources,
            maxWordPressSites: planData.maxWordPressSites,
          },
        });

        // Link initial features
        for (const [key, dbFeature] of featureMap.entries()) {
          const seedFeatureConfig = planFeaturesSeed?.find((f) => f.featureKey === key);
          const isEnabled = seedFeatureConfig?.enabled !== undefined ? seedFeatureConfig.enabled : false;
          const limit = seedFeatureConfig?.limit ?? null;

          await prisma.planFeature.create({
            data: {
              planId: newPlan.id,
              featureId: dbFeature.id,
              enabled: isEnabled,
              limit: limit,
            },
          });
        }
      } else {
        // Plan already exists: do NOT overwrite plan properties (price, name, limits, etc.).
        // Only ensure any newly introduced features have an initial link if not present.
        for (const [key, dbFeature] of featureMap.entries()) {
          const existingPf = await prisma.planFeature.findUnique({
            where: {
              planId_featureId: {
                planId: existingPlan.id,
                featureId: dbFeature.id,
              },
            },
          });

          if (!existingPf) {
            const seedFeatureConfig = planFeaturesSeed?.find((f) => f.featureKey === key);
            const isEnabled = seedFeatureConfig?.enabled !== undefined ? seedFeatureConfig.enabled : false;
            const limit = seedFeatureConfig?.limit ?? null;

            await prisma.planFeature.create({
              data: {
                planId: existingPlan.id,
                featureId: dbFeature.id,
                enabled: isEnabled,
                limit: limit,
              },
            });
          }
        }
      }
    }
  }

  /**
   * Retrieves the active subscription and plan for a workspace.
   * If none exists, creates and assigns the default Free plan.
   * Evaluates lifecycle status, grace period and period end access.
   */
  static async getWorkspaceSubscription(workspaceId: string = DEFAULT_WORKSPACE_ID) {
    let sub = await prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true, coupon: true },
    });

    if (!sub) {
      // Ensure Free plan exists
      let freePlan = await prisma.plan.findUnique({
        where: { slug: "free" },
      });

      if (!freePlan) {
        await this.ensureDefaultPlans();
        freePlan = await prisma.plan.findUnique({
          where: { slug: "free" },
        });
      }

      if (!freePlan) {
        throw new Error("Não foi possível inicializar o plano gratuito padrão.");
      }

      sub = await prisma.subscription.create({
        data: {
          workspaceId,
          planId: freePlan.id,
          status: "ACTIVE",
        },
        include: { plan: true, coupon: true },
      });
    }

    const now = new Date();

    // 1. If subscription is CANCELED, EXPIRED or SUSPENDED
    if (sub.status === "CANCELED" || sub.status === "EXPIRED" || sub.status === "SUSPENDED") {
      // If access period ended, fallback to Free plan entitlements
      if (!sub.validUntil || sub.validUntil <= now) {
        const freePlan = await prisma.plan.findUnique({ where: { slug: "free" } });
        if (freePlan && sub.planId !== freePlan.id) {
          return {
            ...sub,
            plan: freePlan,
          };
        }
      }
    }

    // 2. If subscription is PAST_DUE and grace period has ended
    if (sub.status === "PAST_DUE") {
      if (sub.gracePeriodEndsAt && sub.gracePeriodEndsAt < now) {
        const freePlan = await prisma.plan.findUnique({ where: { slug: "free" } });
        if (freePlan && sub.planId !== freePlan.id) {
          return {
            ...sub,
            status: "SUSPENDED" as const,
            plan: freePlan,
          };
        }
      }
    }

    return sub;
  }

  /**
   * Cancels subscription at period end (without fidelity penalties).
   */
  static async cancelSubscription(workspaceId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });

    if (!sub) {
      throw new Error("Assinatura não encontrada para este workspace.");
    }

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: true,
        canceledAt: new Date(),
        status: "CANCELED",
      },
      include: { plan: true },
    });

    await PlanHistoryService.recordEvent({
      workspaceId,
      newPlanId: sub.planId,
      newPlanName: sub.plan.name,
      eventType: "SUBSCRIPTION_CANCELED",
      billingCycle: sub.billingCycle,
      originalAmount: sub.originalPlanAmount || sub.amount || 0,
      chargedAmount: sub.amount || 0,
      couponId: sub.couponId,
      asaasSubscriptionId: sub.asaasSubscriptionId,
      notes: "Cancelamento de assinatura solicitado pelo usuário",
    });

    return updated;
  }

  /**
   * Reactivates a canceled subscription if period has not expired.
   */
  static async reactivateSubscription(workspaceId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });

    if (!sub) {
      throw new Error("Assinatura não encontrada para este workspace.");
    }

    const now = new Date();
    if (sub.validUntil && sub.validUntil <= now) {
      throw new Error("O período da assinatura expirou. Inicie uma nova contratação.");
    }

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: false,
        canceledAt: null,
        status: "ACTIVE",
      },
      include: { plan: true },
    });

    await PlanHistoryService.recordEvent({
      workspaceId,
      newPlanId: sub.planId,
      newPlanName: sub.plan.name,
      eventType: "SUBSCRIPTION_REACTIVATED",
      billingCycle: sub.billingCycle,
      originalAmount: sub.originalPlanAmount || sub.amount || 0,
      chargedAmount: sub.amount || 0,
      couponId: sub.couponId,
      asaasSubscriptionId: sub.asaasSubscriptionId,
      notes: "Assinatura reativada pelo usuário",
    });

    return updated;
  }

  /**
   * Schedules a plan change for the next billing cycle.
   */
  static async schedulePlanChange(workspaceId: string, targetPlanId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });

    if (!sub) {
      throw new Error("Assinatura não encontrada para este workspace.");
    }

    const targetPlan = await prisma.plan.findUnique({
      where: { id: targetPlanId },
    });

    if (!targetPlan) {
      throw new Error("Plano de destino não encontrado.");
    }

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        pendingPlanId: targetPlan.id,
      },
      include: { plan: true },
    });

    return updated;
  }

  /**
   * Synchronizes a workspace subscription with Asaas gateway.
   * Checks subscription status and payment status directly in Asaas API.
   * If payment is CONFIRMED or RECEIVED, activates the subscription and updates planId immediately.
   */
  static async syncWorkspaceWithGateway(workspaceId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });

    if (!sub || !sub.asaasSubscriptionId) {
      return { synced: false, reason: "No Asaas subscription linked." };
    }

    try {
      const { getPaymentGateway } = await import("@/lib/payments");
      const gateway = getPaymentGateway("asaas") as unknown as {
        getSubscription: (id: string) => Promise<Record<string, unknown> | null>;
        getSubscriptionPayments: (id: string) => Promise<Array<Record<string, unknown>>>;
      };

      const [asaasSub, payments] = await Promise.all([
        gateway.getSubscription(sub.asaasSubscriptionId),
        gateway.getSubscriptionPayments(sub.asaasSubscriptionId),
      ]);

      let isPaid = false;
      for (const p of payments) {
        if (p.status === "CONFIRMED" || p.status === "RECEIVED") {
          isPaid = true;
          break;
        }
      }

      if (isPaid || asaasSub?.status === "ACTIVE") {
        const isYearly = sub.billingCycle === "YEARLY" || sub.plan?.periodicity === "YEARLY";
        const daysToAdd = isYearly ? 365 : 30;

        const now = new Date();
        const baseDate = sub.validUntil && sub.validUntil > now ? sub.validUntil : now;
        const newValidUntil = new Date(baseDate);
        newValidUntil.setDate(newValidUntil.getDate() + daysToAdd);

        let targetPlanId = sub.pendingPlanId;
        if (!targetPlanId && sub.plan.slug === "free" && asaasSub) {
          const descStr = typeof asaasSub.description === "string" ? asaasSub.description.replace("Assinatura News Curator - ", "").trim() : "";
          const valNum = typeof asaasSub.value === "number" ? asaasSub.value : Number(asaasSub.value);
          const matchedPlan = await prisma.plan.findFirst({
            where: {
              OR: [
                ...(descStr ? [{ name: { contains: descStr, mode: "insensitive" as const } }] : []),
                ...(valNum ? [{ price: valNum }, { monthlyPrice: valNum }] : []),
              ],
            },
          });
          if (matchedPlan) targetPlanId = matchedPlan.id;
        }
        if (!targetPlanId) targetPlanId = sub.planId;

        const updated = await prisma.subscription.update({
          where: { id: sub.id },
          data: {
            status: "ACTIVE",
            planId: targetPlanId,
            pendingPlanId: null,
            validUntil: newValidUntil,
            currentPeriodEnd: newValidUntil,
            nextDueDate: asaasSub?.nextDueDate ? new Date(String(asaasSub.nextDueDate)) : undefined,
          },
          include: { plan: true },
        });

        // Also upsert invoice ledger
        for (const p of payments) {
          if (!p.id) continue;
          const providerPaymentId = String(p.id);
          const paymentValue = typeof p.value === "number" ? p.value : Number(p.value) || 0;
          const billingMethod =
            p.billingType === "PIX" ? "PIX" : p.billingType === "BOLETO" ? "BOLETO" : "CREDIT_CARD";

          let invoiceStatus: "PENDING" | "CONFIRMED" | "RECEIVED" | "OVERDUE" | "REFUNDED" | "PARTIALLY_REFUNDED" | "CANCELED" | "FAILED" = "PENDING";
          if (p.status === "CONFIRMED") invoiceStatus = "CONFIRMED";
          else if (p.status === "RECEIVED") invoiceStatus = "RECEIVED";
          else if (p.status === "OVERDUE") invoiceStatus = "OVERDUE";
          else if (p.status === "REFUNDED") invoiceStatus = "REFUNDED";
          else if (p.status === "DELETED") invoiceStatus = "CANCELED";

          await prisma.invoice.upsert({
            where: {
              provider_providerPaymentId: { provider: "asaas", providerPaymentId },
            },
            update: {
              status: invoiceStatus,
              amount: paymentValue,
              billingMethod,
              subscriptionId: sub.id,
              dueDate: p.dueDate ? new Date(String(p.dueDate)) : undefined,
              confirmedAt: p.confirmedDate ? new Date(String(p.confirmedDate)) : undefined,
              receivedAt: p.paymentDate ? new Date(String(p.paymentDate)) : undefined,
              invoiceUrl: typeof p.invoiceUrl === "string" ? p.invoiceUrl : undefined,
              bankSlipUrl: typeof p.bankSlipUrl === "string" ? p.bankSlipUrl : undefined,
            },
            create: {
              workspaceId,
              subscriptionId: sub.id,
              provider: "asaas",
              providerPaymentId,
              amount: paymentValue,
              billingMethod,
              status: invoiceStatus,
              dueDate: p.dueDate ? new Date(String(p.dueDate)) : null,
              confirmedAt: p.confirmedDate ? new Date(String(p.confirmedDate)) : null,
              receivedAt: p.paymentDate ? new Date(String(p.paymentDate)) : null,
              invoiceUrl: typeof p.invoiceUrl === "string" ? p.invoiceUrl : null,
              bankSlipUrl: typeof p.bankSlipUrl === "string" ? p.bankSlipUrl : null,
            },
          });
        }

        // Avalia ciclo de vida promocional de cupom temporário
        await this.evaluateSubscriptionDiscountLifecycle(sub.id, {
          eventType: "GATEWAY_SYNC",
        });

        return { synced: true, activated: true, plan: updated.plan };
      }

      return { synced: true, activated: false, asaasStatus: asaasSub?.status };
    } catch (err) {
      console.warn("[BillingService] Error syncing with gateway:", err);
      return { synced: false, error: (err as Error).message };
    }
  }

  /**
   * Checks whether the workspace has reached its limit for articles (per month) or active sources.
   */
  static async checkLimit(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    resource: LimitResource
  ): Promise<LimitCheckResult> {
    const sub = await this.getWorkspaceSubscription(workspaceId);
    const plan = sub.plan;

    if (resource === "ARTICLES") {
      // Count articles processed by AI in current month (processedAt != null)
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      const current = await prisma.article.count({
        where: {
          workspaceId,
          processedAt: {
            not: null,
            gte: startOfMonth,
          },
        },
      });

      const allowed = current < plan.maxArticles;
      const renewsOn = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return {
        allowed,
        current,
        limit: plan.maxArticles,
        resource: "ARTICLES",
        planName: plan.name,
        message: allowed
          ? undefined
          : `Limite mensal de artigos atingido para o plano ${plan.name} (${current}/${plan.maxArticles} este mês). Renova em ${renewsOn.toLocaleDateString("pt-BR")}. Faça upgrade para continuar.`,
      };
    }

    if (resource === "ARTICLES_DAILY") {
      // Count articles processed today (processedAt != null, within current day)
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const current = await prisma.article.count({
        where: {
          workspaceId,
          processedAt: {
            not: null,
            gte: startOfDay,
            lte: endOfDay,
          },
        },
      });

      const allowed = current < plan.maxDailyArticles;
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      return {
        allowed,
        current,
        limit: plan.maxDailyArticles,
        resource: "ARTICLES_DAILY",
        planName: plan.name,
        message: allowed
          ? undefined
          : `Limite diário de artigos atingido para o plano ${plan.name} (${current}/${plan.maxDailyArticles} hoje). Renova amanhã em ${tomorrow.toLocaleDateString("pt-BR")}. Faça upgrade para aumentar o limite.`,
      };
    }

    if (resource === "SOURCES") {
      // Count active sources
      const current = await prisma.source.count({
        where: {
          workspaceId,
          active: true,
        },
      });

      const allowed = current < plan.maxSources;
      return {
        allowed,
        current,
        limit: plan.maxSources,
        resource: "SOURCES",
        planName: plan.name,
        message: allowed
          ? undefined
          : `Limite de fontes RSS ativas atingido para o plano ${plan.name} (${current}/${plan.maxSources}). Faça upgrade para adicionar mais fontes.`,
      };
    }

    if (resource === "WORDPRESS_SITES") {
      // Count all WordPress sites for the workspace
      const current = await prisma.wordPressSite.count({
        where: { workspaceId },
      });

      const allowed = current < plan.maxWordPressSites;
      return {
        allowed,
        current,
        limit: plan.maxWordPressSites,
        resource: "WORDPRESS_SITES",
        planName: plan.name,
        message: allowed
          ? undefined
          : `Limite de sites WordPress atingido para o plano ${plan.name} (${current}/${plan.maxWordPressSites}). Faça upgrade para adicionar mais sites.`,
      };
    }

    throw new Error(`Recurso desconhecido para verificação de limite: ${resource}`);
  }

  /**
   * Asserts that a limit has not been reached. Throws an Error if reached.
   */
  static async assertLimit(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    resource: LimitResource
  ): Promise<LimitCheckResult> {
    const result = await this.checkLimit(workspaceId, resource);
    if (!result.allowed) {
      throw new Error(result.message || `Limite atingido para ${resource}.`);
    }
    return result;
  }

  /**
   * Retrieves the PlanFeature record for a given workspace and feature key.
   * Returns null if subscription, plan, feature or PlanFeature does not exist.
   */
  static async getPlanFeature(workspaceId: string = DEFAULT_WORKSPACE_ID, featureKey: string) {
    const sub = await this.getWorkspaceSubscription(workspaceId);
    const cleanKey = featureKey.trim().toLowerCase();

    return prisma.planFeature.findFirst({
      where: {
        planId: sub.planId,
        feature: {
          key: cleanKey,
          active: true,
        },
      },
      include: {
        feature: true,
      },
    });
  }

  /**
   * Checks whether a feature is enabled for the workspace.
   * Returns false if the plan does not have the feature or if enabled is false.
   */
  static async hasFeature(workspaceId: string = DEFAULT_WORKSPACE_ID, featureKey: string): Promise<boolean> {
    const planFeature = await this.getPlanFeature(workspaceId, featureKey);
    if (!planFeature) return false;
    return Boolean(planFeature.enabled);
  }

  /**
   * Retrieves the feature limit configuration for a workspace.
   */
  static async getFeatureLimit(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    featureKey: string
  ): Promise<{ enabled: boolean; limit: number | null; featureKey: string; planName: string }> {
    const sub = await this.getWorkspaceSubscription(workspaceId);
    const planFeature = await this.getPlanFeature(workspaceId, featureKey);

    if (!planFeature || !planFeature.enabled) {
      return {
        enabled: false,
        limit: 0,
        featureKey: featureKey.trim().toLowerCase(),
        planName: sub.plan.name,
      };
    }

    return {
      enabled: true,
      limit: planFeature.limit, // null means unlimited
      featureKey: featureKey.trim().toLowerCase(),
      planName: sub.plan.name,
    };
  }

  /**
   * Asserts that a feature is enabled for the workspace.
   * Throws an Error if not enabled.
   */
  static async assertFeature(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    featureKey: string,
    customMessage?: string
  ): Promise<void> {
    const enabled = await this.hasFeature(workspaceId, featureKey);
    if (!enabled) {
      const cleanKey = featureKey.trim().toLowerCase();
      throw new Error(
        customMessage || `A funcionalidade '${cleanKey}' não está habilitada no seu plano atual. Faça upgrade para ter acesso.`
      );
    }
  }

  /**
   * Checks if current usage is within the feature quantity limit.
   */
  static async checkFeatureLimit(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    featureKey: string,
    currentCount: number
  ): Promise<{ allowed: boolean; current: number; limit: number | null; message?: string; planName: string }> {
    const info = await this.getFeatureLimit(workspaceId, featureKey);

    if (!info.enabled) {
      return {
        allowed: false,
        current: currentCount,
        limit: 0,
        planName: info.planName,
        message: `A funcionalidade '${info.featureKey}' não está disponível no plano ${info.planName}.`,
      };
    }

    if (info.limit === null) {
      return {
        allowed: true,
        current: currentCount,
        limit: null,
        planName: info.planName,
      };
    }

    const allowed = currentCount < info.limit;
    return {
      allowed,
      current: currentCount,
      limit: info.limit,
      planName: info.planName,
      message: allowed
        ? undefined
        : `Limite atingido para '${info.featureKey}' no plano ${info.planName} (${currentCount}/${info.limit}). Faça upgrade para aumentar o limite.`,
    };
  }

  /**
   * Asserts that a feature quantity limit has not been reached.
   */
  static async assertFeatureLimit(
    workspaceId: string = DEFAULT_WORKSPACE_ID,
    featureKey: string,
    currentCount: number,
    customMessage?: string
  ): Promise<void> {
    const check = await this.checkFeatureLimit(workspaceId, featureKey, currentCount);
    if (!check.allowed) {
      throw new Error(customMessage || check.message || `Limite excedido para a funcionalidade '${featureKey}'.`);
    }
  }

  /**
   * Avalia o ciclo de vida promocional de descontos temporários no Asaas.
   * Quando uma assinatura com cupom temporário (ex: 3 meses a R$ 19,90) atinge os N ciclos pagos,
   * atualiza automaticamente a assinatura no Asaas para o valor original (ex: R$ 89,90) via PUT /v3/subscriptions/{id}
   * com updatePendingPayments: true, sem necessidade de cron jobs externos.
   */
  static async evaluateSubscriptionDiscountLifecycle(
    subscriptionId: string,
    context: { eventType: string; paymentId?: string; paymentValue?: number }
  ): Promise<{ evaluated: boolean; transitionedToOriginalPrice: boolean; cyclesUsed: number }> {
    try {
      const subscription = await prisma.subscription.findUnique({
        where: { id: subscriptionId },
        include: {
          plan: true,
          coupon: true,
        },
      });

      if (!subscription || !subscription.couponId) {
        return { evaluated: false, transitionedToOriginalPrice: false, cyclesUsed: 0 };
      }

      // 0 = Para Sempre (permanente)
      if (subscription.discountDurationMonths === 0) {
        return { evaluated: true, transitionedToOriginalPrice: false, cyclesUsed: subscription.discountCyclesUsed };
      }

      const durationMonths = subscription.discountDurationMonths || 1;
      const subscriptionCycle: "MONTHLY" | "YEARLY" =
        subscription.billingCycle === "YEARLY" || subscription.plan?.periodicity === "YEARLY"
          ? "YEARLY"
          : "MONTHLY";
      const requiredBillingCycles = getDiscountBillingCycles(durationMonths, subscriptionCycle);

      // Busca a redenção ativa mais recente para evitar contar faturas históricas anteriores à aplicação do cupom
      const activeRedemption = await prisma.couponRedemption.findFirst({
        where: {
          workspaceId: subscription.workspaceId,
          couponId: subscription.couponId,
          status: "ACTIVE",
        },
        orderBy: { appliedAt: "desc" },
      });

      const sinceFilter = activeRedemption?.appliedAt
        ? {
            OR: [
              { confirmedAt: { gte: activeRedemption.appliedAt } },
              { receivedAt: { gte: activeRedemption.appliedAt } },
              {
                AND: [
                  { confirmedAt: null },
                  { receivedAt: null },
                  { createdAt: { gte: activeRedemption.appliedAt } },
                ],
              },
            ],
          }
        : {};

      // Conta quantas faturas confirmadas/recebidas existem para esta assinatura desde a aplicação do cupom
      const paidInvoicesCount = await prisma.invoice.count({
        where: {
          subscriptionId: subscription.id,
          status: { in: ["CONFIRMED", "RECEIVED"] },
          ...sinceFilter,
        },
      });

      // Atualiza ciclos usados se for maior
      const currentCyclesUsed = Math.max(subscription.discountCyclesUsed, paidInvoicesCount);
      if (currentCyclesUsed !== subscription.discountCyclesUsed) {
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { discountCyclesUsed: currentCyclesUsed },
        });

        await prisma.couponRedemption.updateMany({
          where: {
            workspaceId: subscription.workspaceId,
            couponId: subscription.couponId,
            status: "ACTIVE",
          },
          data: { cyclesUsed: currentCyclesUsed },
        });
      }

      // Se já atingiu ou superou o número de ciclos de cobrança com desconto no gateway
      if (currentCyclesUsed >= requiredBillingCycles && subscription.originalPlanAmount) {
        const originalAmountNum = Number(subscription.originalPlanAmount);
        const currentAmountNum = subscription.amount ? Number(subscription.amount) : null;

        // Se o valor local ainda não foi restaurado para o original (ou ainda há discountedAmount ativo)
        if (currentAmountNum !== originalAmountNum || subscription.discountedAmount !== null) {
          console.log(
            `[BillingService] Ciclo promocional concluído para assinatura ${subscription.id} (${currentCyclesUsed}/${requiredBillingCycles} ciclos ${subscriptionCycle}, ${durationMonths} meses). Restaurando valor para R$ ${originalAmountNum.toFixed(2)}...`
          );

          // 1. Atualiza no Asaas se houver assinatura vinculada
          let gatewayUpdated = true;
          if (subscription.asaasSubscriptionId) {
            const { getPaymentGateway } = await import("@/lib/payments");
            const gateway = getPaymentGateway("asaas");

            try {
              await gateway.updateSubscription({
                subscriptionId: subscription.asaasSubscriptionId,
                value: originalAmountNum,
                updatePendingPayments: true,
                description: `Assinatura News Curator - ${subscription.plan.name}`,
              });
              console.log(`[BillingService] Assinatura Asaas ${subscription.asaasSubscriptionId} atualizada para R$ ${originalAmountNum.toFixed(2)} com sucesso.`);
            } catch (gatewayErr) {
              gatewayUpdated = false;
              await logSystemError({
                path: "/lib/billing/evaluateSubscriptionDiscountLifecycle",
                module: "BILLING",
                statusCode: 502,
                workspaceId: subscription.workspaceId,
                errorMessage: `Falha ao atualizar valor no Asaas para R$ ${originalAmountNum} pós-promocional: ${gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr)}`,
                error: gatewayErr,
              });
            }
          }

          // Não encerra localmente se o gateway falhou — permite retry automático no próximo webhook/sync/reconcile
          if (!gatewayUpdated) {
            return { evaluated: true, transitionedToOriginalPrice: false, cyclesUsed: currentCyclesUsed };
          }

          // 2. Atualiza a assinatura localmente
          await prisma.subscription.update({
            where: { id: subscription.id },
            data: {
              amount: subscription.originalPlanAmount,
              discountedAmount: null,
            },
          });

          // 3. Atualiza o status do resgate do cupom
          await prisma.couponRedemption.updateMany({
            where: {
              workspaceId: subscription.workspaceId,
              couponId: subscription.couponId,
              status: "ACTIVE",
            },
            data: {
              status: "COMPLETED",
              completedAt: new Date(),
              cyclesUsed: currentCyclesUsed,
            },
          });

          // 4. Registra evento no Histórico de Planos
          const unitLabel = subscriptionCycle === "YEARLY" ? "ano" : "mês";
          const cycleWord = subscriptionCycle === "YEARLY"
            ? requiredBillingCycles === 1
              ? "1 ciclo anual"
              : `${requiredBillingCycles} ciclos anuais`
            : requiredBillingCycles === 1
            ? "1 ciclo mensal"
            : `${requiredBillingCycles} ciclos mensais`;

          await PlanHistoryService.recordPlanEvent({
            workspaceId: subscription.workspaceId,
            newPlanId: subscription.planId,
            newPlanName: subscription.plan.name,
            eventType: "DISCOUNT_ENDED",
            billingCycle: subscriptionCycle,
            originalAmount: subscription.originalPlanAmount,
            chargedAmount: subscription.originalPlanAmount,
            couponId: subscription.couponId,
            couponCode: subscription.coupon?.code || null,
            discountDurationMonths: durationMonths,
            asaasSubscriptionId: subscription.asaasSubscriptionId,
            notes: `Fim do período promocional de ${durationMonths} meses (${cycleWord}) do cupom ${subscription.coupon?.code || ""}. Valor restaurado para o preço integral do plano (R$ ${originalAmountNum.toFixed(2)}/${unitLabel}).`,
          });

          return { evaluated: true, transitionedToOriginalPrice: true, cyclesUsed: currentCyclesUsed };
        }
      }

      // Salvaguarda: se uma nova cobrança PAYMENT_CREATED foi disparada e a contagem total de faturas geradas
      // desde a aplicação do cupom (não canceladas) for maior que requiredBillingCycles, garante que ela assuma o valor cheio
      if (context.eventType === "PAYMENT_CREATED" && subscription.originalPlanAmount && subscription.asaasSubscriptionId) {
        const totalInvoicesCount = await prisma.invoice.count({
          where: {
            subscriptionId: subscription.id,
            status: { notIn: ["CANCELED", "REFUNDED", "FAILED"] },
            ...sinceFilter,
          },
        });

        if (totalInvoicesCount > requiredBillingCycles) {
          const originalAmountNum = Number(subscription.originalPlanAmount);
          const { getPaymentGateway } = await import("@/lib/payments");
          const gateway = getPaymentGateway("asaas");

          try {
            await gateway.updateSubscription({
              subscriptionId: subscription.asaasSubscriptionId,
              value: originalAmountNum,
              updatePendingPayments: true,
              description: `Assinatura News Curator - ${subscription.plan.name}`,
            });
          } catch {
            // Log já tratado no gateway
          }
        }
      }

      return { evaluated: true, transitionedToOriginalPrice: false, cyclesUsed: currentCyclesUsed };
    } catch (err) {
      await logSystemError({
        path: "/lib/billing/evaluateSubscriptionDiscountLifecycle",
        module: "BILLING",
        statusCode: 500,
        errorMessage: `Erro ao avaliar ciclo de desconto da assinatura ${subscriptionId}: ${err instanceof Error ? err.message : String(err)}`,
        error: err,
      });
      return { evaluated: false, transitionedToOriginalPrice: false, cyclesUsed: 0 };
    }
  }
}

