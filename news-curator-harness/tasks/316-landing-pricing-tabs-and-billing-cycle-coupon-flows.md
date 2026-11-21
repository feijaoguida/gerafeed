# Task 316 — Abas Mensal/Anual na Landing Page, Equivalente Mensal no Upgrade e Integração de Ciclo nos Fluxos de Cupom

## Objetivo
Implementar a alternância de abas **Mensal / Anual** nos planos da landing page (`PricingCarousel`) exibindo valor anual + equivalente mensal abaixo (alinhado com `/settings/billing/upgrade`), e propagar o ciclo de cobrança selecionado em todos os fluxos de validação, aplicação e checkout de cupons.

## Escopo Técnico

### 1. Landing Page (`src/components/landing/pricing-carousel.tsx`)
- Adicionar estado `cycle: "MONTHLY" | "YEARLY"` (padrão `"MONTHLY"`) e abas interativas **Mensal** / **Anual** (com selo `Economia` na aba Anual), centralizadas acima do carrossel de planos.
- Quando **Mensal** estiver selecionado:
  - Exibir o valor mensal (`R$ XX,XX /mês`).
  - CTA direciona para `/register?plan={slug}&cycle=monthly` (ou `/register?plan=free` para plano gratuito).
- Quando **Anual** estiver selecionado:
  - Para planos pagos (`monthlyPrice > 0`), calcular o valor anual (`monthlyPrice * 12 * (1 - annualDiscountPercent / 100)` arredondado em 2 casas) e o equivalente mensal (`annualPrice / 12`).
  - Exibir o valor anual em destaque (`R$ XXX,XX /ano`).
  - Exibir logo abaixo o valor equivalente por mês (`equivale a R$ XX,XX/mês`) e o destaque de economia (`Economia de X% no faturamento anual`, quando `annualDiscountPercent > 0`).
  - CTA direciona para `/register?plan={slug}&cycle=yearly`.
  - Planos gratuitos continuam exibindo `R$ 0 /mês` e direcionando para `/register?plan=free`.

### 2. Tela de Upgrade (`src/app/(app)/settings/billing/upgrade/page.tsx`)
- Exibir logo abaixo do valor anual (`/ano`) quanto sai por mês (`equivale a R$ XX,XX/mês`), tanto no preço cheio quanto no preço promocional com cupom aplicado.
- Enviar `cycle` no payload de `POST /api/billing/coupons/validate`.
- Armazenar `billingCycle` no estado `appliedCoupon` e validar compatibilidade ao alternar entre as abas **Mensal** e **Anual** (se o cupom aplicado for incompatível com a nova aba, limpar o desconto aplicado ou exibir alerta claro informando que o cupom é exclusivo do outro ciclo).

### 3. Endpoints de Cupom, Checkout e Cadastro (`/register`)
- `src/app/api/billing/coupons/validate/route.ts`:
  - Passar `billingCycle: normalizedCycle` para `CouponService.validateCouponForTarget`.
  - Retornar `billingCycle: coupon.billingCycle` em `coupon`.
  - Formatar `summaryText` adequadamente para `YEARLY` (valor `/ano` + equivalente `/mês`) e `MONTHLY`.
- `src/app/api/billing/coupons/apply/route.ts`:
  - Passar `billingCycle: subscription.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY"` para `CouponService.validateCouponForTarget`.
  - Utilizar `validation.pricing.originalAmount` como valor original da assinatura.
- `src/app/api/billing/checkout/route.ts`:
  - Passar `billingCycle: cycle` para `CouponService.validateCouponForTarget`.
- `src/app/(public)/register/register-view.tsx`:
  - Enviar `cycle` no corpo da requisição `POST /api/billing/coupons/validate`.

## Critérios de Aceite (Definition of Done)
- [x] `PricingCarousel` possui abas Mensal / Anual funcionais, exibe valor mensal na aba Mensal, exibe valor anual + equivalente mensal + economia na aba Anual, e envia `cycle=monthly` ou `cycle=yearly` para `/register`.
- [x] `/settings/billing/upgrade` exibe o equivalente mensal abaixo do valor anual e valida/sincroniza cupons conforme o ciclo selecionado.
- [x] `/api/billing/coupons/validate`, `/api/billing/coupons/apply`, `/api/billing/checkout` e `/register` propagam e aplicam a regra de `billingCycle`.
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

