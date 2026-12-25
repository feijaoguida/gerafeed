# Task 323 — Acesso Facilitado às Postagens (Sidebar, Central de Postagens, Dashboard e Central de Publicação)

## Objetivo
Facilitar o acesso às postagens pendentes, agendadas e publicadas com navegação direta na Sidebar, abas com contadores e ações rápidas na Central de Postagens (`/articles`), indicadores clicáveis no Dashboard e atalho de Autopostagem na Central de Publicação.

## Escopo Técnico
1. **API `/api/articles` (`src/app/api/articles/route.ts`)**:
   - Aceitar `status=SCHEDULED`, `search` (busca case-insensitive em `title` e `originalTitle`), `publishOrigin` (`MANUAL`, `SCHEDULED`, `AUTO_POST`) e `includeCounts=true` (retornando contadores por status no workspace).
   - Incluir `scheduledAt`, `scheduledTimezone`, `scheduleLastError`, `publishOrigin` e `wordpressPostUrl` no `select`.
   - Ordenar `SCHEDULED` por `scheduledAt ASC` (próximos a publicar primeiro) e `PUBLISHED` por `lastPublishedAt DESC`.
2. **Sidebar (`src/components/sidebar.tsx` e `src/app/(app)/layout.tsx`)**:
   - Adicionar seção/atalhos diretos para:
     - **Minhas Postagens** (`/articles`)
     - **Agendadas** (`/articles?status=SCHEDULED`) com badge numérico quando > 0
     - **Publicadas** (`/articles?status=PUBLISHED`)
     - **Autopostagem** (`/publishing/auto-post`) com selo `PRO` quando desabilitada no plano
3. **Central de Postagens (`src/components/publishing/rss-publishing-queue.tsx`)**:
   - Abas no topo com contadores: **Pendentes**, **Agendadas**, **Publicadas**, **Rejeitadas**, **Todas**.
   - Campo de busca por título + filtro por origem (`Todas`, `Manual`, `Agendada`, `Autopostagem`).
   - Ações rápidas nos cards:
     - `SCHEDULED`: data/hora em destaque, *Publicar Agora*, *Editar / Reagendar*, *Cancelar Agendamento*.
     - `PUBLISHED`: badge de origem, badge de edições pendentes (`needsRepublish`), link *Abrir no Site* (`wordpressPostUrl`), botão *Editar e Atualizar Post*.
     - `REJECTED`: corrigir *Restaurar para Pendentes* (usando `PATCH /api/articles/[id]` com `{ status: "PENDING" }` em vez de `/republish`).
4. **Dashboard (`src/app/(app)/dashboard/page.tsx`, `src/app/api/dashboard/stats/route.ts`) e Central de Publicação (`src/app/(app)/publishing/page.tsx`)**:
   - Incluir `scheduledCount` e resumo de `autoPost` em `/api/dashboard/stats`.
   - Tornar o card **Publicados no Portal** clicável (`/articles?status=PUBLISHED`), exibir **Postagens Agendadas** com link para `/articles?status=SCHEDULED` e card de **Autopostagem** em `/publishing`.

## Critérios de Aceite (Definition of Done)
- [ ] Acesso em 1 clique para Pendentes, Agendadas, Publicadas e Autopostagem pela Sidebar e Dashboard.
- [ ] Abas, busca, filtro por origem e ações rápidas funcionando sem erros.
- [ ] Bug de "Restaurar para Pendentes" em rejeitadas corrigido.
- [ ] `npx tsc --noEmit` PASS.

