# PLAN — Phase 44: Autopostagem RSS, Agendamento Manual, Atualização de Matérias Publicadas e Acesso Facilitado às Postagens

## 1. Contexto e Objetivo
Evoluir o GeraFeed em 4 frentes integradas, mantendo a arquitetura monólito Next.js + PostgreSQL/Prisma (sem Redis/BullMQ) e compatível com **Vercel Hobby (Fluid Compute)** + **Cloudflare Workers Cron Trigger**:

1. **Autopostagem Automática RSS controlada por Plano**:
   - Permitir ao SuperAdmin habilitar/desabilitar Autopostagem em cada plano (`auto_post_enabled`) e, quando habilitada, definir a quantidade máxima de **horários por dia (1..5)** (`auto_post_max_schedules_per_day`) e **posts por horário (1..5)** (`auto_post_max_posts_per_run`), totalizando até 25 autopostagens/dia.
   - Tela dedicada `/publishing/auto-post` para o cliente ativar, configurar horários (`HH:MM` no fuso `America/Sao_Paulo`), quantidade por execução, site destino, categoria fallback, seleção de feeds, regra de relevância baixa, disparo manual de teste e histórico de execuções (`AutoPostRun`).
   - Motor `AutoPostService` que lê os feeds RSS (com proteção Anti-SSRF), deduplica por `originalUrl`, seleciona os primeiros itens novos (round-robin entre feeds), faz scraping, reescreve com IA, aplica imagem configurada e publica no WordPress respeitando limites diários/mensais do plano.

2. **Agendamento Manual de Postagens**:
   - Controlado por feature de plano (`scheduled_publishing`).
   - O usuário faz a curadoria completa, gera a matéria com IA e, em vez de publicar na hora, escolhe **data e hora** (`status: SCHEDULED`, `scheduledAt`).
   - O disparo ocorre no horário agendado via `ScheduledPublishingService`, com lock otimista (`publishingLockAt`) e até 3 tentativas em falhas transitórias, eliminando o problema de *Missed Schedule* do WordPress.
   - Usuário pode editar, reagendar, publicar imediatamente ou cancelar o agendamento até o momento do disparo.

3. **Atualização Completa de Matéria Já Publicada**:
   - Evoluir `publishArticleToWordPress` para atualizar o post existente no WordPress (`POST /wp-json/wp/v2/posts/{wordpressPostId}`) em vez de duplicar posts, sincronizando título, corpo HTML (incluindo blocos afiliados e imagens inline), resumo (`excerpt`), categoria, tags, imagem de capa (`featured_media`) e Yoast SEO.
   - Persistir `wordpressPostUrl` e marcar `needsRepublish = true` ao editar campos de artigos já publicados.
   - Tratar `HTTP 404` do WordPress (post removido no destino) com opção explícita de republicar como novo post.

4. **Acesso Facilitado às Postagens (Sidebar, Central de Postagens e Dashboard)**:
   - Atalhos diretos na Sidebar: **Minhas Postagens**, **Agendadas** (com contador), **Publicadas** e **Autopostagem**.
   - Central de Postagens (`/articles`) com abas com contadores (`Pendentes`, `Agendadas`, `Publicadas`, `Rejeitadas`, `Todas`), busca por título, filtro por origem (`MANUAL`, `SCHEDULED`, `AUTO_POST`), ações rápidas nos cards e correção do botão "Restaurar para Pendentes" em matérias rejeitadas.
   - Dashboard com card clicável de **Publicados**, indicador de **Agendadas** e atalho de **Autopostagem**.

5. **Disparo via Cloudflare Workers Cron Trigger**:
   - Endpoint `GET / POST /api/cron/automation` (`maxDuration = 300`, fail-closed com `Authorization: Bearer <CRON_SECRET>` via `crypto.timingSafeEqual`), com orçamento de tempo seguro (~200s) e idempotência por banco de dados.
   - Worker ultraleve em `cloudflare/cron-worker/` (`src/index.ts`, `wrangler.toml`, `README.md`) rodando a cada 5 minutos (`*/5 * * * *`) dentro da cota gratuita da Cloudflare.

---

## 2. Sequência de Tasks da Phase 44

