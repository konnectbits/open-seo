export type BitseoPlanId = "free" | "starter" | "pro" | "agency";

export interface NairaPlanDefinition {
  id: BitseoPlanId;
  name: string;
  priceNgn: number;
  priceKobo: number;
  monthlyCredits: number;
  maxKeywordsPerTracker: number;
  maxAuditPages: number;
  maxConcurrentAudits: number;
  dailySpendCapUsd: number;
  isPaid: boolean;
}

export interface NairaTopUpPack {
  id: string;
  priceNgn: number;
  priceKobo: number;
  credits: number;
}

export const BITSEO_NAIRA_PLANS: Readonly<
  Record<BitseoPlanId, NairaPlanDefinition>
> = {
  free: {
    id: "free",
    name: "Free",
    priceNgn: 0,
    priceKobo: 0,
    monthlyCredits: 500,
    maxKeywordsPerTracker: 100,
    maxAuditPages: 25,
    maxConcurrentAudits: 2,
    dailySpendCapUsd: 0.5,
    isPaid: false,
  },
  starter: {
    id: "starter",
    name: "Starter",
    priceNgn: 20_000,
    priceKobo: 2_000_000,
    monthlyCredits: 10_000,
    maxKeywordsPerTracker: 1_000,
    maxAuditPages: 10_000,
    maxConcurrentAudits: 5,
    dailySpendCapUsd: 25,
    isPaid: true,
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceNgn: 55_000,
    priceKobo: 5_500_000,
    monthlyCredits: 30_000,
    maxKeywordsPerTracker: 2_500,
    maxAuditPages: 10_000,
    maxConcurrentAudits: 10,
    dailySpendCapUsd: 60,
    isPaid: true,
  },
  agency: {
    id: "agency",
    name: "Agency",
    priceNgn: 165_000,
    priceKobo: 16_500_000,
    monthlyCredits: 100_000,
    maxKeywordsPerTracker: 5_000,
    maxAuditPages: 10_000,
    maxConcurrentAudits: 20,
    dailySpendCapUsd: 150,
    isPaid: true,
  },
};

export const BITSEO_NAIRA_TOPUPS: readonly NairaTopUpPack[] = [
  { id: "topup_15k", priceNgn: 15_000, priceKobo: 1_500_000, credits: 7_500 },
  { id: "topup_30k", priceNgn: 30_000, priceKobo: 3_000_000, credits: 15_000 },
  { id: "topup_75k", priceNgn: 75_000, priceKobo: 7_500_000, credits: 40_000 },
  {
    id: "topup_150k",
    priceNgn: 150_000,
    priceKobo: 15_000_000,
    credits: 85_000,
  },
];

export function getNairaPlan(planId: string): NairaPlanDefinition {
  if (
    planId === "starter" ||
    planId === "pro" ||
    planId === "agency" ||
    planId === "free"
  ) {
    return BITSEO_NAIRA_PLANS[planId];
  }
  return BITSEO_NAIRA_PLANS.free;
}

/**
 * Paystack Nigeria local NGN transaction fee:
 * 1.5% + ₦100 (₦100 flat fee waived below ₦2,500), capped at ₦2,000.
 */
export function calculatePaystackFeeKobo(amountKobo: number): number {
  if (amountKobo <= 0) return 0;
  const percentFee = Math.round(amountKobo * 0.015);
  const flatFee = amountKobo < 250_000 ? 0 : 10_000;
  return Math.min(200_000, percentFee + flatFee);
}

/**
 * Worst-case gross margin at 100% credit utilization (1,000 credits = $1 retail
 * at 1.28x markup -> $0.78125 raw provider USD cost per 1,000 credits).
 */
export function calculatePlanMarginNgn(
  plan: NairaPlanDefinition,
  ngnPerUsd: number,
): {
  feeNgn: number;
  netRevenueNgn: number;
  maxProviderCostNgn: number;
  grossMarginNgn: number;
  grossMarginPct: number;
} {
  const feeNgn = calculatePaystackFeeKobo(plan.priceKobo) / 100;
  const netRevenueNgn = plan.priceNgn - feeNgn;
  const maxRawUsd = plan.monthlyCredits / 1000 / 1.28;
  const maxProviderCostNgn = Math.round(maxRawUsd * ngnPerUsd);
  const grossMarginNgn = Math.round(netRevenueNgn - maxProviderCostNgn);
  const grossMarginPct =
    netRevenueNgn > 0
      ? Math.round((grossMarginNgn / netRevenueNgn) * 1000) / 10
      : 0;
  return {
    feeNgn,
    netRevenueNgn,
    maxProviderCostNgn,
    grossMarginNgn,
    grossMarginPct,
  };
}
