export type CouponDiscountTypeLike = "PERCENTAGE" | "FIXED_DISCOUNT" | "FIXED_PRICE";
export type CouponBillingCycleLike = "MONTHLY" | "YEARLY";
export type CouponCycleScopeLike = "MONTHLY" | "YEARLY" | "BOTH";

export interface CouponCyclePricingBreakdown {
  originalAmount: number;
  discountedAmount: number;
  discountSaved: number;
  billingCycle: CouponBillingCycleLike;
  durationMonths: number;
  billingCyclesWithDiscount: number;
  promoMonthsInCycle: number;
  regularMonthsInCycle: number;
  promoMonthlyAmount: number;
  regularMonthlyAmount: number;
  effectiveMonthlyAmount: number;
}

export interface CalculateCouponPricingForCycleParams {
  monthlyPrice: number;
  annualDiscountPercent: number;
  billingCycle: CouponBillingCycleLike;
  discountType: CouponDiscountTypeLike;
  discountValue: number;
  durationMonths: number;
}

/**
 * Arredondamento monetário ROUND_HALF_UP para 2 casas decimais.
 * Usa tolerância relativa ao valor em centavos para evitar artefatos IEEE-754
 * (ex.: 29.97 + 149.925 = 179.895 -> 179.90, consistente com Prisma.Decimal).
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Valor monetário inválido: ${value}`);
  }
  const scaled = Math.abs(value) * 100;
  const rounded = Math.floor(scaled + 0.5 + Math.max(Number.EPSILON, scaled * 1e-12)) / 100;
  return value < 0 ? -rounded : rounded;
}

function formatBRLPlain(value: number): string {
  return roundCurrency(value).toFixed(2).replace(".", ",");
}

/**
 * Calcula o preço anual cheio a partir do preço mensal e do percentual de desconto anual.
 */
export function calculateAnnualPriceNumber(
  monthlyPrice: number,
  annualDiscountPercent: number
): number {
  if (!Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
    return 0;
  }
  const discountPct = Number.isFinite(annualDiscountPercent) ? annualDiscountPercent : 0;
  return roundCurrency(monthlyPrice * 12 * (1 - discountPct / 100));
}

/**
 * Retorna quantas faturas/ciclos do gateway (Asaas) recebem desconto.
 * - durationMonths <= 0 -> 0 (permanente / vitalício)
 * - MONTHLY -> durationMonths faturas mensais
 * - YEARLY -> ceil(durationMonths / 12) faturas anuais (1 para 1..12 meses; 2 para 24 meses)
 */
export function getDiscountBillingCycles(
  durationMonths: number,
  billingCycle: CouponBillingCycleLike
): number {
  if (durationMonths <= 0) {
    return 0;
  }
  if (billingCycle === "YEARLY") {
    return Math.max(1, Math.ceil(durationMonths / 12));
  }
  return Math.floor(durationMonths);
}

/**
 * Valida se durationMonths é compatível com o escopo de ciclo do cupom.
 */
export function validateDurationForCycle(
  durationMonths: number,
  billingCycle: CouponCycleScopeLike
): { valid: boolean; error?: string } {
  if (!Number.isInteger(durationMonths) || durationMonths < 0) {
    return {
      valid: false,
      error: "O tempo de desconto deve ser um número inteiro igual ou superior a 0 (0 = Para Sempre).",
    };
  }

  if ((billingCycle === "YEARLY" || billingCycle === "BOTH") && durationMonths > 12 && durationMonths % 12 !== 0) {
    return {
      valid: false,
      error:
        "Para cupons válidos no plano Anual, não são permitidos períodos quebrados acima de 12 meses (como 13, 14, 25, 26...), pois a cobrança anual fecha ciclos de 12 meses. Informe 0 (para sempre), de 1 a 12 meses (1º ano), múltiplos de 12 (24, 36...), ou altere o Modo de Pagamento para Apenas Mensal.",
    };
  }

  return { valid: true };
}

/**
 * Calcula a precificação completa de um cupom considerando o ciclo (MONTHLY ou YEARLY)
 * e aplicando prorrateio proporcional dos N meses promocionais dentro da anuidade (Opção A).
 */
