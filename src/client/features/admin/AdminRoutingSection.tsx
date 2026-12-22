import { useState } from "react";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import type { AdminRoutingRule } from "./adminApi";

const ROUTABLE_FEATURES = [
  "organic_serp",
  "rank_tracking",
  "keyword_metrics",
  "keyword_ideas",
  "keyword_related",
  "domain_overview",
  "domain_ranked_keywords",
  "domain_relevant_pages",
  "serp_competitors",
  "backlinks_summary",
  "backlinks_list",
  "backlinks_referring_domains",
  "backlinks_top_pages",
  "backlinks_history",
  "lighthouse",
] as const;

interface AdminRoutingSectionProps {
  rules: AdminRoutingRule[];
  isPending: boolean;
  onSaveRule: (payload: Record<string, unknown>) => void;
  onApplyHybridBootstrap: () => void;
}

export function AdminRoutingSection({
  rules,
  isPending,
  onSaveRule,
  onApplyHybridBootstrap,
}: AdminRoutingSectionProps) {
  const [feature, setFeature] = useState<string>("organic_serp");
  const [scope, setScope] = useState<"global" | "plan" | "organization">(
    "global",
  );
  const [scopeId, setScopeId] = useState("*");
  const [primaryProvider, setPrimaryProvider] = useState<
    "dataforseo" | "hybridapi" | "cloro"
  >("dataforseo");
  const [fallbackProvider, setFallbackProvider] = useState<
    "" | "dataforseo" | "hybridapi" | "cloro"
  >("");

  return (
    <Section
      title="Provider Routing Rules"
      description="Precedence: Organization override > Plan override > Global default (*)."
    >
      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 bg-muted/30 p-3">
          <div>
            <div className="text-xs font-medium text-foreground">
              Starter Bootstrap Preset (YepAPI / HybridAPI First)
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Sets global routes for SERP, Keywords, Domain, Competitors, and
              Backlinks to <code>hybridapi</code> (with <code>dataforseo</code>{" "}
              fallback once funded) and enables Client HybridAPI Routing.
            </p>
          </div>
          <Btn
            size="sm"
            variant="secondary"
            disabled={isPending}
            onClick={onApplyHybridBootstrap}
          >
            Bootstrap on HybridAPI
          </Btn>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Feature</span>
            <select
              value={feature}
              onChange={(e) => setFeature(e.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            >
              {ROUTABLE_FEATURES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Scope</span>
            <select
              value={scope}
              onChange={(e) => {
                const next = e.target.value;
                if (
                  next === "global" ||
                  next === "plan" ||
                  next === "organization"
                ) {
                  setScope(next);
                  if (next === "global") setScopeId("*");
                }
              }}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            >
              <option value="global">global</option>
              <option value="plan">plan</option>
              <option value="organization">organization</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Scope ID</span>
            <input
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
              className="h-8 w-36 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Primary</span>
            <select
              value={primaryProvider}
              onChange={(e) => {
                const next = e.target.value;
                if (
                  next === "dataforseo" ||
                  next === "hybridapi" ||
                  next === "cloro"
                ) {
                  setPrimaryProvider(next);
                }
              }}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            >
              <option value="dataforseo">dataforseo</option>
              <option value="hybridapi">hybridapi</option>
              <option value="cloro">cloro</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Fallback</span>
            <select
              value={fallbackProvider}
              onChange={(e) => {
                const next = e.target.value;
                if (
                  next === "" ||
                  next === "dataforseo" ||
                  next === "hybridapi" ||
                  next === "cloro"
                ) {
                  setFallbackProvider(next);
                }
              }}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            >
              <option value="">None</option>
              <option value="dataforseo">dataforseo</option>
              <option value="hybridapi">hybridapi</option>
              <option value="cloro">cloro</option>
            </select>
          </label>
          <Btn
            size="sm"
            variant="primary"
            disabled={isPending}
            onClick={() =>
              onSaveRule({
                action: "upsert_routing_rule",
                scope,
                scopeId: scope === "global" ? "*" : scopeId.trim() || "*",
                feature,
                primaryProvider,
                fallbackProvider: fallbackProvider || null,
              })
            }
          >
            Save Route
          </Btn>
        </div>

        {rules.length > 0 ? (
          <div className="overflow-x-auto border-t border-border/60 pt-3">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-4 font-medium">Feature</th>
                  <th className="py-1.5 pr-4 font-medium">Scope</th>
                  <th className="py-1.5 pr-4 font-medium">Primary</th>
                  <th className="py-1.5 font-medium">Fallback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="py-2 pr-4 font-mono">{rule.feature}</td>
                    <td className="py-2 pr-4">
                      {rule.scope}:{rule.scopeId}
                    </td>
                    <td className="py-2 pr-4 font-medium">
                      {rule.primaryProvider}
                    </td>
                    <td className="py-2 text-muted-foreground">
                      {rule.fallbackProvider ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No custom routing rules saved yet. All features default to
            DataForSEO.
          </p>
        )}
      </Panel>
    </Section>
  );
}
