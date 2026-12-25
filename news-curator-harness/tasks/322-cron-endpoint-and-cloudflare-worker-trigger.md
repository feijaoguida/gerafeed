# Task 322 — Endpoint de Cron Seguro (`/api/cron/automation`) e Cloudflare Worker Cron Trigger

## Objetivo
Criar o endpoint serverless protegido para execução periódica de agendamentos e autopostagem compatível com Vercel Hobby (Fluid Compute), liberar a rota no `proxy.ts` com validação Fail-Closed por `CRON_SECRET`, e estruturar o projeto do Cloudflare Worker Cron Trigger (`cloudflare/cron-worker/`).

## Escopo Técnico
1. **Endpoint `src/app/api/cron/automation/route.ts`**:
   - `export const maxDuration = 300;` e `export const dynamic = "force-dynamic";`.
   - Suporte a `GET` e `POST` com query opcional `?job=all|scheduled|autopost`.
   - Autenticação Fail-Closed: valida `process.env.CRON_SECRET` contra header `Authorization: Bearer <token>` usando `crypto.timingSafeEqual`. Em caso de ausência ou divergência, retorna `401` e registra em `SystemErrorLog` (`module: "AUTOMATION"`).
   - Orçamento de tempo seguro (`deadlineMs = Date.now() + 200_000`) para processar primeiro agendamentos vencidos e depois slots de autopostagem sem estourar o timeout da Vercel.
   - Resposta JSON enxuta para consumo mínimo de CPU no Cloudflare Worker.
2. **Proxy (`src/proxy.ts`) e `.env.example`**:
   - Adicionar `/api/cron/` em `PUBLIC_PREFIXES` (autenticação própria via `CRON_SECRET`, igual `/api/webhooks/`).
   - Documentar `CRON_SECRET` em `.env.example`.
3. **Cloudflare Worker (`cloudflare/cron-worker/`)**:
   - `src/index.ts`: handler `scheduled()` ultraleve fazendo `fetch` para `${env.APP_URL}/api/cron/automation` com header `Authorization: Bearer ${env.CRON_SECRET}` + handler `fetch()` de healthcheck protegido.
   - `wrangler.toml`: configurado com `crons = ["*/5 * * * *"]`.
   - `README.md`: passo a passo para deploy local/produção via Wrangler e painel Cloudflare.

## Critérios de Aceite (Definition of Done)
- [ ] `/api/cron/automation` retorna `401` sem `CRON_SECRET` válido e `200` com header correto.
- [ ] `cloudflare/cron-worker/` pronto e validado.
- [ ] `.env.example` atualizado com `CRON_SECRET`.
- [ ] `npx tsc --noEmit` PASS.

