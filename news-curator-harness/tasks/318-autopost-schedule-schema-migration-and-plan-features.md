# Task 318 — Schema Prisma, Migration Versionada e Features de Plano (Autopostagem e Agendamento)

## Objetivo
Modelar no Prisma o suporte a agendamento manual, autopostagem RSS (configuração e histórico de execuções) e URL publicada no WordPress; gerar e aplicar migration versionada idempotente; e expor o controle das features de Autopostagem e Agendamento por plano no `BillingService`, Backoffice (`PlanManager`), Landing Page (`PricingCarousel`) e tela de Upgrade.

## Escopo Técnico
1. **Schema Prisma (`prisma/schema.prisma`)**:
   - Adicionar `SCHEDULED` ao enum `ArticleStatus`.
   - Criar enums `ArticlePublishOrigin` (`MANUAL`, `SCHEDULED`, `AUTO_POST`), `AutoPostTriggerType` (`CRON`, `MANUAL`) e `AutoPostRunStatus` (`RUNNING`, `COMPLETED`, `PARTIAL`, `FAILED`, `SKIPPED`).
   - Adicionar em `Article`: `scheduledAt`, `scheduledTimezone`, `scheduleAttempts`, `scheduleLastError`, `publishingLockAt`, `publishOrigin`, `wordpressPostUrl` e índice `@@index([status, scheduledAt])`.
   - Criar modelos `AutoPostConfig` (1 por Workspace) e `AutoPostRun` (com `@@unique([configId, runDate, slotTime])`).
2. **Migration Versionada**:
   - Criar `prisma/migrations/<timestamp>_phase44_autopost_schedule_and_update/migration.sql` com SQL aditivo e idempotente (`IF NOT EXISTS`, `DO $$`).
   - Executar `npx prisma migrate deploy`, `npx prisma migrate status`, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` e `npx prisma generate`.
3. **Billing & Plan Features**:
   - Adicionar em `AUTOMATION_FEATURES` (`src/lib/billing-constants.ts`) e `SEED_FEATURES` (`src/lib/billing.ts`):
     - `auto_post_enabled` (`BOOLEAN`)
     - `auto_post_max_schedules_per_day` (`QUANTITY`, teto 1..5)
     - `auto_post_max_posts_per_run` (`QUANTITY`, teto 1..5)
     - `scheduled_publishing` (`BOOLEAN`)
   - Atualizar `SEED_PLANS` com defaults coerentes por tier (Free sem automação; Starter com agendamento; Influencer/Pro/Agência com agendamento + autopostagem escalonada).
4. **UI Backoffice, Landing e Upgrade**:
   - `PlanManager` (`src/components/backoffice/plan-manager.tsx`): seção dedicada "Automação & Autopostagem" com toggle de Autopostagem, inputs condicionais de Horários/Dia (1–5) e Posts/Execução (1–5) + total/dia calculado + aviso se exceder `maxDailyArticles`, e toggle de Agendamento Manual.
   - `PricingCarousel` e `UpgradePage`: exibir benefícios de agendamento e autopostagem (ex.: *"Autopostagem: até X horários × Y posts/dia"*).

## Critérios de Aceite (Definition of Done)
- [ ] Schema atualizado e migration idempotente criada em `prisma/migrations/`.
- [ ] `npx prisma migrate status`, `npx prisma migrate diff --exit-code` (0) e `npx prisma generate` PASS.
- [ ] Features registradas e configuráveis no Backoffice (`/backoffice/plans`) com validação 1..5.
- [ ] `npx tsc --noEmit` PASS.