export function calculateCouponPricingForCycle(
  params: CalculateCouponPricingForCycleParams
): CouponCyclePricingBreakdown {
  const { billingCycle, discountType, durationMonths } = params;
  const monthlyPrice = Number(params.monthlyPrice);
  const annualDiscountPercent = Number(params.annualDiscountPercent || 0);
  const discountValue = Number(params.discountValue);

  if (!Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
    throw new Error("O preço base do plano deve ser maior que zero para aplicar cupom.");
  }

  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error("O valor do desconto deve ser maior que zero.");
  }

  const durationCheck = validateDurationForCycle(durationMonths, billingCycle);
  if (!durationCheck.valid) {
    throw new Error(durationCheck.error || "Duração do cupom inválida para o ciclo selecionado.");
  }

  if (discountType === "PERCENTAGE" && (discountValue <= 0 || discountValue >= 100)) {
    throw new Error("Percentual de desconto deve ser maior que 0% e menor que 100%.");
  }

  const billingCyclesWithDiscount = getDiscountBillingCycles(durationMonths, billingCycle);

  if (billingCycle === "MONTHLY") {
    const originalAmount = roundCurrency(monthlyPrice);
    let discountedAmount: number;

    switch (discountType) {
      case "PERCENTAGE":
        discountedAmount = roundCurrency(originalAmount * ((100 - discountValue) / 100));
        break;
      case "FIXED_DISCOUNT":
        discountedAmount = roundCurrency(originalAmount - discountValue);
        break;
      case "FIXED_PRICE":
        discountedAmount = roundCurrency(discountValue);
        break;
      default:
        throw new Error(`Tipo de desconto não suportado: ${discountType}`);
    }

    if (discountedAmount >= originalAmount) {
      throw new Error(
        `O valor com desconto (R$ ${discountedAmount.toFixed(2)}) não pode ser maior ou igual ao valor original (R$ ${originalAmount.toFixed(2)}).`
      );
    }

    if (discountedAmount < 5.0) {
      throw new Error(
        `O valor final da cobrança (R$ ${discountedAmount.toFixed(2)}) é inferior ao valor mínimo permitido de R$ 5,00.`
      );
    }

    const discountSaved = roundCurrency(originalAmount - discountedAmount);

    return {
      originalAmount,
      discountedAmount,
      discountSaved,
      billingCycle: "MONTHLY",
      durationMonths,
      billingCyclesWithDiscount,
      promoMonthsInCycle: durationMonths === 0 ? 1 : durationMonths,
      regularMonthsInCycle: 0,
      promoMonthlyAmount: discountedAmount,
      regularMonthlyAmount: originalAmount,
      effectiveMonthlyAmount: discountedAmount,
    };
  }

  // Ciclo YEARLY (Opção A: prorrateio proporcional dentro da anuidade)
  const annualPrice = calculateAnnualPriceNumber(monthlyPrice, annualDiscountPercent);
  const annualMonthlyRateExact = annualPrice / 12;
  const regularMonthlyAmount = roundCurrency(annualMonthlyRateExact);

  const promoMonthsInCycle = durationMonths === 0 ? 12 : Math.min(durationMonths, 12);
  const regularMonthsInCycle = 12 - promoMonthsInCycle;

  let discountedAmount: number;
  let promoMonthlyAmount: number;

  switch (discountType) {
    case "FIXED_PRICE": {
      if (discountValue >= annualMonthlyRateExact) {
        throw new Error(
          `O preço promocional mensal (R$ ${formatBRLPlain(discountValue)}) deve ser menor que o valor mensal equivalente do plano anual (R$ ${formatBRLPlain(annualMonthlyRateExact)}/mês).`
        );
      }
      promoMonthlyAmount = roundCurrency(discountValue);
      discountedAmount = roundCurrency(
        promoMonthsInCycle * discountValue + (annualPrice * regularMonthsInCycle) / 12
      );
      break;
    }
    case "PERCENTAGE": {
      promoMonthlyAmount = roundCurrency(annualMonthlyRateExact * ((100 - discountValue) / 100));
      discountedAmount = roundCurrency(
        annualPrice * (1 - (promoMonthsInCycle / 12) * (discountValue / 100))
      );
      break;
    }
    case "FIXED_DISCOUNT": {
      promoMonthlyAmount = Math.max(0, roundCurrency(annualMonthlyRateExact - discountValue));
      discountedAmount = roundCurrency(annualPrice - promoMonthsInCycle * discountValue);
      break;
    }
    default:
      throw new Error(`Tipo de desconto não suportado: ${discountType}`);
  }

  if (discountedAmount >= annualPrice) {
    throw new Error(
      `O valor com desconto (R$ ${discountedAmount.toFixed(2)}) não pode ser maior ou igual ao valor original (R$ ${annualPrice.toFixed(2)}).`
    );
  }

  if (discountedAmount < 5.0) {
    throw new Error(
      `O valor final da cobrança (R$ ${discountedAmount.toFixed(2)}) é inferior ao valor mínimo permitido de R$ 5,00.`
    );
  }

  const discountSaved = roundCurrency(annualPrice - discountedAmount);
  const effectiveMonthlyAmount = roundCurrency(discountedAmount / 12);

  return {
    originalAmount: annualPrice,
    discountedAmount,
    discountSaved,
    billingCycle: "YEARLY",
    durationMonths,
    billingCyclesWithDiscount,
    promoMonthsInCycle,
    regularMonthsInCycle,
    promoMonthlyAmount,
    regularMonthlyAmount,
    effectiveMonthlyAmount,
  };
}

