# Task 321 — Motor de Autopostagem RSS, APIs e Tela de Configuração

## Objetivo
Implementar o mecanismo completo de Autopostagem Automática RSS: serviço de leitura/geração/publicação em lote controlado por plano, endpoints de configuração/histórico/teste manual e página dedicada `/publishing/auto-post`.

## Escopo Técnico
1. **Serviço (`src/lib/automation/auto-post-service.ts`)**:
   - `getAutoPostPlanCapabilities(workspaceId)`: lê `auto_post_enabled`, `auto_post_max_schedules_per_day` (cap 1..5) e `auto_post_max_posts_per_run` (cap 1..5) via `BillingService`.
   - `getConfig(workspaceId)` / `saveConfig(workspaceId, input)`: valida horários (`HH:MM`, ordenados e únicos, `length <= planMaxSchedules`), `postsPerRun` (`1..planMaxPostsPerRun`), `wordpressSiteId`, `defaultCategoryId` e `sourceIds` pertencentes ao workspace.
   - `executeAutoPostRun(params)`:
     - Cria/valida registro `AutoPostRun` (com constraint única `(configId, runDate, slotTime)` para `CRON`).
     - Verifica quota restante (`ARTICLES_DAILY` e `ARTICLES`) antes de cada geração.
     - Busca feeds ativos (filtrados por `sourceIds` se definido) usando `parseFeedUrl` (SSRF safe), deduplica por `originalUrl` e intercala candidatos em round-robin.
     - Para cada candidato até atingir `postsPerRun` (limite de tentativas = `postsPerRun * 2`): faz scraping, cria `Article`, roda `processArticleWithAi`, pula se `ignoreLowRelevance && notRelevant`, aplica `defaultCategoryId` se IA não sugerir, publica no WordPress (como `publish` ou `draft`) e marca `publishOrigin = "AUTO_POST"`.
     - Atualiza contadores e status final (`COMPLETED`, `PARTIAL`, `FAILED`, `SKIPPED`) em `AutoPostRun` + `lastRunAt`.
   - `processDueAutoPostSlots(options?: { deadlineMs?: number })`: verifica todas as configs ativas cujo horário agendado no timezone do workspace está vencido na janela de tolerância do dia atual e ainda não possui `AutoPostRun` para `(configId, runDate, slotTime)`.
2. **APIs**:
   - `GET / PUT /api/auto-post/config`
   - `GET /api/auto-post/runs`
   - `POST /api/auto-post/run-now` (com `checkRateLimit`)
3. **Tela `/publishing/auto-post`**:
   - Server page `src/app/(app)/publishing/auto-post/page.tsx` + Client component `src/components/publishing/auto-post-manager.tsx`.
   - Paywall se plano não tiver `auto_post_enabled`.
   - Configuração de horários (até limite do plano), posts por horário (até limite do plano), resumo diário, destino WordPress, categoria fallback, seleção de feeds, opção de relevância baixa, status de publicação (`publish` / `draft`), botão **"Executar Teste Agora"** e tabela de histórico de execuções.

## Critérios de Aceite (Definition of Done)
- [ ] Limites do plano (horários/dia, posts/execução, cota diária/mensal) validados estritamente no servidor.
- [ ] Idempotência por `(configId, runDate, slotTime)` garantida no PostgreSQL.
- [ ] Tela `/publishing/auto-post` funcional com histórico e disparo manual de teste.
- [ ] `npx tsc --noEmit` PASS.

