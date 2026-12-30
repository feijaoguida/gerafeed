import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "@/lib/prisma";
import { CouponService } from "@/lib/coupons";
import {
  calculateCouponPricingForCycle,
  formatCouponDurationLabel,
  formatCouponPricingSummary,
  getDiscountBillingCycles,
  validateDurationForCycle,
} from "@/lib/coupon-pricing";
import { BillingService } from "@/lib/billing";
import { calculateAnnualPlanPrice } from "@/lib/pricing";

async function runTests() {
  console.log("================================================================================");
  console.log("   TESTES E2E: CUPONS PROPORCIONAIS NO PLANO ANUAL (OPÇÃO A) & CICLOS ASAAS     ");
  console.log("================================================================================\n");

  const timestamp = Date.now();
  const createdWorkspaceIds: string[] = [];
  const createdCouponIds: string[] = [];
  const createdPlanIds: string[] = [];

  try {
    // -------------------------------------------------------------------------
    // CENÁRIO 1: Matemática pura dos 2 planos do usuário (Opção A)
    // -------------------------------------------------------------------------
    console.log("--- Cenário 1: Planos R$ 19,90 (R$ 199,90/ano) e R$ 59,90 (R$ 599,90/ano) ---");

    // 19.90 * 12 * (1 - 16.29/100) = 199.89948 -> 199.90
    const annual19 = calculateAnnualPlanPrice(19.9, 16.29).toNumber();
    assert.equal(annual19, 199.9, `Esperado 199.90, obtido ${annual19}`);

    // 59.90 * 12 * (1 - 16.54/100) = 599.91048 -> 599.91; 16.5414 -> 599.90
    const annual59 = calculateAnnualPlanPrice(59.9, 16.5414).toNumber();
    assert.equal(annual59, 599.9, `Esperado 599.90, obtido ${annual59}`);

    const sim19Yearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "FIXED_PRICE",
      discountValue: 9.99,
      durationMonths: 3,
    });
    assert.equal(sim19Yearly.originalAmount, 199.9);
    assert.equal(sim19Yearly.discountedAmount, 179.9);
    assert.equal(sim19Yearly.discountSaved, 20.0);
    assert.equal(sim19Yearly.billingCyclesWithDiscount, 1);
    assert.equal(sim19Yearly.promoMonthsInCycle, 3);
    assert.equal(sim19Yearly.regularMonthsInCycle, 9);
    assert.equal(sim19Yearly.effectiveMonthlyAmount, 14.99);

    const sim19Monthly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "MONTHLY",
      discountType: "FIXED_PRICE",
      discountValue: 9.99,
      durationMonths: 3,
    });
    assert.equal(sim19Monthly.originalAmount, 19.9);
    assert.equal(sim19Monthly.discountedAmount, 9.99);
    assert.equal(sim19Monthly.billingCyclesWithDiscount, 3);

    const sim59Yearly = calculateCouponPricingForCycle({
      monthlyPrice: 59.9,
      annualDiscountPercent: 16.5414,
      billingCycle: "YEARLY",
      discountType: "FIXED_PRICE",
      discountValue: 9.99,
      durationMonths: 3,
    });
    assert.equal(sim59Yearly.originalAmount, 599.9);
    assert.equal(sim59Yearly.discountedAmount, 479.9);
    assert.equal(sim59Yearly.discountSaved, 120.0);
    assert.equal(sim59Yearly.billingCyclesWithDiscount, 1);
    assert.equal(sim59Yearly.effectiveMonthlyAmount, 39.99);

    const sim59Monthly = calculateCouponPricingForCycle({
      monthlyPrice: 59.9,
      annualDiscountPercent: 16.5414,
      billingCycle: "MONTHLY",
      discountType: "FIXED_PRICE",
      discountValue: 9.99,
      durationMonths: 3,
    });
    assert.equal(sim59Monthly.discountedAmount, 9.99);
    assert.equal(sim59Monthly.billingCyclesWithDiscount, 3);

    const summary19Yearly = formatCouponPricingSummary(sim19Yearly);
    assert.ok(summary19Yearly.includes("R$ 179,90 no 1º ano"));
    assert.ok(summary19Yearly.includes("3 meses por R$ 9,99"));
    assert.ok(summary19Yearly.includes("renovação R$ 199,90/ano"));
    assert.equal(formatCouponDurationLabel(3, "YEARLY"), "3 Primeiros Meses (no 1º Ano)");
    assert.equal(formatCouponDurationLabel(12, "YEARLY"), "1º Ano (12 Meses)");
    assert.equal(formatCouponDurationLabel(24, "YEARLY"), "2 Primeiros Anos (24 Meses)");
    assert.equal(formatCouponDurationLabel(0, "YEARLY"), "Para Sempre");

    console.log(`[C1] PASS — 19,90/199,90 -> Anual 1º ano: R$ ${sim19Yearly.discountedAmount.toFixed(2)} | Mensal: R$ ${sim19Monthly.discountedAmount.toFixed(2)}`);
    console.log(`[C1] PASS — 59,90/599,90 -> Anual 1º ano: R$ ${sim59Yearly.discountedAmount.toFixed(2)} | Mensal: R$ ${sim59Monthly.discountedAmount.toFixed(2)}`);
    console.log(`[C1] Resumo UX: ${summary19Yearly}`);

    // -------------------------------------------------------------------------
    // CENÁRIO 2: PERCENTAGE e FIXED_DISCOUNT nos ciclos Mensal e Anual
    // -------------------------------------------------------------------------
    console.log("\n--- Cenário 2: PERCENTAGE (3m, 12m, 0) e FIXED_DISCOUNT (3m) ---");

    const pct3mYearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "PERCENTAGE",
      discountValue: 50,
      durationMonths: 3,
    });
    // 50% OFF sobre 3/12 do ano = 12.5% OFF sobre 199.90 = 174.9125 -> 174.91
    assert.equal(pct3mYearly.discountedAmount, 174.91);
    assert.equal(pct3mYearly.billingCyclesWithDiscount, 1);

    const pct12mYearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "PERCENTAGE",
      discountValue: 10,
      durationMonths: 12,
    });
    assert.equal(pct12mYearly.discountedAmount, 179.91);
    assert.equal(pct12mYearly.billingCyclesWithDiscount, 1);

    const pctPermYearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "PERCENTAGE",
      discountValue: 20,
      durationMonths: 0,
    });
    assert.equal(pctPermYearly.discountedAmount, 159.92);
    assert.equal(pctPermYearly.billingCyclesWithDiscount, 0);

    const fixedDisc3mYearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "FIXED_DISCOUNT",
      discountValue: 5,
      durationMonths: 3,
    });
    // 199.90 - 3 * 5 = 184.90
    assert.equal(fixedDisc3mYearly.discountedAmount, 184.9);
    assert.equal(fixedDisc3mYearly.discountSaved, 15.0);

    const fixedDisc3mMonthly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "MONTHLY",
      discountType: "FIXED_DISCOUNT",
      discountValue: 5,
      durationMonths: 3,
    });
    assert.equal(fixedDisc3mMonthly.discountedAmount, 14.9);
    assert.equal(fixedDisc3mMonthly.billingCyclesWithDiscount, 3);

    const fixedPricePermYearly = calculateCouponPricingForCycle({
      monthlyPrice: 19.9,
      annualDiscountPercent: 16.29,
      billingCycle: "YEARLY",
      discountType: "FIXED_PRICE",
      discountValue: 9.99,
      durationMonths: 0,
    });
    // 12 * 9.99 = 119.88
    assert.equal(fixedPricePermYearly.discountedAmount, 119.88);
    assert.equal(fixedPricePermYearly.billingCyclesWithDiscount, 0);

    assert.equal(getDiscountBillingCycles(24, "YEARLY"), 2);
    assert.equal(getDiscountBillingCycles(3, "YEARLY"), 1);
    assert.equal(getDiscountBillingCycles(3, "MONTHLY"), 3);
    assert.equal(getDiscountBillingCycles(0, "YEARLY"), 0);

    console.log("[C2] PASS — Todos os cálculos PERCENTAGE, FIXED_DISCOUNT e FIXED_PRICE permanente validados.");

    // -------------------------------------------------------------------------
    // CENÁRIO 3: Rejeições de validação
    // -------------------------------------------------------------------------
    console.log("\n--- Cenário 3: Rejeições (FIXED_PRICE >= mensal eq., duração 15 no Anual/BOTH, < R$ 5,00) ---");

    assert.throws(
      () =>
        calculateCouponPricingForCycle({
          monthlyPrice: 19.9,
          annualDiscountPercent: 16.29,
          billingCycle: "YEARLY",
          discountType: "FIXED_PRICE",
          discountValue: 16.9, // > 199.90 / 12 (16.6583)
          durationMonths: 3,
        }),
      /menor que o valor mensal equivalente do plano anual/
    );

    const invalidDurYearly = validateDurationForCycle(15, "YEARLY");
    assert.equal(invalidDurYearly.valid, false);
    const invalidDurBoth = validateDurationForCycle(15, "BOTH");
    assert.equal(invalidDurBoth.valid, false);
    const validDurMonthly = validateDurationForCycle(15, "MONTHLY");
    assert.equal(validDurMonthly.valid, true);
    const validDur24Yearly = validateDurationForCycle(24, "YEARLY");
    assert.equal(validDur24Yearly.valid, true);

    assert.throws(
      () =>
        calculateCouponPricingForCycle({
          monthlyPrice: 19.9,
          annualDiscountPercent: 16.29,
          billingCycle: "MONTHLY",
          discountType: "FIXED_PRICE",
          discountValue: 4.5,
          durationMonths: 3,
        }),
      /valor mínimo permitido de R\$ 5,00/
    );

    console.log("[C3] PASS — Todas as validações e rejeições financeiras funcionaram.");

    // -------------------------------------------------------------------------
    // SETUP DB: Criar plano R$ 19,90 (16.29% anual -> R$ 199,90) e cupom 9,99/3m BOTH
    // -------------------------------------------------------------------------
    const testPlan = await prisma.plan.create({
      data: {
        name: `Plano Teste Prop ${timestamp}`,
        slug: `prop-test-${timestamp}`,
        price: 19.9,
        monthlyPrice: CouponService.toDecimal(19.9),
        annualDiscountPercent: 16.29,
        periodicity: "MONTHLY",
        active: true,
      },
    });
    createdPlanIds.push(testPlan.id);

    const promoCouponCode = `PROP999_${timestamp}`;
    const promoCoupon = await prisma.coupon.create({
      data: {
        code: promoCouponCode,
        name: "3 meses por R$ 9,99 (Mensal e Anual)",
        discountType: "FIXED_PRICE",
        discountValue: CouponService.toDecimal(9.99),
        durationMonths: 3,
        customerType: "BOTH",
        billingCycle: "BOTH",
        maxUsesPerWorkspace: 5,
        active: true,
        plans: {
          create: [{ planId: testPlan.id }],
        },
      },
    });
    createdCouponIds.push(promoCoupon.id);

    // Validação via CouponService.validateCouponForTarget (DB)
    const dbValYearly = await CouponService.validateCouponForTarget({
      code: promoCouponCode,
      planId: testPlan.id,
      billingCycle: "YEARLY",
      customerTypeContext: "NEW",
      reqPath: "/test/proportional-yearly",
    });
    assert.equal(dbValYearly.valid, true);
    if (dbValYearly.valid && dbValYearly.pricing) {
      assert.equal(dbValYearly.pricing.originalAmount.toNumber(), 199.9);
      assert.equal(dbValYearly.pricing.discountedAmount.toNumber(), 179.9);
      assert.equal(dbValYearly.pricing.breakdown?.billingCyclesWithDiscount, 1);
      assert.equal(dbValYearly.durationLabel, "3 Primeiros Meses (no 1º Ano)");
    }

    // -------------------------------------------------------------------------
    // CENÁRIO 4: Ciclo de vida Asaas no ANUAL (1ª fatura paga já restaura p/ R$ 199,90)
    // -------------------------------------------------------------------------
    console.log("\n--- Cenário 4: Ciclo de vida Asaas no ANUAL (3 meses -> 1 ciclo anual) ---");

    const wsAnnual = await prisma.workspace.create({
      data: {
        name: `WS Anual Prop ${timestamp}`,
        slug: `ws-anual-prop-${timestamp}`,
      },
    });
    createdWorkspaceIds.push(wsAnnual.id);

    const subAnnual = await prisma.subscription.create({
      data: {
        workspaceId: wsAnnual.id,
        planId: testPlan.id,
        status: "ACTIVE",
        billingCycle: "YEARLY",
        billingMethod: "CREDIT_CARD",
        amount: CouponService.toDecimal(179.9),
        originalPlanAmount: CouponService.toDecimal(199.9),
        discountedAmount: CouponService.toDecimal(179.9),
        discountDurationMonths: 3,
        discountCyclesUsed: 0,
        couponId: promoCoupon.id,
        asaasSubscriptionId: `sub_mock_anual_${timestamp}`,
        providerSubscriptionId: `sub_mock_anual_${timestamp}`,
      },
    });

    const appliedAtAnnual = new Date(Date.now() - 1000);
    const redemptionAnnual = await prisma.couponRedemption.create({
      data: {
        couponId: promoCoupon.id,
        workspaceId: wsAnnual.id,
        planId: testPlan.id,
        subscriptionId: subAnnual.id,
        originalAmount: CouponService.toDecimal(199.9),
        discountedAmount: CouponService.toDecimal(179.9),
        durationMonths: 3,
        cyclesUsed: 0,
        status: "ACTIVE",
        appliedAt: appliedAtAnnual,
      },
    });

    // 4.1 PAYMENT_CREATED (PENDING) não pode restaurar preço
    const invAnnual1 = await prisma.invoice.create({
      data: {
        workspaceId: wsAnnual.id,
        subscriptionId: subAnnual.id,
        provider: "asaas",
        providerPaymentId: `pay_anual_1_${timestamp}`,
        amount: CouponService.toDecimal(179.9),
        billingMethod: "CREDIT_CARD",
        status: "PENDING",
        createdAt: new Date(),
      },
    });

    const pendingEval = await BillingService.evaluateSubscriptionDiscountLifecycle(subAnnual.id, {
      eventType: "PAYMENT_CREATED",
      paymentId: invAnnual1.providerPaymentId,
    });
    assert.equal(pendingEval.transitionedToOriginalPrice, false);
    assert.equal(pendingEval.cyclesUsed, 0);

    // 4.2 PAYMENT_CONFIRMED -> restaura imediatamente para 199.90
    await prisma.invoice.update({
      where: { id: invAnnual1.id },
      data: { status: "CONFIRMED", confirmedAt: new Date() },
    });

    const confirmedEval = await BillingService.evaluateSubscriptionDiscountLifecycle(subAnnual.id, {
      eventType: "PAYMENT_CONFIRMED",
      paymentId: invAnnual1.providerPaymentId,
    });
    assert.equal(confirmedEval.evaluated, true);
    assert.equal(confirmedEval.transitionedToOriginalPrice, true);
    assert.equal(confirmedEval.cyclesUsed, 1);

    const subAnnualAfter = await prisma.subscription.findUnique({ where: { id: subAnnual.id } });
    assert.equal(Number(subAnnualAfter?.amount), 199.9);
    assert.equal(subAnnualAfter?.discountedAmount, null);

    const redemptionAnnualAfter = await prisma.couponRedemption.findUnique({
      where: { id: redemptionAnnual.id },
    });
    assert.equal(redemptionAnnualAfter?.status, "COMPLETED");
    assert.equal(redemptionAnnualAfter?.cyclesUsed, 1);

    const historyAnnual = await prisma.planHistory.findMany({
      where: { workspaceId: wsAnnual.id, eventType: "DISCOUNT_ENDED" },
    });
    assert.equal(historyAnnual.length, 1);
    assert.equal(historyAnnual[0].billingCycle, "YEARLY");
    assert.ok(historyAnnual[0].notes?.includes("1 ciclo anual"));

    // 4.3 PAYMENT_RECEIVED (idempotência — não deve duplicar PlanHistory)
    await prisma.invoice.update({
      where: { id: invAnnual1.id },
      data: { status: "RECEIVED", receivedAt: new Date() },
    });
    const receivedEval = await BillingService.evaluateSubscriptionDiscountLifecycle(subAnnual.id, {
      eventType: "PAYMENT_RECEIVED",
      paymentId: invAnnual1.providerPaymentId,
    });
    assert.equal(receivedEval.transitionedToOriginalPrice, false);
    const historyAnnualAfterReceived = await prisma.planHistory.findMany({
      where: { workspaceId: wsAnnual.id, eventType: "DISCOUNT_ENDED" },
    });
    assert.equal(historyAnnualAfterReceived.length, 1);

    console.log("[C4] PASS — Anual: PENDING manteve R$ 179,90; CONFIRMED restaurou para R$ 199,90; RECEIVED idempotente.");

    // -------------------------------------------------------------------------
    // CENÁRIO 5: Mesmo cupom no MENSAL (faturas 1 e 2 mantêm R$ 9,99; fatura 3 restaura R$ 19,90)
    // -------------------------------------------------------------------------
    console.log("\n--- Cenário 5: Ciclo de vida Asaas no MENSAL (mesmo cupom de 3 meses) ---");

    const wsMonthly = await prisma.workspace.create({
      data: {
        name: `WS Mensal Prop ${timestamp}`,
        slug: `ws-mensal-prop-${timestamp}`,
      },
    });
    createdWorkspaceIds.push(wsMonthly.id);

    const subMonthly = await prisma.subscription.create({
      data: {
        workspaceId: wsMonthly.id,
        planId: testPlan.id,
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        billingMethod: "CREDIT_CARD",
        amount: CouponService.toDecimal(9.99),
        originalPlanAmount: CouponService.toDecimal(19.9),
        discountedAmount: CouponService.toDecimal(9.99),
        discountDurationMonths: 3,
        discountCyclesUsed: 0,
        couponId: promoCoupon.id,
        asaasSubscriptionId: `sub_mock_mensal_${timestamp}`,
        providerSubscriptionId: `sub_mock_mensal_${timestamp}`,
      },
    });

    await prisma.couponRedemption.create({
      data: {
        couponId: promoCoupon.id,
        workspaceId: wsMonthly.id,
        planId: testPlan.id,
        subscriptionId: subMonthly.id,
        originalAmount: CouponService.toDecimal(19.9),
        discountedAmount: CouponService.toDecimal(9.99),
        durationMonths: 3,
        cyclesUsed: 0,
        status: "ACTIVE",
        appliedAt: new Date(Date.now() - 1000),
      },
    });

    for (let i = 1; i <= 3; i++) {
      await prisma.invoice.create({
        data: {
          workspaceId: wsMonthly.id,
          subscriptionId: subMonthly.id,
          provider: "asaas",
          providerPaymentId: `pay_mensal_${i}_${timestamp}`,
          amount: CouponService.toDecimal(9.99),
          billingMethod: "CREDIT_CARD",
          status: "CONFIRMED",
          confirmedAt: new Date(),
        },
      });
      const evalRes = await BillingService.evaluateSubscriptionDiscountLifecycle(subMonthly.id, {
        eventType: "PAYMENT_CONFIRMED",
      });
      if (i < 3) {
        assert.equal(evalRes.transitionedToOriginalPrice, false, `Fatura mensal #${i} não deve restaurar.`);
        assert.equal(evalRes.cyclesUsed, i);
      } else {
        assert.equal(evalRes.transitionedToOriginalPrice, true, "Fatura mensal #3 deve restaurar.");
        assert.equal(evalRes.cyclesUsed, 3);
      }
    }

    const subMonthlyAfter = await prisma.subscription.findUnique({ where: { id: subMonthly.id } });
    assert.equal(Number(subMonthlyAfter?.amount), 19.9);
    assert.equal(subMonthlyAfter?.discountedAmount, null);

    console.log("[C5] PASS — Mensal: faturas 1 e 2 mantiveram R$ 9,99; fatura 3 restaurou para R$ 19,90.");

    // -------------------------------------------------------------------------
    // CENÁRIO 6: Cliente Base com 5 faturas históricas pagas aplicando novo cupom
    // -------------------------------------------------------------------------
    console.log("\n--- Cenário 6: Cliente Base com 5 faturas históricas anteriores a appliedAt ---");

    const wsBase = await prisma.workspace.create({
      data: {
        name: `WS Base Hist ${timestamp}`,
        slug: `ws-base-hist-${timestamp}`,
      },
    });
    createdWorkspaceIds.push(wsBase.id);

    const subBase = await prisma.subscription.create({
      data: {
        workspaceId: wsBase.id,
        planId: testPlan.id,
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        billingMethod: "CREDIT_CARD",
        amount: CouponService.toDecimal(9.99),
        originalPlanAmount: CouponService.toDecimal(19.9),
        discountedAmount: CouponService.toDecimal(9.99),
        discountDurationMonths: 3,
        discountCyclesUsed: 0,
        couponId: promoCoupon.id,
        asaasSubscriptionId: `sub_mock_base_${timestamp}`,
        providerSubscriptionId: `sub_mock_base_${timestamp}`,
      },
    });

    // Cria 5 faturas pagas no passado (antes de appliedAt)
    const pastDate = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30);
    for (let i = 1; i <= 5; i++) {
      await prisma.invoice.create({
        data: {
          workspaceId: wsBase.id,
          subscriptionId: subBase.id,
          provider: "asaas",
          providerPaymentId: `pay_hist_${i}_${timestamp}`,
          amount: CouponService.toDecimal(19.9),
          billingMethod: "CREDIT_CARD",
          status: "RECEIVED",
          confirmedAt: pastDate,
          receivedAt: pastDate,
          createdAt: pastDate,
        },
      });
    }

    // Aplica o novo cupom agora (depois das 5 faturas históricas)
    await prisma.couponRedemption.create({
      data: {
        couponId: promoCoupon.id,
        workspaceId: wsBase.id,
        planId: testPlan.id,
        subscriptionId: subBase.id,
        originalAmount: CouponService.toDecimal(19.9),
        discountedAmount: CouponService.toDecimal(9.99),
        durationMonths: 3,
        cyclesUsed: 0,
        status: "ACTIVE",
        appliedAt: new Date(),
      },
    });

    // Avaliação sem nova fatura paga -> ciclos usados deve permanecer 0!
    const baseEval0 = await BillingService.evaluateSubscriptionDiscountLifecycle(subBase.id, {
      eventType: "GATEWAY_SYNC",
    });
    assert.equal(baseEval0.cyclesUsed, 0, "Faturas anteriores a appliedAt não podem ser contadas.");
    assert.equal(baseEval0.transitionedToOriginalPrice, false);

    // Paga a 1ª fatura pós-aplicação -> ciclos usados deve ir para 1 (e não 6!)
    await prisma.invoice.create({
      data: {
        workspaceId: wsBase.id,
        subscriptionId: subBase.id,
        provider: "asaas",
        providerPaymentId: `pay_base_new_1_${timestamp}`,
        amount: CouponService.toDecimal(9.99),
        billingMethod: "CREDIT_CARD",
        status: "CONFIRMED",
        confirmedAt: new Date(Date.now() + 1000),
      },
    });

    const baseEval1 = await BillingService.evaluateSubscriptionDiscountLifecycle(subBase.id, {
      eventType: "PAYMENT_CONFIRMED",
    });
    assert.equal(baseEval1.cyclesUsed, 1);
    assert.equal(baseEval1.transitionedToOriginalPrice, false);

    console.log("[C6] PASS — Faturas históricas anteriores a appliedAt ignoradas corretamente.");

    console.log("\n✅ TODOS OS 6 CENÁRIOS DE CUPONS PROPORCIONAIS E CICLOS ASAAS PASSARAM!");
  } finally {
    console.log("\nExecutando limpeza dos registros de teste...");
    if (createdWorkspaceIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { workspaceId: { in: createdWorkspaceIds } } });
      await prisma.planHistory.deleteMany({ where: { workspaceId: { in: createdWorkspaceIds } } });
      await prisma.couponRedemption.deleteMany({ where: { workspaceId: { in: createdWorkspaceIds } } });
      await prisma.subscription.deleteMany({ where: { workspaceId: { in: createdWorkspaceIds } } });
      await prisma.workspace.deleteMany({ where: { id: { in: createdWorkspaceIds } } });
    }
    if (createdCouponIds.length > 0) {
      await prisma.couponPlan.deleteMany({ where: { couponId: { in: createdCouponIds } } });
      await prisma.coupon.deleteMany({ where: { id: { in: createdCouponIds } } });
    }
    if (createdPlanIds.length > 0) {
      await prisma.plan.deleteMany({ where: { id: { in: createdPlanIds } } });
    }
    await prisma.systemErrorLog.deleteMany({
      where: { path: { startsWith: "/test/proportional-" } },
    });
    await prisma.$disconnect();
    console.log("Limpeza concluída.");
  }
}

runTests().catch((err) => {
  console.error("❌ Falha nos testes E2E de cupons proporcionais:", err);
  process.exit(1);
});

