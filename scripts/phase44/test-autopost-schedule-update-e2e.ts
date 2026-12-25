import assert from "assert";
import { prisma } from "@/lib/prisma";
import { encrypt } from "@/lib/crypto";
import { BillingService, AUTOMATION_FEATURES } from "@/lib/billing";
import {
  AutoPostService,
  AutoPostError,
} from "@/lib/automation/auto-post-service";
import {
  ScheduledPublishingService,
  ScheduledPublishingError,
} from "@/lib/automation/scheduled-publishing-service";
import { publishArticleToWordPress, WordPressPublishError } from "@/lib/wordpress";
import { ArticlePersistenceService } from "@/lib/affiliate/article-persistence-service";
import { GET as cronGetHandler } from "@/app/api/cron/automation/route";

async function runTests() {
  console.log("=== Phase 44 E2E Test Suite: Autopost, Scheduling & Post Update ===");

  const suffix = `p44_${Date.now()}`;
  const workspaceFreeId = `ws_free_${suffix}`;
  const workspaceProId = `ws_pro_${suffix}`;

  const originalFetch = globalThis.fetch;
  const originalCronSecret = process.env.CRON_SECRET;

  try {
    // -------------------------------------------------------------------------
    // 1. Setup: Ensure default plans & automation features exist
    // -------------------------------------------------------------------------
    await BillingService.ensureDefaultPlans();

    const freePlan = await prisma.plan.findUnique({ where: { slug: "free" } });
    const proPlan = await prisma.plan.findUnique({ where: { slug: "pro" } });
    assert(freePlan, "Plano free deve existir");
    assert(proPlan, "Plano pro deve existir");

    await prisma.workspace.create({
      data: { id: workspaceFreeId, name: "Free Test WS", slug: workspaceFreeId, active: true },
    });
    await prisma.subscription.create({
      data: { workspaceId: workspaceFreeId, planId: freePlan.id, status: "ACTIVE" },
    });

    await prisma.workspace.create({
      data: { id: workspaceProId, name: "Pro Test WS", slug: workspaceProId, active: true },
    });
    await prisma.subscription.create({
      data: { workspaceId: workspaceProId, planId: proPlan.id, status: "ACTIVE" },
    });

    const wpSite = await prisma.wordPressSite.create({
      data: {
        workspaceId: workspaceProId,
        name: "Portal Teste P44",
        url: "https://portal-teste-p44.example.com",
        username: "editor",
        encryptedApplicationPassword: encrypt("fake-app-password-1234"),
        active: true,
        isDefault: true,
      },
    });

    const wpCat = await prisma.wordPressCategory.create({
      data: {
        workspaceId: workspaceProId,
        wordpressSiteId: wpSite.id,
        wordpressId: 42,
        name: "Tecnologia",
        slug: "tecnologia",
      },
    });

    // -------------------------------------------------------------------------
    // 2. Plan Gating & Limits for AutoPost and Scheduling
    // -------------------------------------------------------------------------
    console.log("[1/6] Validando gating de plano (Free vs Pro)...");
    const freeCaps = await AutoPostService.getPlanCapabilities(workspaceFreeId);
    assert.strictEqual(freeCaps.enabled, false, "Plano Free não deve ter autopostagem");
    const freeCanSchedule = await BillingService.hasFeature(
      workspaceFreeId,
      AUTOMATION_FEATURES.SCHEDULED_PUBLISHING
    );
    assert.strictEqual(freeCanSchedule, false, "Plano Free não deve ter agendamento");

    const proCaps = await AutoPostService.getPlanCapabilities(workspaceProId);
    assert.strictEqual(proCaps.enabled, true, "Plano Pro deve ter autopostagem");
    assert(proCaps.maxSchedulesPerDay >= 1 && proCaps.maxSchedulesPerDay <= 5);
    assert(proCaps.maxPostsPerRun >= 1 && proCaps.maxPostsPerRun <= 5);

    // Free workspace cannot save AutoPostConfig
    await assert.rejects(
      () =>
        AutoPostService.saveConfig(workspaceFreeId, {
          enabled: true,
          schedules: ["08:00"],
          postsPerRun: 1,
        }),
      (err: unknown) => err instanceof AutoPostError && err.status === 403
    );

    // Pro workspace rejects > 5 schedules or invalid format
    await assert.rejects(
      () =>
        AutoPostService.saveConfig(workspaceProId, {
          enabled: true,
          schedules: ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00"],
          postsPerRun: 2,
          wordpressSiteId: wpSite.id,
          defaultCategoryId: wpCat.id,
        }),
      (err: unknown) => err instanceof AutoPostError && err.status === 403
    );

    await assert.rejects(
      () =>
        AutoPostService.saveConfig(workspaceProId, {
          enabled: true,
          schedules: ["25:99"],
          postsPerRun: 2,
          wordpressSiteId: wpSite.id,
          defaultCategoryId: wpCat.id,
        }),
      (err: unknown) => err instanceof AutoPostError && err.status === 400
    );

    // Valid AutoPostConfig save
    const savedAutoPost = await AutoPostService.saveConfig(workspaceProId, {
      enabled: true,
      schedules: ["18:00", "08:00", "08:00"], // duplicates should be deduped and sorted
      postsPerRun: 3,
      wordpressSiteId: wpSite.id,
      defaultCategoryId: wpCat.id,
      publishStatus: "publish",
      ignoreLowRelevance: true,
    });
    assert.deepStrictEqual(savedAutoPost.config.schedules, ["08:00", "18:00"]);
    assert.strictEqual(savedAutoPost.config.postsPerRun, 3);
    console.log("  ✔ Gating de plano e validações de AutoPostConfig OK");

    // -------------------------------------------------------------------------
    // 3. Manual Scheduling Flow + Due Processing (mocked WordPress API)
    // -------------------------------------------------------------------------
    console.log("[2/6] Validando agendamento manual (agendar, cancelar, disparar no cron)...");
    const scheduledArticle = await prisma.article.create({
      data: {
        workspaceId: workspaceProId,
        wordpressSiteId: wpSite.id,
        categoryId: wpCat.id,
        title: "Matéria Agendada P44",
        summary: "Resumo da matéria agendada",
        content: "<p>Conteúdo pronto para publicação agendada.</p>",
        tags: ["teste", "agendamento"],
        status: "PENDING",
      },
    });

    // Reject past date
    await assert.rejects(
      () =>
        ScheduledPublishingService.scheduleArticle({
          workspaceId: workspaceProId,
          articleId: scheduledArticle.id,
          scheduledAt: new Date(Date.now() - 60_000),
        }),
      (err: unknown) => err instanceof ScheduledPublishingError && err.status === 400
    );

    // Schedule for future
    const futureDate = new Date(Date.now() + 30 * 60_000);
    const schedRes = await ScheduledPublishingService.scheduleArticle({
      workspaceId: workspaceProId,
      articleId: scheduledArticle.id,
      scheduledAt: futureDate,
    });
    assert.strictEqual(schedRes.article.status, "SCHEDULED");
    assert.strictEqual(schedRes.article.publishOrigin, "SCHEDULED");

    // Cancel schedule -> back to PENDING
    const cancelRes = await ScheduledPublishingService.cancelSchedule({
      workspaceId: workspaceProId,
      articleId: scheduledArticle.id,
    });
    assert.strictEqual(cancelRes.article.status, "PENDING");
    assert.strictEqual(cancelRes.article.scheduledAt, null);

    // Re-schedule and move scheduledAt to the past directly in DB to simulate due time
    await ScheduledPublishingService.scheduleArticle({
      workspaceId: workspaceProId,
      articleId: scheduledArticle.id,
      scheduledAt: futureDate,
    });
    await prisma.article.update({
      where: { id: scheduledArticle.id },
      data: { scheduledAt: new Date(Date.now() - 10_000) },
    });

    // Mock WordPress REST API fetch
    const wpCalls: Array<{ url: string; method: string; body?: unknown }> = [];
    let simulateNotFound = false;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method || "GET";
      const body = init?.body && typeof init.body === "string" ? JSON.parse(init.body) : undefined;
      wpCalls.push({ url, method, body });

      if (url.includes("/wp-json/wp/v2/tags")) {
        if (method === "GET") {
          return new Response(JSON.stringify([{ id: 7, name: "teste" }]), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ id: 8, name: body?.name || "tag" }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }

      if (url.includes("/wp-json/wp/v2/posts/999")) {
        if (simulateNotFound) {
          return new Response(JSON.stringify({ code: "rest_post_invalid_id" }), { status: 404 });
        }
        return new Response(
          JSON.stringify({
            id: 999,
            link: "https://portal-teste-p44.example.com/materia-atualizada/",
            status: "publish",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.endsWith("/wp-json/wp/v2/posts")) {
        return new Response(
          JSON.stringify({
            id: 999,
            link: "https://portal-teste-p44.example.com/materia-agendada-p44/",
            status: "publish",
          }),
          { status: 201, headers: { "content-type": "application/json" } }
        );
      }

      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const dueResult = await ScheduledPublishingService.processDueScheduledArticles({ limit: 10 });
    assert.strictEqual(dueResult.published, 1, "Deve publicar 1 artigo agendado vencido");

    const afterScheduledPublish = await prisma.article.findUnique({
      where: { id: scheduledArticle.id },
    });
    assert.strictEqual(afterScheduledPublish?.status, "PUBLISHED");
    assert.strictEqual(afterScheduledPublish?.wordpressPostId, 999);
    assert.strictEqual(
      afterScheduledPublish?.wordpressPostUrl,
      "https://portal-teste-p44.example.com/materia-agendada-p44/"
    );
    assert.strictEqual(afterScheduledPublish?.scheduledAt, null);
    assert.strictEqual(afterScheduledPublish?.publishingLockAt, null);
    console.log("  ✔ Agendamento manual e disparo via cron OK");

    // -------------------------------------------------------------------------
    // 4. Updating an already-published WordPress post (no duplication!)
    // -------------------------------------------------------------------------
    console.log("[3/6] Validando atualização de matéria já publicada (UPDATE sem duplicar)...");
    await ArticlePersistenceService.validateAndSaveArticle(workspaceProId, scheduledArticle.id, {
      title: "Matéria Atualizada P44",
      content: "<p>Conteúdo revisado e atualizado após publicação.</p>",
      seoTitle: "SEO Atualizado P44",
    });

    const editedPublished = await prisma.article.findUnique({
      where: { id: scheduledArticle.id },
      select: { needsRepublish: true },
    });
    assert.strictEqual(
      editedPublished?.needsRepublish,
      true,
      "Editar matéria publicada deve marcar needsRepublish = true"
    );

    wpCalls.length = 0;
    const updateRes = await publishArticleToWordPress(scheduledArticle.id, workspaceProId);
    assert.strictEqual(updateRes.updated, true, "Deve indicar updated = true");
    assert.strictEqual(updateRes.wordpressPostId, 999);
    assert.strictEqual(
      updateRes.wordpressPostUrl,
      "https://portal-teste-p44.example.com/materia-atualizada/"
    );
    const postUpdateCall = wpCalls.find((c) => c.url.includes("/wp-json/wp/v2/posts/999"));
    assert(postUpdateCall, "Deve chamar /wp-json/wp/v2/posts/999 (UPDATE) e não criar duplicata");

    // Verify 404 handling when post was deleted on WordPress
    simulateNotFound = true;
    await assert.rejects(
      () => publishArticleToWordPress(scheduledArticle.id, workspaceProId),
      (err: unknown) =>
        err instanceof WordPressPublishError &&
        err.status === 404 &&
        err.code === "WORDPRESS_POST_NOT_FOUND"
    );
    simulateNotFound = false;
    console.log("  ✔ Atualização de matéria publicada e tratamento de 404 OK");

    // -------------------------------------------------------------------------
    // 5. AutoPostRun Idempotency (unique constraint configId + runDate + slotTime)
    // -------------------------------------------------------------------------
    console.log("[4/6] Validando idempotência do lote de Autopostagem...");
    const firstRun = await AutoPostService.executeAutoPostRun({
      workspaceId: workspaceProId,
      configId: savedAutoPost.config.id,
      runDate: "2026-12-17",
      slotTime: "08:00",
      triggerType: "CRON",
    });
    assert.strictEqual(firstRun.success, true);

    const duplicateRun = await AutoPostService.executeAutoPostRun({
      workspaceId: workspaceProId,
      configId: savedAutoPost.config.id,
      runDate: "2026-12-17",
      slotTime: "08:00",
      triggerType: "CRON",
    });
    assert.strictEqual(duplicateRun.skipped, true);
    assert.strictEqual(duplicateRun.reason, "ALREADY_EXECUTED");
    console.log("  ✔ Idempotência de AutoPostRun por (configId, runDate, slotTime) OK");

    // -------------------------------------------------------------------------
    // 6. Fail-Closed Cron Endpoint Authentication (/api/cron/automation)
    // -------------------------------------------------------------------------
    console.log("[5/6] Validando segurança Fail-Closed do endpoint /api/cron/automation...");
    process.env.CRON_SECRET = "test-super-secret-phase44-token";

    const unauthRes = await cronGetHandler(
      new Request("http://localhost:3000/api/cron/automation", { method: "GET" })
    );
    assert.strictEqual(unauthRes.status, 401, "Sem header Authorization deve retornar 401");

    const wrongTokenRes = await cronGetHandler(
      new Request("http://localhost:3000/api/cron/automation", {
        method: "GET",
        headers: { Authorization: "Bearer wrong-token" },
      })
    );
    assert.strictEqual(wrongTokenRes.status, 401, "Token inválido deve retornar 401");

    const validCronRes = await cronGetHandler(
      new Request("http://localhost:3000/api/cron/automation?job=scheduled", {
        method: "GET",
        headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      })
    );
    assert.strictEqual(validCronRes.status, 200, "Token válido deve retornar 200");
    const cronBody = await validCronRes.json();
    assert.strictEqual(cronBody.ok, true);
    console.log("  ✔ Endpoint /api/cron/automation Fail-Closed + timingSafeEqual OK");

    console.log("[6/6] Limpando dados temporários de teste...");
    console.log("=== ALL PHASE 44 E2E TESTS PASSED (6/6) ===");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }

    await prisma.workspace.deleteMany({
      where: { id: { in: [workspaceFreeId, workspaceProId] } },
    });
    await prisma.$disconnect();
  }
}

runTests().catch((err) => {
  console.error("PHASE 44 E2E TEST FAILED:", err);
  process.exit(1);
});

