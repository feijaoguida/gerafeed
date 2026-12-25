# Task 324 — Testes E2E da Phase 44, Auditoria de Segurança, Build e Atualização do Harness

## Objetivo
Validar de ponta a ponta todas as entregas da Phase 44 (autopostagem por plano, agendamento manual, atualização de post publicado, endpoint cron fail-closed e UX), cumprir o Definition of Done completo (migrations, TypeScript, lint, build) e registrar evidências em `PROGRESS.md` e `MEMORY.md`.

## Escopo Técnico
1. **Suíte E2E (`scripts/phase44/test-autopost-schedule-update-e2e.ts`)**:
   - Testar gating e limites de plano para `auto_post_enabled`, `auto_post_max_schedules_per_day` (1..5), `auto_post_max_posts_per_run` (1..5) e `scheduled_publishing`.
   - Testar validação e salvamento de `AutoPostConfig` (rejeita horários duplicados/inválidos ou acima do plano).
   - Testar ciclo completo de agendamento (`PENDING` → `SCHEDULED` → reagendar → cancelar → re-agendar no passado → `processDueScheduledArticles` com mock de WordPress → `PUBLISHED`).
   - Testar atualização de matéria já publicada (mock de fetch WordPress verificando chamada em `/wp-json/wp/v2/posts/{id}` e persistência de `wordpressPostUrl` sem duplicação).
   - Testar idempotência da Autopostagem (mesmo `(configId, runDate, slotTime)` não executa duas vezes).
   - Testar autenticação Fail-Closed do `/api/cron/automation` (rejeita sem token / token errado).
2. **Validação de Banco & Build**:
   - `npx prisma migrate status` (0 pendências/falhas)
   - `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` (exit 0)
   - `npx prisma generate`
   - `npx tsx scripts/phase44/test-autopost-schedule-update-e2e.ts`
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run build`
3. **Documentação**:
   - Marcar tasks 318–324 como `DONE` e registrar evidências objetivas em `news-curator-harness/PROGRESS.md` e `news-curator-harness/MEMORY.md`.

## Critérios de Aceite (Definition of Done)
- [ ] Todos os testes E2E da Phase 44 aprovados (100% PASS).
- [ ] Migrations validadas e sem drift.
- [ ] `npx tsc --noEmit`, `npm run lint` e `npm run build` PASS.
- [ ] `PROGRESS.md` e `MEMORY.md` atualizados com evidências verificáveis.

