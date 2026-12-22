import { useQuery } from "@tanstack/react-query";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import { BRAND } from "@/shared/brand";
import {
  getDefaultNairaCatalog,
  PLAN_FEATURE_LABELS,
  type NairaPlanCatalog,
} from "@/shared/plan-catalog-schema";

export function formatNgn(amountNgn: number): string {
  return `₦${amountNgn.toLocaleString("en-NG")}`;
}

interface NairaPlansSectionProps {
  currentPlanId?: string;
  canManageBilling: boolean;
  onSelectPlan?: (planId: string) => void;
  onSelectTopUp?: (topUpId: string) => void;
}

async function fetchLiveNairaCatalog(): Promise<NairaPlanCatalog> {
  const response = await fetch("/api/billing/plans", {
    credentials: "include",
  });
  if (!response.ok) return getDefaultNairaCatalog();
  const data: NairaPlanCatalog = await response.json();
  return Array.isArray(data.plans) && data.plans.length > 0
    ? data
    : getDefaultNairaCatalog();
}

/**
 * Naira-first subscription tiers and Paystack top-up packs.
 * Reads live plans & prices configured by the platform admin in /admin.
 */
export function NairaPlansSection({
  currentPlanId = "free",
  canManageBilling,
  onSelectPlan,
  onSelectTopUp,
}: NairaPlansSectionProps) {
  const { data: catalog } = useQuery({
    queryKey: ["billing", "naira-plans-catalog"],
    queryFn: fetchLiveNairaCatalog,
    initialData: getDefaultNairaCatalog,
    staleTime: 60_000,
  });

  const activePlans = catalog.plans.filter((plan) => plan.active);

  return (
    <Section
      title={`${BRAND.name} Naira Plans (${BRAND.paymentProcessor})`}
      description={`Pay in Nigerian Naira via ${BRAND.paymentProcessor}. Monthly credits reset each billing cycle; purchased top-up credits never expire.`}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {activePlans.map((plan) => {
          const isCurrent = currentPlanId === plan.id;
          const isFeatured = Boolean(plan.badge);
          const isPaid = plan.priceNgn > 0;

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
                  {plan.badge ? (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      {plan.badge}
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
                    <dt>Projects</dt>
                    <dd className="font-medium text-foreground">
                      {plan.maxProjects.toLocaleString("en-NG")}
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

                {plan.features.length > 0 && (
                  <ul className="space-y-1 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    {plan.features.map((feature) => (
                      <li key={feature}>• {PLAN_FEATURE_LABELS[feature]}</li>
                    ))}
                  </ul>
                )}
              </div>

              <Btn
                variant={isFeatured && !isCurrent ? "primary" : "secondary"}
                disabled={isCurrent || !canManageBilling || !isPaid}
                onClick={() => onSelectPlan?.(plan.id)}
              >
                {isCurrent
                  ? "Current plan"
                  : !isPaid
                    ? "Included free"
                    : canManageBilling
                      ? `Choose ${plan.name}`
                      : "Owner required"}
              </Btn>
            </Panel>
          );
        })}
      </div>

      {catalog.topups.length > 0 && (
        <Panel className="mt-4 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                One-off Naira Credit Top-Ups
              </h3>
              <p className="text-xs text-muted-foreground">
                Available on paid plans. Credits roll over indefinitely.
              </p>
            </div>
            <span className="text-xs text-muted-foreground">
              Secured by {BRAND.paymentProcessor}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.topups.map((pack) => (
              <div
                key={pack.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3.5 py-2.5 tabular-nums"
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
      )}
    </Section>
  );
}
