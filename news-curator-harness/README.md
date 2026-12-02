# News Curator. Phase 8 + Phase 9 Harness Package

## Observação sobre numeração

Os arquivos recebidos já consideravam a Phase 7 como concluída para Bugfixes & Behavioral Corrections.

Para preservar histórico, as novas fases foram numeradas:

- Phase 8 = Multi-WordPress, Feeds e Prompt por Destino
- Phase 9 = Backoffice e SuperAdmin

## Instalação

Copie os arquivos da raiz para o projeto existente, preservando `src`, `package.json` e `prisma` atuais.

Arquivos de Harness:

- AGENTS.md
- MEMORY.md
- PROGRESS.md
- SPEC.md
- docs/decisions.md
- tasks/*

## Ordem

Phase 8:
060 → 061 → 062 → 063 → 064 → 065 → 066 → 067 → 068 → 069

Phase 9:
070 → 071 → 072 → 073 → 074 → 075 → 076 → 077 → 078 → 079 → 080 → 081

## Primeira instrução para a IDE

```text
Leia AGENTS.md, SPEC.md, MEMORY.md, PROGRESS.md, docs/decisions.md e a task 060.

Estamos iniciando a Phase 8.
Analise o código atual antes de implementar.
Não implemente a task 061 ou qualquer outra futura.
Apresente o plano e aguarde autorização.
```
# Affiliate Platform. Phases 10 a 13

As Phases 8 e 9 já estão concluídas. A expansão Affiliate começa na Phase 10.

Ordem:
- Phase 10: 100 → 107
- Phase 11: 110 → 115
- Phase 12: 120 → 128
- Phase 13: 130 → 136

Primeira instrução para a IDE:
```text
Leia AGENTS.md, SPEC.md, MEMORY.md, PROGRESS.md, docs/decisions.md e tasks/100-affiliate-plan-entitlements.md.
Analise o projeto atual.
Implemente somente a Task 100.
Não avance até cumprir Definition of Done e registrar Evidence.
```

# Phases 17 a 19

Phase 17: 150 → 157.
Phase 18: 160 → 169.
Phase 19: 170 → 174.

Primeira instrução para IDE:
```text
Leia AGENTS.md, SPEC.md, MEMORY.md, PROGRESS.md, docs/decisions.md e tasks/150-affiliate-import-enrichment.md. Analise o código atual. Implemente somente a Task 150. Execute Definition of Done, testes e Evidence. Não avance para a 151.
```

# Phase 20. Billing Asaas Production Ready

A Phase 19 está concluída.

A próxima fase transforma a integração de billing existente em fluxo SaaS operacional de produção.

## Ordem

```text
180 → 181 → 182 → 183 → 184 → 185
→ 186 → 187 → 188 → 189 → 190 → 191
```

## Tasks

- 180. Plan Monthly/Annual Pricing.
- 181. Billing Profile & Customer Data.
- 182. PaymentProvider Contract & Asaas Customer Sync.
- 183. Hosted Checkout & Billing Methods.
- 184. Asaas Recurring Subscriptions.
- 185. Asaas Webhook Ingestion.
- 186. Payment Ledger & Invoice History.
- 187. Subscription Lifecycle & Access Control.
- 188. Customer Billing Portal.
- 189. Backoffice Billing Management.
- 190. Manual Reconciliation & Recovery.
- 191. Integration & Hardening.

# GeraFeed. Phase 28. SEO, Measurement & Organic Acquisition Foundation

## Objetivo

Adicionar a fundação técnica necessária para o GeraFeed ser rastreável, indexável, mensurável e preparado para crescer via busca orgânica, sem misturar esta fase com criação massiva de conteúdo ou refatorações de domínio.

Esta fase começa após a conclusão da Phase 27 e usa a sequência de tasks 230 a 238.

## Regra de execução

Uma task por vez.

Fluxo obrigatório:

```text
Contexto
→ Task
→ Inspeção da implementação atual
→ Plano
→ Implementação
→ Definition of Done
→ Validation
→ Evidence
→ PROGRESS
→ MEMORY/decisions quando necessário
```

Não avance automaticamente para a próxima task.

## Ordem

```text
230 → 231 → 232 → 233 → 234 → 235 → 236 → 237 → 238
```

## Tasks

- 230. SEO Public Route Policy & Metadata Baseline
- 231. Sitemap, Robots & Canonicals
- 232. Structured Data & Brand Entity
- 233. Google Tag Manager & Consent Foundation
- 234. Organic Conversion Event Tracking
- 235. Public SEO Landing Architecture
- 236. SEO Landing Pages
- 237. Blog Foundation
- 238. Technical SEO Validation & Hardening

## Pré-condição externa

Antes da Task 233, preencher `docs/google-handoff.md` com os IDs criados na Frente Google.

A verificação principal do Search Console deve preferir propriedade de domínio por DNS. Não criar dependência de meta verification no código quando a propriedade de domínio estiver verificada.

## Primeira instrução para o Agente de Código

```text
Leia AGENTS.md, SPEC.md, MEMORY.md, PROGRESS.md, docs/decisions.md,
este pacote Phase 28 e tasks/230-seo-public-route-policy-metadata.md.

A Phase 27 está concluída. Estamos iniciando a Phase 28.

Inspecione a implementação atual antes de alterar qualquer arquivo.
Implemente somente a Task 230.
Não implemente a Task 231 nem qualquer task futura.

Antes de codificar, apresente:
1. arquivos que pretende alterar;
2. comportamento atual encontrado;
3. plano de implementação;
4. riscos de regressão.

Aguarde autorização.

Ao concluir a Task 230:
1. execute Definition of Done;
2. execute TypeScript;
3. execute lint;
4. execute testes aplicáveis;
5. execute build;
6. registre Evidence;
7. atualize PROGRESS.md;
8. atualize MEMORY.md ou docs/decisions.md apenas quando necessário.
```

## Restrições da fase

- Preservar monólito Next.js App Router.
- Preservar multi-tenant e regras de autorização existentes.
- Não adicionar microserviços, fila, cron ou CMS externo para resolver SEO.
- Não alterar regras de billing, affiliate, scraping ou publicação salvo quando necessário para instrumentação de eventos sem PII.
- Não criar dezenas de páginas programáticas automaticamente.
- Não gerar reviews, estrelas, números de clientes ou estatísticas fictícias em JSON-LD.
- Não duplicar Google Analytics direto no código se GA4 estiver sendo servido pelo Google Tag Manager.
- Não enviar email, nome, CPF/CNPJ, workspaceId, IDs de usuário ou outros dados pessoais para Analytics.
- Usar o Design System GeraFeed existente em toda nova UI pública.



## Primeira instrução para IDE

```text
Leia AGENTS.md, SPEC.md, MEMORY.md, PROGRESS.md,
docs/decisions.md

Inspecione primeiro o schema Prisma e o billing atual.
Reutilize Plan, Subscription, Invoice, BillingService,
PaymentProvider e AsaasProvider existentes.

Implemente somente a fase 28.

Ao concluir:
1. execute Definition of Done;
2. execute TypeScript;
3. execute lint;
4. execute testes;
5. execute build quando aplicável;
6. registre Evidence;
7. atualize PROGRESS.md.
```

# Phase 39. Cupons de Desconto, Ciclos Promocionais no Asaas, Histórico de Planos e Trava Anti-Fraude de Cadastro de Sites

## Objetivo
Implementar o domínio de **Cupons de Desconto** administrado no Backoffice (`/backoffice/coupons`), integrado à **Criação da Conta** (`/register` e `/checkout/billing` para Cliente Novo), à tela **Plano & Cobrança** (`/settings/billing` e `/settings/billing/upgrade` para Cliente Base) e à **API v3 do Asaas** (`/v3/subscriptions` com transição automática após $N$ meses promocionais), além do **Histórico de Planos (`PlanHistory`)** e da **Trava Anti-Fraude de Cadastro de Sites (`SiteRegistrationHistory` — 1ª vez OK, 2ª vez OK, 3ª vez em diante bloqueia e pede para procurar o suporte)**, com registro obrigatório em `SystemErrorLog`.

## Ordem de Execução
```text
290 → 291 → 292 → 293 → 294 → 295 → 296
```

## Tasks da Phase 39
- [290](tasks/290-coupons-plan-history-and-site-antifraud-schema.md): Schema Prisma e Serviços Base (`CouponService`, `PlanHistoryService`, `SiteAntifraudService`) com `SystemErrorLog`.
- [291](tasks/291-site-antifraud-guard-and-history.md): Trava Anti-Fraude de Cadastro de Sites (1ª e 2ª vez OK, 3ª vez Bloqueia + Alerta de Suporte + `SystemErrorLog`).
- [292](tasks/292-backoffice-coupons-and-history-management.md): Gestão de Cupons (`/backoffice/coupons`), Histórico de Planos e Histórico de Sites no Backoffice.
- [293](tasks/293-asaas-subscription-discount-lifecycle.md): Integração Asaas (`PUT /v3/subscriptions/{id}` com `updatePendingPayments: true`) e Automação do Ciclo Promocional ($N$ meses).
- [294](tasks/294-register-and-onboarding-coupon-flow.md): Cupom de Desconto na Criação da Conta (`/register` e `/checkout/billing`) para Cliente Novo.
- [295](tasks/295-billing-settings-base-coupon-and-plan-history-ui.md): Cupom de Desconto em Plano & Cobrança (`/settings/billing` e `/settings/billing/upgrade`) para Cliente Base e Histórico de Planos.
- [296](tasks/296-phase39-e2e-tests-and-hardening.md): Testes E2E Automatizados da Phase 39, Auditoria de Logs de Erro e Build.

# Phase 40. Hardening de Segurança Pré-Produção (Auditoria de 20 Pontos)

## Objetivo
Remediar todos os itens críticos, altos e alertas identificados na Auditoria Completa de Segurança e Confiabilidade de 20 Pontos antes da publicação em produção: Autenticação Robusta (bloqueio de senha nula e constant-time compare), Autorização no Proxy e Layout, Isolamento Multi-Tenant sem fallback anônimo para `DEFAULT_WORKSPACE_ID`, Rate Limiting e Anti-Brute Force de OTP/Login, Política Fail-Closed no Webhook Asaas, Sanitização HTML contra Stored XSS, Proteção Anti-SSRF em RSS/Scraper, Security Headers (`next.config.ts`) e Mascaramento Seguro de Erros Internos.

## Ordem de Execução
```text
297 → 298 → 299 → 300 → 301 → 302
```

## Tasks da Phase 40
- [297](tasks/297-auth-hardening-and-proxy-route-guard.md): Endurecimento de Autenticação (`src/auth.ts`), bloqueio de senha nula, comparação constant-time, Proxy Guard (`src/proxy.ts`) e proteção de `src/app/(app)/layout.tsx`.
- [298](tasks/298-multi-tenant-workspace-isolation-and-idor-guard.md): Blindagem de Isolamento Multi-Tenant (`src/lib/workspace.ts`), eliminação de fallback anônimo para `DEFAULT_WORKSPACE_ID` e prevenção a IDOR.
- [299](tasks/299-rate-limiting-brute-force-and-webhook-fail-closed.md): Rate Limiting e Anti-Brute Force de OTP/Login (`src/lib/security/rate-limit.ts`) e Política *Fail-Closed* no Webhook Asaas (`src/lib/payments/asaas.ts`).
- [300](tasks/300-xss-html-sanitization-and-ssrf-rss-scraper-guard.md): Sanitização HTML contra Stored XSS (`src/lib/security/sanitize-html.ts`) e Proteção Anti-SSRF na Coleta RSS (`src/lib/rss.ts`) e Scraper (`src/lib/scraper.ts`).
- [301](tasks/301-security-headers-error-masking-and-log-hygiene.md): Security Headers (`next.config.ts`), Mascaramento Seguro de Erros Internos do Prisma nas APIs e Higienização de PII em Logs.
- [302](tasks/302-phase40-security-audit-e2e-and-hardening.md): Suíte E2E de Testes de Segurança (20 Pontos & Abuse Cases), TypeScript, ESLint, Build de Produção e Evidências.

# Phase 41. Performance e Escalabilidade SaaS Multi-Tenant (Auditoria dos 8 Pilares)

## Ordem de Execução
```text
303 → 304 → 305 → 306 → 307 → 308
```

## Tasks da Phase 41 (DONE)
- [303](tasks/303-multi-tenant-composite-indexes-and-pool.md): Índices Compostos Multi-Tenant (`prisma/schema.prisma`) e otimização do Pool (`src/lib/prisma.ts`).
- [304](tasks/304-queries-pagination-select-and-n-plus-1.md): Paginação obrigatória, `select` explícito e eliminação de N+1.
- [305](tasks/305-integrations-timeouts-parallelism-and-async.md): Timeouts estritos (`AbortSignal.timeout` e SMTP), paralelismo `Promise.all` e desacoplamento assíncrono.
- [306](tasks/306-ai-streaming-progress-sse.md): Streaming SSE de progresso em tempo real na IA.
- [307](tasks/307-frontend-debounce-optimistic-ui-and-next-config.md): Hook `useDebounce`, deduplicação de estado, *Optimistic UI* e otimizações em `next.config.ts`.
- [308](tasks/308-phase41-performance-8-pillars-e2e-and-hardening.md): Suíte E2E dos 8 Pilares de Performance SaaS, TypeScript, ESLint e Build.

# Phase 42. Transcrição de Links do YouTube e Instagram, Envio/Gravação de Áudio MP3 e UX Mobile-First

## Objetivo
Permitir criar matérias em `/publishing/manual` a partir de **Links do YouTube** (Vídeos, Shorts, Lives), **Links do Instagram** (Reels, Posts) e **Arquivos de Áudio MP3 / Voz** (`.mp3`, `.m4a`, `.ogg` de WhatsApp, `.wav`, `.webm` e gravação direta pelo microfone no navegador), utilizando pipeline híbrido em cascata (Legendas Nativas + Gemini `fileUri` + Embed Instagram + Whisper/Gemini Audio) e interface **100% responsiva Mobile-First**.

## Ordem de Execução
```text
309 → 310 → 311 → 312 → 313
```

## Tasks da Phase 42
- [309](tasks/309-media-url-parser-and-youtube-instagram-extractors.md): Parser Anti-SSRF de URLs de mídia (`src/lib/media/url-parser.ts`) e extratores em cascata do YouTube (`src/lib/media/youtube-extractor.ts`) e Instagram (`src/lib/media/instagram-extractor.ts`).
- [310](tasks/310-multi-provider-audio-transcription-service.md): Validador binário de Magic Bytes de áudio ($\le 25\text{MB}$) e `AudioTranscriptionService` multi-provider (`src/lib/ai/transcription.ts`).
- [311](tasks/311-transcribe-api-endpoint-and-security-guards.md): Endpoint unificado `POST /api/articles/transcribe` com isolamento multi-tenant, rate limiting e logs em `SystemErrorLog`.
- [312](tasks/312-mobile-first-multimedia-article-creator-ui.md): Interface Mobile-First em `/publishing/manual` e `ManualArticleCreator` com Abas (*Texto*, *YouTube/Instagram*, *Áudio MP3/Voz*), gravador de microfone, botão *Colar*, capa do vídeo e fluxo de 1-clique.
- [313](tasks/313-phase42-e2e-tests-security-audit-and-hardening.md): Suíte E2E `scripts/phase42/test-transcription-and-mobile-e2e.ts`, Security Scanner, Auditoria de Segurança, TypeScript, ESLint, Build e Evidências.

---

# Regra Obrigatória de Migrations Prisma (Checklist para Specs, Planos e Tasks)

Toda nova especificação, `PLAN-*.md` ou `tasks/*.md` que altere `prisma/schema.prisma` deve incluir obrigatoriamente:

1. **Geração da migration versionada** em `prisma/migrations/<timestamp>_<descricao>/migration.sql` (nunca encerrar uma task usando apenas `npx prisma db push`).
2. **Preferência por DDL aditivo e idempotente** (`IF NOT EXISTS`, blocos `DO $$` para enums/constraints, sem `DROP` destrutivo sem migração prévia de dados).
3. **Validação de zero drift** antes de marcar a task como `DONE`:
   - `npx prisma migrate status` sem pendências ou falhas;
   - `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` retornando `0`;
   - `npx prisma generate` executado.
4. **Regra estrita de produção**:
   - Aplicar migrations em produção **somente** via `npx prisma migrate deploy`.
   - **Proibido** executar `npx prisma db seed` / `npm run db:seed`, `npx prisma migrate dev`, `npx prisma db push` ou `npx prisma migrate reset` contra o banco de produção.




