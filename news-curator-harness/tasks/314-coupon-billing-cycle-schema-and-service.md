# Task 314 — Schema Prisma de Ciclo de Cobrança em Cupons e Evolução do `CouponService`

## Objetivo
Adicionar suporte nativo a restrição por ciclo de cobrança (`MONTHLY`, `YEARLY`, `BOTH`) no modelo `Coupon` do Prisma e atualizar o `CouponService` (`src/lib/coupons.ts`) para validar compatibilidade de ciclo e calcular descontos sobre o preço anual real quando o ciclo for `YEARLY`.

## Escopo Técnico

### 1. Schema Prisma (`prisma/schema.prisma`)
- Criar o enum:
  ```prisma
  enum CouponBillingCycle {
    MONTHLY
    YEARLY
    BOTH
  }
  ```
- Adicionar o campo em `model Coupon`:
  ```prisma
  billingCycle CouponBillingCycle @default(BOTH)
  ```
- Executar `npx prisma db push` e `npx prisma generate` para sincronizar o PostgreSQL e o Prisma Client.

### 2. Evolução de `CouponService` (`src/lib/coupons.ts`)
- Adicionar `billingCycle?: "MONTHLY" | "YEARLY" | null` em `ValidateCouponParams` e `billingCycle: CouponBillingCycle` no retorno de `CouponValidationSuccess.coupon`.
- Na busca do cupom em `validateCouponForTarget`, incluir `annualDiscountPercent` no `select` da relação `plan`.
- Validar compatibilidade de ciclo (`resolvedCycle = params.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY"`):
  - Se `coupon.billingCycle === "YEARLY"` e `resolvedCycle !== "YEARLY"`: registrar em `SystemErrorLog` (`module: "BILLING"`, `statusCode: 400`) e retornar `{ valid: false, code: "YEARLY_CYCLE_ONLY", error: "Este cupom é exclusivo para o plano Anual. Selecione o modo de pagamento Anual para utilizá-lo." }`.
  - Se `coupon.billingCycle === "MONTHLY"` e `resolvedCycle !== "MONTHLY"`: registrar em `SystemErrorLog` (`module: "BILLING"`, `statusCode: 400`) e retornar `{ valid: false, code: "MONTHLY_CYCLE_ONLY", error: "Este cupom é exclusivo para o plano Mensal. Selecione o modo de pagamento Mensal para utilizá-lo." }`.
- Calcular a precificação base do plano conforme o ciclo:
  - `MONTHLY`: `targetPlan.monthlyPrice`
  - `YEARLY`: `calculateAnnualPlanPrice(targetPlan.monthlyPrice, targetPlan.annualDiscountPercent)`
- Atualizar `formatDurationLabel(durationMonths, billingCycle?)` para retornar rótulos claros tanto para ciclos mensais quanto anuais (ex: `"1º Ano"` / `"N Primeiros Anos"` quando `YEARLY`).

## Critérios de Aceite (Definition of Done)
- [x] Enum `CouponBillingCycle` e campo `Coupon.billingCycle` com `@default(BOTH)` adicionados em `prisma/schema.prisma`.
- [x] `npx prisma db push` e `npx prisma generate` executados com sucesso.
- [x] `CouponService.validateCouponForTarget` valida `MONTHLY` / `YEARLY` / `BOTH`, registra rejeições em `SystemErrorLog` e calcula desconto sobre o preço anual quando `billingCycle === "YEARLY"`.
- [x] `npx tsc --noEmit` passando sem erros.

