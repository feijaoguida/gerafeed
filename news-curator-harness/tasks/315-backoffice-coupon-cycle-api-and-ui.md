# Task 315 — Backoffice de Cupons: API e UI para Restrição por Ciclo (`MONTHLY` / `YEARLY` / `BOTH`)

## Objetivo
Permitir que o SuperAdmin configure, edite e visualize o modo de pagamento elegível (**Apenas Mensal**, **Apenas Anual** ou **Ambos**) no cadastro de cupons do Backoffice (`/backoffice/coupons`).

## Escopo Técnico

### 1. APIs do Backoffice (`src/app/api/backoffice/coupons/route.ts` e `[id]/route.ts`)
- Incluir `annualDiscountPercent` no `select` de planos em `GET /api/backoffice/coupons`, `POST /api/backoffice/coupons`, `PATCH /api/backoffice/coupons/[id]` e na página Server Component `src/app/(backoffice)/backoffice/coupons/page.tsx`.
- Validar `billingCycle` contra a allow-list `["MONTHLY", "YEARLY", "BOTH"]` (default `"BOTH"` no `POST`).
- Persistir `billingCycle` na criação (`POST`) e atualização (`PATCH`).
- Adaptar a validação de sanidade financeira (`CouponService.calculateCouponPricing`):
  - Se `billingCycle === "MONTHLY"`: validar contra `plan.monthlyPrice`.
  - Se `billingCycle === "YEARLY"`: validar contra `calculateAnnualPlanPrice(plan.monthlyPrice, plan.annualDiscountPercent)`.
  - Se `billingCycle === "BOTH"`: validar contra ambos (`monthlyPrice` e `annualPrice`).

### 2. Interface `CouponManager` (`src/components/backoffice/coupon-manager.tsx`)
- Atualizar tipagens `AvailablePlan` (incluindo `annualDiscountPercent`) e `CouponItem` (incluindo `billingCycle: "MONTHLY" | "YEARLY" | "BOTH"`).
- Adicionar seletor **"Modo de Pagamento (Ciclo)"** no modal de criação/edição:
  - `BOTH` — `Ambos (Mensal e Anual)`
  - `MONTHLY` — `Apenas Mensal`
  - `YEARLY` — `Apenas Anual`
- Exibir o ciclo elegível em cada card da listagem de cupons (ex.: `Apenas Anual`, `Apenas Mensal`, `Mensal e Anual`).
- Atualizar textos dinâmicos do formulário (ex.: label de preço fixo, explicação de duração no Asaas) e o **Simulador em Tempo Real** no modal para mostrar a simulação Mensal e/ou Anual (com equivalente mensal) conforme o `formBillingCycle` selecionado.

## Critérios de Aceite (Definition of Done)
- [x] `POST /api/backoffice/coupons` e `PATCH /api/backoffice/coupons/[id]` aceitam, validam e persistem `billingCycle`.
- [x] Validação financeira aceita cupons exclusivos anuais com valores compatíveis com o preço anual do plano.
- [x] `CouponManager` permite escolher `MONTHLY`, `YEARLY` ou `BOTH`, exibe a informação nos cards e simula corretamente os valores.
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

