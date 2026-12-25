# Task 320 — Agendamento Manual de Postagens (Serviço, APIs e UI)

## Objetivo
Permitir que o usuário conclua a curadoria e geração de uma matéria e agende sua publicação para data e hora futuras (`status: SCHEDULED`), com disparo automático no horário via cron, edição, reagendamento, publicação imediata e cancelamento.

## Escopo Técnico
1. **Serviço (`src/lib/automation/scheduled-publishing-service.ts`)**:
   - `scheduleArticle(workspaceId, articleId, scheduledAt, timezone)`: valida feature `scheduled_publishing`, valida data futura (mínimo +1 min), valida campos obrigatórios (título, conteúdo, site WP, categoria), salva `status: SCHEDULED`, `scheduledAt`, `scheduledTimezone`, `publishOrigin: "SCHEDULED"`, zera `scheduleAttempts` e `scheduleLastError`.
   - `cancelSchedule(workspaceId, articleId)`: retorna artigo `SCHEDULED` para `PENDING` limpando `scheduledAt` e lock.
   - `processDueScheduledArticles(options?: { limit?: number; deadlineMs?: number })`: busca artigos `SCHEDULED` com `scheduledAt <= now` sem lock ativo (ou lock expirado > 5 min), aplica lock atômico (`publishingLockAt`), valida plano/assinatura, chama `publishArticleToWordPress` e trata retries (até 3 tentativas; após 3 falhas grava `scheduleLastError` e registra em `SystemErrorLog`).
2. **APIs**:
   - `POST /api/articles/[id]/schedule` e `DELETE /api/articles/[id]/schedule`.
   - Atualizar `POST /api/articles/[id]/approve` para aceitar artigos `SCHEDULED` (publicação imediata) limpando `scheduledAt` e lock.
3. **UI**:
   - Criar `src/components/publishing/schedule-article-modal.tsx` (seletor de data e hora + atalhos rápidos + exibição de fuso `America/Sao_Paulo` + paywall se plano não incluir `scheduled_publishing`).
   - Integrar em `src/app/(app)/articles/[id]/page.tsx` e `src/components/affiliate/affiliate-article-editor.tsx` (botão "Agendar Postagem" e banner de status quando `SCHEDULED` com ações *Alterar Data/Hora*, *Publicar Agora* e *Cancelar Agendamento*).

## Critérios de Aceite (Definition of Done)
- [ ] Agendamento bloqueado no servidor se plano não possuir `scheduled_publishing`.
- [ ] Ciclo completo agendar → reagendar → cancelar → publicar no horário funcionando.
- [ ] Lock atômico impede publicação dupla em execuções concorrentes.
- [ ] `npx tsc --noEmit` PASS.

