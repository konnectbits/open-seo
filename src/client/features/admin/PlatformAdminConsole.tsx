import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BitSeoBrandMark } from "@/client/components/BitSeoBrandMark";
import { Btn, Panel, SectionMessage, Switch } from "@/client/components/optic";
import {
  Section,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";
import {
  ADMIN_QUERY_KEY,
  fetchAdminOverview,
  postAdminAction,
  readSettingBoolean,
  readSettingNumber,
} from "./adminApi";
import { AdminCredentialsSection } from "./AdminCredentialsSection";
import { AdminLandingSection } from "./AdminLandingSection";
import { AdminPlansSection } from "./AdminPlansSection";
import { AdminRoutingSection } from "./AdminRoutingSection";
import { AdminUsersSection } from "./AdminUsersSection";
import { AdminWalletsSection } from "./AdminWalletsSection";

function readAdminFlags(
  data: Awaited<ReturnType<typeof fetchAdminOverview>> | undefined,
) {
  const settings = data?.settings ?? [];
  const defaults = data?.defaults;
  return {
    mcpEnabled: readSettingBoolean(
      settings,
      "client_mcp_enabled",
      defaults?.compliance.clientMcpEnabled ?? false,
    ),
    rawExportsEnabled: readSettingBoolean(
      settings,
      "client_raw_exports_enabled",
      defaults?.compliance.clientRawExportsEnabled ?? false,
    ),
    hybridApiEnabled: readSettingBoolean(
      settings,
      "client_hybridapi_enabled",
      defaults?.compliance.clientHybridApiEnabled ?? false,
    ),
    socialApisEnabled: readSettingBoolean(
      settings,
      "client_social_apis_enabled",
      defaults?.compliance.clientSocialApisEnabled ?? false,
    ),
    dailyCap: readSettingNumber(
      settings,
      "platform_daily_spend_cap_usd",
      defaults?.dailySpendCapUsd ?? 50,
    ),
    monthlyCap: readSettingNumber(
      settings,
      "platform_monthly_spend_cap_usd",
      defaults?.monthlySpendCapUsd ?? 500,
    ),
  };
}

export function PlatformAdminConsole() {
  const queryClient = useQueryClient();
  const [dailyCapInput, setDailyCapInput] = useState("");
  const [monthlyCapInput, setMonthlyCapInput] = useState("");

  const overview = useQuery({
    queryKey: ADMIN_QUERY_KEY,
    queryFn: fetchAdminOverview,
    retry: false,
  });

  const action = useMutation({
    mutationFn: postAdminAction,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
    },
  });

  if (overview.isError) {
    const isForbidden = overview.error.message === "FORBIDDEN";
    return (
      <WorkspacePage title="Platform Admin">
        <SectionMessage
          title={
            isForbidden
              ? "Platform administrator access required"
              : "Could not load platform controls"
          }
        >
          {isForbidden
            ? "You do not have permission to access the Platform Admin console."
            : overview.error.message}
        </SectionMessage>
      </WorkspacePage>
    );
  }

  const data = overview.data;
  const {
    mcpEnabled,
    rawExportsEnabled,
    hybridApiEnabled,
    socialApisEnabled,
    dailyCap,
    monthlyCap,
  } = readAdminFlags(data);

  return (
    <WorkspacePage
      title="Platform Admin"
      description="Organizations, credits, provider routing, compliance switches, and hard spend caps."
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
        <BitSeoBrandMark subtitle="Operator Console" />
        <div className="flex flex-wrap gap-6 text-xs tabular-nums">
          <div>
            <div className="text-muted-foreground">Client Orgs</div>
            <div className="text-base font-semibold text-foreground">
              {data?.wallets.length ?? 0}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Routing Rules</div>
            <div className="text-base font-semibold text-foreground">
              {data?.rules.length ?? 0}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Daily / Monthly Cap</div>
            <div className="text-base font-semibold text-foreground">
              ${dailyCap} / ${monthlyCap}
            </div>
          </div>
        </div>
      </div>

      <AdminCredentialsSection
        canStoreSecrets={data?.canStoreSecrets ?? false}
        credentials={data?.credentials ?? []}
        isPending={action.isPending}
        onSave={(key, value) =>
          action.mutate({ action: "set_credential", key, value })
        }
        onClear={(key) => action.mutate({ action: "clear_credential", key })}
      />

      <Section
        title="Compliance Kill-Switches"
        description="Keep client MCP, raw exports, and HybridAPI OFF until written permission is confirmed by DataForSEO and HybridAPI."
      >
        <Panel className="divide-y divide-border/60">
          {[
            {
              key: "client_hybridapi_enabled",
              label: "Client HybridAPI Routing (SEO, Maps & Scraping)",
              detail:
                "Routes client Google SEO, Google Maps, and Web Scraping traffic to HybridAPI where configured.",
              checked: hybridApiEnabled,
            },
            {
              key: "client_social_apis_enabled",
              label: "Client Social APIs (Instagram, TikTok, X, YouTube)",
              detail:
                "Independent kill-switch for Pro & Agency /social lookups. Pause social without affecting SEO or Maps.",
              checked: socialApisEnabled,
            },
            {
              key: "client_mcp_enabled",
              label: "Client Hosted MCP (/mcp)",
              detail:
                "Requires written DataForSEO agreement before enabling for paying clients.",
              checked: mcpEnabled,
            },
            {
              key: "client_raw_exports_enabled",
              label: "Client Raw / Bulk Data Exports",
              detail:
                "Controls CSV/JSON dataset exports across AI Visibility and saved tables.",
              checked: rawExportsEnabled,
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {item.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.checked
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {item.checked ? "LIVE" : "GATED OFF"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.detail}
                </p>
              </div>
              <Switch
                checked={item.checked}
                disabled={action.isPending}
                onCheckedChange={(next) =>
                  action.mutate({
                    action: "update_setting",
                    key: item.key,
                    value: next,
                  })
                }
              />
            </div>
          ))}
        </Panel>
      </Section>

      <Section
        title="Hard Platform Spend Caps (USD)"
        description="Circuit breaker checked before every paid provider call."
      >
        <Panel className="flex flex-wrap items-end gap-4 p-4 tabular-nums">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">
              Daily cap (current: ${dailyCap})
            </span>
            <input
              type="number"
              min="1"
              step="1"
              placeholder={String(dailyCap)}
              value={dailyCapInput}
              onChange={(e) => setDailyCapInput(e.target.value)}
              className="h-8 w-36 rounded-md border border-border bg-background px-2.5 text-sm text-foreground"
            />
          </label>
          <Btn
            size="sm"
            variant="secondary"
            disabled={!dailyCapInput || action.isPending}
            onClick={() => {
              const num = Number(dailyCapInput);
              if (Number.isFinite(num) && num >= 0) {
                action.mutate({
                  action: "update_setting",
                  key: "platform_daily_spend_cap_usd",
                  value: num,
                });
                setDailyCapInput("");
              }
            }}
          >
            Update Daily Cap
          </Btn>

          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">
              Monthly cap (current: ${monthlyCap})
            </span>
            <input
              type="number"
              min="1"
              step="1"
              placeholder={String(monthlyCap)}
              value={monthlyCapInput}
              onChange={(e) => setMonthlyCapInput(e.target.value)}
              className="h-8 w-36 rounded-md border border-border bg-background px-2.5 text-sm text-foreground"
            />
          </label>
          <Btn
            size="sm"
            variant="secondary"
            disabled={!monthlyCapInput || action.isPending}
            onClick={() => {
              const num = Number(monthlyCapInput);
              if (Number.isFinite(num) && num >= 0) {
                action.mutate({
                  action: "update_setting",
                  key: "platform_monthly_spend_cap_usd",
                  value: num,
                });
                setMonthlyCapInput("");
              }
            }}
          >
            Update Monthly Cap
          </Btn>
        </Panel>
      </Section>

      {data?.catalog && (
        <AdminPlansSection
          catalog={data.catalog}
          isPending={action.isPending}
          onSaveCatalog={(catalog) =>
            action.mutate({ action: "save_plan_catalog", catalog })
          }
        />
      )}

      {data?.landingContent && (
        <AdminLandingSection
          content={data.landingContent}
          isPending={action.isPending}
          onSave={(content) =>
            action.mutate({ action: "save_landing_content", content })
          }
        />
      )}

      <AdminRoutingSection
        rules={data?.rules ?? []}
        isPending={action.isPending}
        onSaveRule={(payload) => action.mutate(payload)}
        onApplyHybridBootstrap={() =>
          action.mutate({ action: "apply_hybridapi_bootstrap_preset" })
        }
      />

      <AdminUsersSection
        users={data?.users ?? []}
        plans={data?.catalog.plans ?? []}
        isPending={action.isPending}
        onVerifyEmail={(userId) =>
          action.mutate({ action: "verify_user_email", userId })
        }
        onAssignPlan={(organizationId, planId) =>
          action.mutate({ action: "assign_org_plan", organizationId, planId })
        }
      />

      <AdminWalletsSection
        wallets={data?.wallets ?? []}
        subscriptions={data?.subscriptions ?? []}
        isPending={action.isPending}
        onAction={(payload) => action.mutate(payload)}
      />
    </WorkspacePage>
  );
}