| Task | Arquivo | Entrega | Depende de |
|---|---|---|---|
| **318** | [tasks/318-autopost-schedule-schema-migration-and-plan-features.md](tasks/318-autopost-schedule-schema-migration-and-plan-features.md) | Schema Prisma (`SCHEDULED`, `ArticlePublishOrigin`, campos em `Article`, `AutoPostConfig`, `AutoPostRun`), migration versionada idempotente em `prisma/migrations/`, features de plano no `BillingService`, UI no Backoffice (`PlanManager`), Landing (`PricingCarousel`) e Upgrade | — |
| **319** | [tasks/319-update-published-wordpress-article.md](tasks/319-update-published-wordpress-article.md) | Atualização completa de post publicado no WordPress (`publishArticleToWordPress` modo CREATE/UPDATE), `wordpressPostUrl`, detecção de edições em `ArticlePersistenceService`, UX de atualização em `/articles/[id]` e `AffiliateArticleEditor` | 318 |
| **320** | [tasks/320-manual-post-scheduling-service-api-and-ui.md](tasks/320-manual-post-scheduling-service-api-and-ui.md) | `ScheduledPublishingService`, endpoints `POST / DELETE /api/articles/[id]/schedule`, modal `ScheduleArticleModal` e controles de agendamento no editor de artigos | 318, 319 |
| **321** | [tasks/321-rss-autopost-engine-api-and-config-ui.md](tasks/321-rss-autopost-engine-api-and-config-ui.md) | `AutoPostService`, APIs `/api/auto-post/config`, `/api/auto-post/runs`, `/api/auto-post/run-now` e página `/publishing/auto-post` | 318, 319 |
| **322** | [tasks/322-cron-endpoint-and-cloudflare-worker-trigger.md](tasks/322-cron-endpoint-and-cloudflare-worker-trigger.md) | Endpoint `GET / POST /api/cron/automation`, liberação no `proxy.ts` com validação Fail-Closed `CRON_SECRET`, `cloudflare/cron-worker/` (`src/index.ts`, `wrangler.toml`, `README.md`) e `.env.example` | 320, 321 |
| **323** | [tasks/323-posts-hub-sidebar-and-dashboard-ux.md](tasks/323-posts-hub-sidebar-and-dashboard-ux.md) | Sidebar com atalhos e contador de agendadas, Central de Postagens (`/articles`) com abas/busca/origem/ações rápidas, Dashboard e `/publishing` atualizados | 319, 320, 321 |
| **324** | [tasks/324-phase44-e2e-tests-security-audit-and-hardening.md](tasks/324-phase44-e2e-tests-security-audit-and-hardening.md) | Suíte E2E `scripts/phase44/test-autopost-schedule-update-e2e.ts`, verificação de migrations, segurança, `npx tsc --noEmit`, `npm run lint`, `npm run build` e atualização de `PROGRESS.md` e `MEMORY.md` | 318–323 |

---

## 3. Plano de Verificação e Segurança (`mandatory-secure-web-skills`)
1. **Autenticação Fail-Closed no Cron**: `/api/cron/automation` recusa qualquer requisição se `CRON_SECRET` não estiver configurado ou se o header `Authorization: Bearer ...` divergir, usando `crypto.timingSafeEqual` (nunca via query string).
2. **Isolamento Multi-Tenant & RBAC**: Todas as queries de `Article`, `AutoPostConfig` e `AutoPostRun` filtram estritamente por `workspaceId` da sessão; configuração de features de plano exige `requireSuperAdmin()`.
3. **Validação de Entrada & Limites Server-Side**: Horários validados via regex `^([01]\d|2[0-3]):[0-5]\d$`, `postsPerRun` e `schedules.length` limitados a `1..5` e ao teto do plano no servidor, nunca confiando apenas na UI.
4. **Anti-SSRF & XSS**: Coleta de RSS continua passando por `validateSafeRemoteUrl`; HTML editorial sanitizado via `sanitizeHtml`; zero uso de `alert()`/`confirm()` nativos.
5. **Rate Limiting & Observabilidade**: `POST /api/auto-post/run-now` protegido por `checkRateLimit`; falhas críticas e tentativas não autorizadas gravadas em `SystemErrorLog` sem expor erros internos do Prisma/SQL ao cliente.
6. **Migrations Prisma**: Toda alteração de schema versionada em `prisma/migrations/` com SQL idempotente, validada com `prisma migrate status`, `prisma migrate diff --exit-code` e `prisma generate`.