/**
 * Formata o rótulo de duração do cupom para exibição ao usuário e logs.
 */
export function formatCouponDurationLabel(
  durationMonths: number,
  billingCycle?: "MONTHLY" | "YEARLY" | "BOTH" | null
): string {
  if (durationMonths === 0) {
    return "Para Sempre";
  }

  if (billingCycle === "YEARLY") {
    if (durationMonths === 1) {
      return "1º Mês (no 1º Ano)";
    }
    if (durationMonths > 1 && durationMonths < 12) {
      return `${durationMonths} Primeiros Meses (no 1º Ano)`;
    }
    if (durationMonths === 12) {
      return "1º Ano (12 Meses)";
    }
    const years = Math.max(1, Math.ceil(durationMonths / 12));
    return `${years} Primeiros Anos (${durationMonths} Meses)`;
  }

  if (durationMonths === 1) {
    return "Primeiro Mês";
  }
  return `${durationMonths} Primeiros Meses`;
}

/**
 * Formata o texto resumo amigável de precificação do cupom com base no breakdown.
 */
export function formatCouponPricingSummary(breakdown: CouponCyclePricingBreakdown): string {
  const disc = formatBRLPlain(breakdown.discountedAmount);
  const orig = formatBRLPlain(breakdown.originalAmount);
  const saved = formatBRLPlain(breakdown.discountSaved);
  const eff = formatBRLPlain(breakdown.effectiveMonthlyAmount);
  const promoMo = formatBRLPlain(breakdown.promoMonthlyAmount);
  const regMo = formatBRLPlain(breakdown.regularMonthlyAmount);
  const promoM = breakdown.promoMonthsInCycle;
  const regM = breakdown.regularMonthsInCycle;

  if (breakdown.billingCycle === "YEARLY") {
    if (breakdown.durationMonths === 0) {
      return `R$ ${disc}/ano (equivale a R$ ${eff}/mês) permanente — economia de R$ ${saved}/ano`;
    }
    if (breakdown.durationMonths >= 1 && breakdown.durationMonths < 12) {
      const promoLabel = promoM === 1 ? "mês" : "meses";
      const regLabel = regM === 1 ? "mês" : "meses";
      return `R$ ${disc} no 1º ano (${promoM} ${promoLabel} por R$ ${promoMo} + ${regM} ${regLabel} a R$ ${regMo} • equiv. R$ ${eff}/mês; renovação R$ ${orig}/ano)`;
    }
    if (breakdown.durationMonths === 12) {
      return `R$ ${disc} no 1º ano (12 meses por R$ ${eff}/mês; renovação R$ ${orig}/ano)`;
    }
    return `R$ ${disc}/ano nos ${breakdown.billingCyclesWithDiscount} primeiros anos (equivale a R$ ${eff}/mês; depois R$ ${orig}/ano)`;
  }

  if (breakdown.durationMonths === 0) {
    return `R$ ${disc}/mês permanente (economia de R$ ${saved}/mês)`;
  }
  if (breakdown.durationMonths === 1) {
    return `R$ ${disc} no primeiro mês (depois R$ ${orig}/mês)`;
  }
  return `R$ ${disc}/mês nos ${breakdown.durationMonths} primeiros meses (depois R$ ${orig}/mês)`;
}

