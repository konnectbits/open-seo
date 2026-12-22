import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import { BRAND } from "@/shared/brand";
import {
  BITSEO_NAIRA_PLANS,
  BITSEO_NAIRA_TOPUPS,
  type BitseoPlanId,
} from "@/shared/naira-plans";

export function formatNgn(amountNgn: number): string {
  return `₦${amountNgn.toLocaleString("en-NG")}`;
}

interface NairaPlansSectionProps {
  currentPlanId?: string;
  canManageBilling: boolean;
  onSelectPlan?: (planId: BitseoPlanId) => void;
  onSelectTopUp?: (topUpId: string) => void;
}

const ORDERED_PLANS: readonly BitseoPlanId[] = [
  "free",
  "starter",
  "pro",
  "agency",
];

/**
 * Naira-first subscription tiers and Paystack top-up packs.
 * Follows Optic principles: one surface per level, tabular-nums, one primary CTA.
 */
export function NairaPlansSection({
  currentPlanId = "free",
  canManageBilling,
  onSelectPlan,
  onSelectTopUp,
}: NairaPlansSectionProps) {
  return (
    <Section
      title={`${BRAND.name} Naira Plans (${BRAND.paymentProcessor})`}
      description={`Pay in Nigerian Naira via ${BRAND.paymentProcessor}. Monthly credits reset each billing cycle; purchased top-up credits never expire.`}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ORDERED_PLANS.map((planId) => {
          const plan = BITSEO_NAIRA_PLANS[planId];
          const isCurrent = currentPlanId === plan.id;
          const isFeatured = plan.id === "pro";

          return (
            <Panel
              key={plan.id}
              className={`flex flex-col justify-between gap-4 p-5 ${
                isFeatured ? "ring-1 ring-emerald-500/50" : ""
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                    {plan.name}
                  </h3>
                  {isFeatured ? (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      Recommended
                    </span>
                  ) : isCurrent ? (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      Current
                    </span>
                  ) : null}
                </div>

                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="text-2xl font-semibold tracking-[-0.03em] text-foreground">
                    {formatNgn(plan.priceNgn)}
                  </span>
                  <span className="text-xs text-muted-foreground">/mo</span>
                </div>

                <dl className="space-y-1.5 border-t border-border/60 pt-3 text-xs text-muted-foreground tabular-nums">
                  <div className="flex justify-between gap-2">
                    <dt>Monthly credits</dt>
                    <dd className="font-medium text-foreground">
                      {plan.monthlyCredits.toLocaleString("en-NG")}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Keywords / tracker</dt>
                    <dd className="font-medium text-foreground">
                      {plan.maxKeywordsPerTracker.toLocaleString("en-NG")}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Audit crawl cap</dt>
                    <dd className="font-medium text-foreground">
                      {plan.maxAuditPages.toLocaleString("en-NG")} pages
                    </dd>
                  </div>
                </dl>
              </div>

              <Btn
                variant={isFeatured && !isCurrent ? "primary" : "secondary"}
                disabled={isCurrent || !canManageBilling || !plan.isPaid}
                onClick={() => onSelectPlan?.(plan.id)}
              >
                {isCurrent
                  ? "Current plan"
                  : !plan.isPaid
                    ? "Included free"
                    : canManageBilling
                      ? `Choose ${plan.name}`
                      : "Owner required"}
              </Btn>
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              One-off Naira Credit Top-Ups
            </h3>
            <p className="text-xs text-muted-foreground">
              Available on Starter, Pro, and Agency plans. Credits roll over
              indefinitely.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            Secured by {BRAND.paymentProcessor}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BITSEO_NAIRA_TOPUPS.map((pack) => (
            <div
              key={pack.id}
              className="flex items-center justify-between gap-3 rounded-md border border-border/70 px-3.5 py-2.5 tabular-nums"
            >
              <div>
                <div className="text-sm font-semibold text-foreground">
                  {formatNgn(pack.priceNgn)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {pack.credits.toLocaleString("en-NG")} credits
                </div>
              </div>
              <Btn
                size="sm"
                variant="secondary"
                disabled={!canManageBilling || currentPlanId === "free"}
                onClick={() => onSelectTopUp?.(pack.id)}
              >
                Buy
              </Btn>
            </div>
          ))}
        </div>
      </Panel>
    </Section>
  );
}
