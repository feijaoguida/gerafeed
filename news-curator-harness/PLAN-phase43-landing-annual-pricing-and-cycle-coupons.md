# PLAN — Phase 43: Seleção Mensal/Anual na Landing Page e Cupons de Desconto Restritos por Ciclo de Cobrança

## 1. Contexto e Objetivo
Evoluir a vitrine pública de planos e o motor de cupons promocionais do GeraFeed em duas frentes integradas:
1. **Abas de Ciclo de Pagamento (Mensal / Anual) na Landing Page**:
   - Permitir que visitantes na landing page (`PricingCarousel`, usado em `/` e `/demonstracao`) alternem entre **Mensal** e **Anual** por meio de abas interativas no padrão da tela de Upgrade (`/settings/billing/upgrade`).
   - Ao selecionar **Mensal**, exibir o valor mensal (`/mês`) e direcionar o CTA para `/register?plan={slug}&cycle=monthly`.
   - Ao selecionar **Anual**, exibir o valor anual (`/ano`) calculado com `annualDiscountPercent`, seguido imediatamente abaixo pelo valor equivalente por mês (`equivale a R$ XX,XX/mês`) e selo de economia, direcionando o CTA para `/register?plan={slug}&cycle=yearly`.
   - Garantir consistência visual com `/settings/billing/upgrade`, exibindo também o valor mensal equivalente abaixo do valor anual na tela de Upgrade.
2. **Restrição de Cupom de Desconto por Modo de Pagamento (`MONTHLY` / `YEARLY` / `BOTH`)**:
   - Permitir que o SuperAdmin escolha, ao criar ou editar um cupom no Backoffice (`/backoffice/coupons`), se o cupom vale para **Apenas Mensal (`MONTHLY`)**, **Apenas Anual (`YEARLY`)** ou **Ambos (`BOTH`)**.
   - Validar estritamente no servidor (`CouponService`, `/api/billing/coupons/validate`, `/api/billing/coupons/apply` e `/api/billing/checkout`) se o ciclo escolhido pelo cliente é compatível com `coupon.billingCycle`, rejeitando ciclos incompatíveis com código explícito (`YEARLY_CYCLE_ONLY` / `MONTHLY_CYCLE_ONLY`) e log auditável em `SystemErrorLog`.
   - Calcular o preço promocional sobre o **valor anual do plano** (`calculateAnnualPlanPrice(monthlyPrice, annualDiscountPercent)`) quando o ciclo for `YEARLY`, evitando cobrança incorreta baseada no preço mensal.

---

## 2. Decisões Arquiteturais

| Frente | Decisão | Detalhamento Técnico |
|---|---|---|
| **1. Modelagem de Dados (`prisma/schema.prisma`)** | Enum `CouponBillingCycle` (`MONTHLY`, `YEARLY`, `BOTH`) | Novo campo `billingCycle CouponBillingCycle @default(BOTH)` em `model Coupon`. O default `BOTH` preserva 100% de compatibilidade retroativa com cupons existentes no banco. |
| **2. Precificação Server-Side de Cupons Anuais** | Base de cálculo orientada ao ciclo (`src/lib/coupons.ts`) | Quando `billingCycle === "YEARLY"`, o `CouponService` calcula o desconto sobre `calculateAnnualPlanPrice(plan.monthlyPrice, plan.annualDiscountPercent)`. Quando `MONTHLY`, sobre `plan.monthlyPrice`. No Backoffice, a validação de sanidade financeira respeita o ciclo escolhido (evitando rejeitar cupons anuais de valor fixo). |
| **3. UI Pública & Upgrade** | Abas `Mensal` / `Anual` sem importar Prisma no Client | `PricingCarousel` e `UpgradePage` usam cálculo monetário puro no client para exibição, mantendo o cálculo oficial de cobrança 100% server-side em `/api/billing/checkout` e `/api/billing/coupons/validate`. |
| **4. Revalidação ao Trocar Ciclo no Upgrade** | Sincronização de cupom ativo com a aba selecionada | Ao trocar entre Mensal e Anual em `/settings/billing/upgrade`, o cupom aplicado é validado contra o novo ciclo, impedindo exibição falsa de desconto quando o cupom for exclusivo de outro ciclo. |

---

## 3. Sequência de Tasks da Phase 43

| Task | Arquivo | Entrega | Depende de |
|---|---|---|---|
| **314** | [tasks/314-coupon-billing-cycle-schema-and-service.md](tasks/314-coupon-billing-cycle-schema-and-service.md) | Schema Prisma (`CouponBillingCycle` + `Coupon.billingCycle`), `prisma db push` e evolução de `CouponService` (`src/lib/coupons.ts`) com validação de ciclo e precificação anual | — |
| **315** | [tasks/315-backoffice-coupon-cycle-api-and-ui.md](tasks/315-backoffice-coupon-cycle-api-and-ui.md) | APIs do Backoffice (`/api/backoffice/coupons`, `/api/backoffice/coupons/[id]`) e UI `CouponManager` com seletor Mensal/Anual/Ambos, badge no card e simulador dinâmico | 314 |
| **316** | [tasks/316-landing-pricing-tabs-and-billing-cycle-coupon-flows.md](tasks/316-landing-pricing-tabs-and-billing-cycle-coupon-flows.md) | Abas Mensal/Anual com valor anual + equivalente mensal em `PricingCarousel` (Landing) e `UpgradePage`, e integração de `cycle` em `/register`, `/checkout/billing` e endpoints `/api/billing/coupons/*` e `/api/billing/checkout` | 314, 315 |
| **317** | [tasks/317-phase43-e2e-tests-security-audit-and-hardening.md](tasks/317-phase43-e2e-tests-security-audit-and-hardening.md) | Suíte E2E `scripts/phase43/test-annual-pricing-and-cycle-coupons-e2e.ts`, verificação de segurança, `npx tsc --noEmit`, `npm run lint`, `npm run build` e atualização de `PROGRESS.md` e `MEMORY.md` | 316 |

---

## 4. Plano de Verificação e Segurança (`mandatory-secure-web-skills`)
1. **Integridade de Precificação Server-Side**: Nunca confiar em valores monetários enviados pelo cliente. O valor final da assinatura (Mensal ou Anual com ou sem cupom) é sempre computado no servidor (`/api/billing/checkout`, `/api/billing/coupons/apply`, `/api/billing/coupons/validate`).
2. **Validação de Entrada por Allow-List**: O campo `billingCycle` aceita exclusivamente os valores do enum `["MONTHLY", "YEARLY", "BOTH"]` no Backoffice e `["MONTHLY", "YEARLY"]` no checkout/validação.
3. **Autorização RBAC & Multi-Tenant**: Rotas `/api/backoffice/coupons*` protegidas por `requireSuperAdmin()`; rotas `/api/billing/coupons/apply` e `/api/billing/checkout` protegidas por `getSessionWorkspaceId()`.
4. **Prevenção contra XSS e SQL Injection**: Queries 100% parametrizadas via Prisma ORM; renderização de dados via auto-escaping nativo do React JSX sem `dangerouslySetInnerHTML`.
5. **Observabilidade**: Rejeições por incompatibilidade de ciclo (`YEARLY_CYCLE_ONLY` / `MONTHLY_CYCLE_ONLY`) registradas em `SystemErrorLog` (`module: "BILLING"`).

