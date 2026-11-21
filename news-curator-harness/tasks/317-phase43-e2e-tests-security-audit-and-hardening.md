# Task 317 — Testes E2E, Auditoria de Segurança, Build de Produção e Evidências (Phase 43)

## Objetivo
Validar ponta a ponta a seleção Mensal/Anual na landing page e a restrição de cupons por ciclo de cobrança (`MONTHLY`, `YEARLY`, `BOTH`), garantindo conformidade com TypeScript estrito, ESLint, Build de Produção e atualização da documentação do harness.

## Escopo Técnico

### 1. Suíte de Testes E2E (`scripts/phase43/test-annual-pricing-and-cycle-coupons-e2e.ts`)
- **Cenário 1**: Criação de cupons com `billingCycle: "YEARLY"`, `billingCycle: "MONTHLY"` e `billingCycle: "BOTH"` vinculados a um plano pago real do banco.
- **Cenário 2**: Cupom exclusivo `YEARLY`:
  - Rejeitado quando validado com `billingCycle: "MONTHLY"` (`valid: false`, `code: "YEARLY_CYCLE_ONLY"`) + log gravado em `SystemErrorLog`.
  - Aprovado quando validado com `billingCycle: "YEARLY"` (`valid: true`), com `originalAmount` igual ao preço anual calculado (`calculateAnnualPlanPrice`) e desconto aplicado sobre o valor anual.
- **Cenário 3**: Cupom exclusivo `MONTHLY`:
  - Rejeitado quando validado com `billingCycle: "YEARLY"` (`valid: false`, `code: "MONTHLY_CYCLE_ONLY"`).
  - Aprovado quando validado com `billingCycle: "MONTHLY"` (`valid: true`), com `originalAmount` igual ao preço mensal.
- **Cenário 4**: Cupom `BOTH`:
  - Aprovado tanto para `MONTHLY` quanto para `YEARLY`, com precificação proporcional a cada ciclo.
- **Cenário 5**: Verificação estática de `PricingCarousel` e `UpgradePage` (presença das abas Mensal/Anual, cálculo do equivalente mensal e propagação de `cycle=yearly` e `cycle=monthly`).
- Limpeza garantida dos registros de teste criados no banco ao final da execução (`finally`).

### 2. Verificação Final & Documentação
- Executar `npx tsx scripts/phase43/test-annual-pricing-and-cycle-coupons-e2e.ts`.
- Executar `npx tsc --noEmit`.
- Executar `npm run lint`.
- Executar `npm run build`.
- Atualizar `news-curator-harness/PROGRESS.md` e `news-curator-harness/MEMORY.md` com evidências verificáveis.

## Critérios de Aceite (Definition of Done)
- [x] Suíte E2E `scripts/phase43/test-annual-pricing-and-cycle-coupons-e2e.ts` executada com 100% de aprovação.
- [x] `npx tsc --noEmit`: PASS.
- [x] `npm run lint`: PASS.
- [x] `npm run build`: PASS.
- [x] `PROGRESS.md` e `MEMORY.md` atualizados com evidências objetivas.

