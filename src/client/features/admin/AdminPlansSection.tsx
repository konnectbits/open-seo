import { useEffect, useState } from "react";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import {
  PLAN_FEATURE_KEYS,
  PLAN_FEATURE_LABELS,
  type CatalogPlan,
  type CatalogTopUp,
  type NairaPlanCatalog,
  type PlanFeatureKey,
} from "@/shared/plan-catalog-schema";

import { TopUpPacksEditor } from "./AdminTopUpsEditor";

function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG")}`;
}

export function AdminPlansSection({
  catalog,
  isPending,
  onSaveCatalog,
}: {
  catalog: NairaPlanCatalog;
  isPending: boolean;
  onSaveCatalog: (next: NairaPlanCatalog) => void;
}) {
  const [plans, setPlans] = useState<CatalogPlan[]>(catalog.plans);
  const [topups, setTopups] = useState<CatalogTopUp[]>(catalog.topups);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setPlans(catalog.plans);
    setTopups(catalog.topups);
  }, [catalog]);

  function updatePlan(index: number, patch: Partial<CatalogPlan>) {
    setSavedNotice(false);
    setPlans((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }

  function toggleFeature(index: number, feature: PlanFeatureKey) {
    setSavedNotice(false);
    setPlans((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const exists = item.features.includes(feature);
        return {
          ...item,
          features: exists
            ? item.features.filter((f) => f !== feature)
            : [...item.features, feature],
        };
      }),
    );
  }

  function addPlan() {
    setSavedNotice(false);
    const slug = `custom_${plans.length + 1}`;
    setPlans((prev) => [
      ...prev,
      {
        id: slug,
        name: `Custom Plan ${prev.length + 1}`,
        badge: "",
        active: true,
        priceNgn: 35_000,
        monthlyCredits: 18_000,
        maxProjects: 10,
        maxKeywordsPerTracker: 1_500,
        maxAuditPages: 10_000,
        dailySpendCapUsd: 40,
        features: ["google_seo", "google_maps", "web_inspector", "reports"],
      },
    ]);
  }

  function removePlan(index: number) {
    if (plans.length <= 1) return;
    setSavedNotice(false);
    setPlans((prev) => prev.filter((_, i) => i !== index));
  }

  function updateTopUp(index: number, patch: Partial<CatalogTopUp>) {
    setSavedNotice(false);
    setTopups((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }

  function addTopUp() {
    setSavedNotice(false);
    setTopups((prev) => [
      ...prev,
      {
        id: `topup_${Date.now().toString(36).slice(-4)}`,
        priceNgn: 25_000,
        credits: 12_500,
      },
    ]);
  }

  function removeTopUp(index: number) {
    setSavedNotice(false);
    setTopups((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSave() {
    const cleanedPlans = plans.map((p) => ({
      ...p,
      badge: p.badge?.trim() || undefined,
    }));
    onSaveCatalog({ plans: cleanedPlans, topups });
    setSavedNotice(true);
  }

  return (
    <Section
      title="Plans, Features & Naira Pricing"
      description="Create or edit subscription plans, feature access, usage limits, and one-off top-up packs. Changes apply immediately to /billing, new checkouts, and renewals (existing active subscribers keep their current cycle)."
    >
      <div className="space-y-4">
        {plans.map((plan, index) => (
          <Panel key={`${plan.id}-${index}`} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {plan.name || "Untitled Plan"}
                </span>
                <code className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  {plan.id}
                </code>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatNgn(plan.priceNgn)}/mo
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={plan.active}
                    onChange={(e) =>
                      updatePlan(index, { active: e.target.checked })
                    }
                  />
                  Visible on /billing
                </label>
                {plans.length > 1 && (
                  <Btn
                    size="sm"
                    variant="danger"
                    disabled={isPending}
                    onClick={() => removePlan(index)}
                  >
                    Remove
                  </Btn>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Plan Name</span>
                <input
                  value={plan.name}
                  onChange={(e) => updatePlan(index, { name: e.target.value })}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Slug ID</span>
                <input
                  value={plan.id}
                  onChange={(e) =>
                    updatePlan(index, {
                      id: e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_-]/g, ""),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Monthly Price (₦)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={plan.priceNgn}
                  onChange={(e) =>
                    updatePlan(index, {
                      priceNgn: Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0),
                      ),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Monthly Credits</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={plan.monthlyCredits}
                  onChange={(e) =>
                    updatePlan(index, {
                      monthlyCredits: Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0),
                      ),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Max Projects</span>
                <input
                  type="number"
                  min={1}
                  value={plan.maxProjects}
                  onChange={(e) =>
                    updatePlan(index, {
                      maxProjects: Math.max(
                        1,
                        Math.floor(Number(e.target.value) || 1),
                      ),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">
                  Keywords / Tracker
                </span>
                <input
                  type="number"
                  min={0}
                  value={plan.maxKeywordsPerTracker}
                  onChange={(e) =>
                    updatePlan(index, {
                      maxKeywordsPerTracker: Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0),
                      ),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">
                  Audit Crawl Cap (pages)
                </span>
                <input
                  type="number"
                  min={0}
                  value={plan.maxAuditPages}
                  onChange={(e) =>
                    updatePlan(index, {
                      maxAuditPages: Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0),
                      ),
                    })
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-muted-foreground">Badge (optional)</span>
                <input
                  placeholder="Recommended"
                  value={plan.badge ?? ""}
                  onChange={(e) => updatePlan(index, { badge: e.target.value })}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                />
              </label>
            </div>

            <div className="border-t border-border/60 pt-2">
              <div className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Included Features
              </div>
              <div className="flex flex-wrap gap-3">
                {PLAN_FEATURE_KEYS.map((featureKey) => (
                  <label
                    key={featureKey}
                    className="flex items-center gap-1.5 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={plan.features.includes(featureKey)}
                      onChange={() => toggleFeature(index, featureKey)}
                    />
                    {PLAN_FEATURE_LABELS[featureKey]}
                  </label>
                ))}
              </div>
            </div>
          </Panel>
        ))}

        <TopUpPacksEditor
          topups={topups}
          onAdd={addTopUp}
          onRemove={removeTopUp}
          onUpdate={updateTopUp}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Btn size="sm" variant="secondary" onClick={addPlan}>
            + Add New Plan
          </Btn>
          <Btn
            size="sm"
            variant="primary"
            disabled={isPending}
            onClick={handleSave}
          >
            {isPending ? "Saving..." : "Save Plans & Pricing"}
          </Btn>
          {savedNotice && (
            <span className="text-xs text-emerald-700 dark:text-emerald-300">
              Saved — /billing and Paystack webhooks now use the updated
              catalog.
            </span>
          )}
        </div>
      </div>
    </Section>
  );
}
