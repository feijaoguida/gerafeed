import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { CouponService } from "@/lib/coupons";
import { calculateAnnualPlanPrice } from "@/lib/pricing";

async function main() {
  console.log("=== Phase 43 E2E: Landing Annual Pricing & Cycle-Restricted Coupons ===");

  // 1. Buscar um plano pago ativo no banco
  const paidPlan = await prisma.plan.findFirst({
    where: {
      active: true,
      monthlyPrice: { gt: 0 },
    },
    orderBy: { monthlyPrice: "asc" },
  });

  assert.ok(paidPlan, "Deve existir ao menos um plano pago ativo no banco de dados.");
  const monthlyPrice = Number(paidPlan.monthlyPrice);
  const annualDiscountPercent = Number(paidPlan.annualDiscountPercent);
  const expectedAnnualPrice = calculateAnnualPlanPrice(monthlyPrice, annualDiscountPercent).toNumber();

  console.log(
    `[Setup] Plano selecionado: ${paidPlan.name} (${paidPlan.slug}) — Mensal: R$ ${monthlyPrice.toFixed(2)}, Desconto Anual: ${annualDiscountPercent}%, Anual: R$ ${expectedAnnualPrice.toFixed(2)}`
  );

  const suffix = Date.now().toString().slice(-6);
  const yearlyCode = `P43ANUAL${suffix}`;
  const monthlyCode = `P43MENSAL${suffix}`;
  const bothCode = `P43AMBOS${suffix}`;
  const createdIds: string[] = [];

  try {
    // Cenário 1: Criar cupons YEARLY, MONTHLY e BOTH
    const [yearlyCoupon, monthlyCoupon, bothCoupon] = await Promise.all([
      prisma.coupon.create({
        data: {
          code: yearlyCode,
          name: "Cupom Exclusivo Anual E2E",
          discountType: "PERCENTAGE",
          discountValue: 10,
          durationMonths: 12,
          customerType: "BOTH",
          billingCycle: "YEARLY",
          active: true,
          plans: { create: [{ planId: paidPlan.id }] },
        },
      }),
      prisma.coupon.create({
        data: {
          code: monthlyCode,
          name: "Cupom Exclusivo Mensal E2E",
          discountType: "PERCENTAGE",
          discountValue: 15,
          durationMonths: 3,
          customerType: "BOTH",
          billingCycle: "MONTHLY",
          active: true,
          plans: { create: [{ planId: paidPlan.id }] },
        },
      }),
      prisma.coupon.create({
        data: {
          code: bothCode,
          name: "Cupom Ambos Ciclos E2E",
          discountType: "PERCENTAGE",
          discountValue: 20,
          durationMonths: 0,
          customerType: "BOTH",
          billingCycle: "BOTH",
          active: true,
          plans: { create: [{ planId: paidPlan.id }] },
        },
      }),
    ]);

    createdIds.push(yearlyCoupon.id, monthlyCoupon.id, bothCoupon.id);
    console.log("[Cenário 1] PASS — Cupons YEARLY, MONTHLY e BOTH criados no banco.");

    // Cenário 2: Cupom exclusivo YEARLY rejeitado em MONTHLY e aceito em YEARLY
    const yearlyOnMonthly = await CouponService.validateCouponForTarget({
      code: yearlyCode,
      planId: paidPlan.id,
      billingCycle: "MONTHLY",
      customerTypeContext: "NEW",
      reqPath: "/test/phase43",
    });

    assert.equal(yearlyOnMonthly.valid, false, "Cupom YEARLY não pode ser aceito no ciclo MONTHLY.");
    if (!yearlyOnMonthly.valid) {
      assert.equal(yearlyOnMonthly.code, "YEARLY_CYCLE_ONLY");
    }

    const errorLogEntry = await prisma.systemErrorLog.findFirst({
      where: {
        module: "BILLING",
        path: "/test/phase43",
        errorMessage: { contains: yearlyCode },
      },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(errorLogEntry, "Rejeição por ciclo incompatível deve gravar log em SystemErrorLog.");

    const yearlyOnYearly = await CouponService.validateCouponForTarget({
      code: yearlyCode,
      planId: paidPlan.id,
      billingCycle: "YEARLY",
      customerTypeContext: "NEW",
      reqPath: "/test/phase43",
    });

    assert.equal(yearlyOnYearly.valid, true, "Cupom YEARLY deve ser aceito no ciclo YEARLY.");
    if (yearlyOnYearly.valid) {
      assert.equal(yearlyOnYearly.coupon.billingCycle, "YEARLY");
      assert.ok(yearlyOnYearly.pricing, "Precificação deve estar presente.");
      assert.equal(
        yearlyOnYearly.pricing.originalAmount.toNumber(),
        expectedAnnualPrice,
        "OriginalAmount no ciclo YEARLY deve ser o preço anual calculado."
      );
      const expectedDiscounted = CouponService.calculateCouponPricing(
        expectedAnnualPrice,
        "PERCENTAGE",
        10
      ).discountedAmount.toNumber();
      assert.equal(
        yearlyOnYearly.pricing.discountedAmount.toNumber(),
        expectedDiscounted,
        "Desconto de 10% deve incidir sobre o preço anual."
      );
      assert.equal(yearlyOnYearly.durationLabel, "1º Ano (12 Meses)");
    }
    console.log("[Cenário 2] PASS — Cupom exclusivo Anual rejeitado no Mensal (com SystemErrorLog) e aprovado no Anual com cálculo anual exato.");

    // Cenário 3: Cupom exclusivo MONTHLY rejeitado em YEARLY e aceito em MONTHLY
    const monthlyOnYearly = await CouponService.validateCouponForTarget({
      code: monthlyCode,
      planId: paidPlan.id,
      billingCycle: "YEARLY",
      customerTypeContext: "BASE",
      reqPath: "/test/phase43",
    });

    assert.equal(monthlyOnYearly.valid, false, "Cupom MONTHLY não pode ser aceito no ciclo YEARLY.");
    if (!monthlyOnYearly.valid) {
      assert.equal(monthlyOnYearly.code, "MONTHLY_CYCLE_ONLY");
    }

    const monthlyOnMonthly = await CouponService.validateCouponForTarget({
      code: monthlyCode,
      planId: paidPlan.id,
      billingCycle: "MONTHLY",
      customerTypeContext: "BASE",
      reqPath: "/test/phase43",
    });

    assert.equal(monthlyOnMonthly.valid, true, "Cupom MONTHLY deve ser aceito no ciclo MONTHLY.");
    if (monthlyOnMonthly.valid && monthlyOnMonthly.pricing) {
      assert.equal(monthlyOnMonthly.pricing.originalAmount.toNumber(), monthlyPrice);
      const expectedDiscounted = CouponService.calculateCouponPricing(
        monthlyPrice,
        "PERCENTAGE",
        15
      ).discountedAmount.toNumber();
      assert.equal(monthlyOnMonthly.pricing.discountedAmount.toNumber(), expectedDiscounted);
    }
    console.log("[Cenário 3] PASS — Cupom exclusivo Mensal rejeitado no Anual e aprovado no Mensal.");

    // Cenário 4: Cupom BOTH aceito em ambos os ciclos com bases distintas
    const bothOnMonthly = await CouponService.validateCouponForTarget({
      code: bothCode,
      planId: paidPlan.id,
      billingCycle: "MONTHLY",
      customerTypeContext: "NEW",
    });
    const bothOnYearly = await CouponService.validateCouponForTarget({
      code: bothCode,
      planId: paidPlan.id,
      billingCycle: "YEARLY",
      customerTypeContext: "NEW",
    });

    assert.equal(bothOnMonthly.valid, true);
    assert.equal(bothOnYearly.valid, true);
    if (bothOnMonthly.valid && bothOnMonthly.pricing && bothOnYearly.valid && bothOnYearly.pricing) {
      assert.equal(bothOnMonthly.pricing.originalAmount.toNumber(), monthlyPrice);
      assert.equal(bothOnYearly.pricing.originalAmount.toNumber(), expectedAnnualPrice);
    }
    console.log("[Cenário 4] PASS — Cupom Ambos aceito no Mensal e no Anual com bases corretas.");

    // Cenário 5: Verificação estática das telas PricingCarousel, UpgradePage e CouponManager
    const pricingCarouselSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/landing/pricing-carousel.tsx"),
      "utf-8"
    );
    assert.ok(pricingCarouselSrc.includes('role="tablist"'), "PricingCarousel deve ter abas Mensal/Anual.");
    assert.ok(pricingCarouselSrc.includes("Equivale a"), "PricingCarousel deve exibir o valor mensal equivalente no Anual.");
    assert.ok(pricingCarouselSrc.includes("cycle=${cycleParam}"), "PricingCarousel deve enviar cycle=yearly/monthly ao /register.");

    const upgradePageSrc = fs.readFileSync(
      path.join(process.cwd(), "src/app/(app)/settings/billing/upgrade/page.tsx"),
      "utf-8"
    );
    assert.ok(upgradePageSrc.includes("Equivale a"), "UpgradePage deve exibir o valor mensal equivalente no Anual.");
    assert.ok(upgradePageSrc.includes("handleCycleChange"), "UpgradePage deve sincronizar cupom ao trocar de ciclo.");

    const couponManagerSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/backoffice/coupon-manager.tsx"),
      "utf-8"
    );
    assert.ok(couponManagerSrc.includes("Modo de Pagamento (Ciclo)"), "CouponManager deve ter seletor de ciclo.");
    assert.ok(couponManagerSrc.includes("Apenas Anual"), "CouponManager deve oferecer opção Apenas Anual.");
    console.log("[Cenário 5] PASS — Verificação estática de UI (PricingCarousel, UpgradePage e CouponManager) aprovada.");

    console.log("\n✅ TODOS OS 5 CENÁRIOS DA PHASE 43 FORAM APROVADOS COM SUCESSO!");
  } finally {
    if (createdIds.length > 0) {
      await prisma.coupon.deleteMany({
        where: { id: { in: createdIds } },
      });
    }
    await prisma.systemErrorLog.deleteMany({
      where: { path: "/test/phase43" },
    });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("❌ Falha nos testes E2E da Phase 43:", err);
  process.exit(1);
});
