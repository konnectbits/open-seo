import { useState } from "react";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import type { AdminSubscription, AdminWallet } from "./adminApi";

interface AdminWalletsSectionProps {
  wallets: AdminWallet[];
  subscriptions: AdminSubscription[];
  isPending: boolean;
  onAction: (payload: Record<string, unknown>) => void;
}

export function AdminWalletsSection({
  wallets,
  subscriptions,
  isPending,
  onAction,
}: AdminWalletsSectionProps) {
  const [creditOrgId, setCreditOrgId] = useState("");
  const [creditDelta, setCreditDelta] = useState("1000");
  const [creditReason, setCreditReason] = useState("");

  const subByOrg = new Map(
    subscriptions.map((sub) => [sub.organizationId, sub]),
  );

  return (
    <Section
      title="Client Organizations & Credit Wallets"
      description="Inspect balances, grant/deduct credits with an audit reason, or suspend abusive accounts."
    >
      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Organization ID</span>
            <input
              placeholder="org_..."
              value={creditOrgId}
              onChange={(e) => setCreditOrgId(e.target.value)}
              className="h-8 w-44 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Delta credits</span>
            <input
              type="number"
              step="100"
              value={creditDelta}
              onChange={(e) => setCreditDelta(e.target.value)}
              className="h-8 w-28 rounded-md border border-border bg-background px-2 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Audit reason</span>
            <input
              placeholder="Manual top-up / support grant"
              value={creditReason}
              onChange={(e) => setCreditReason(e.target.value)}
              className="h-8 w-56 rounded-md border border-border bg-background px-2 text-sm text-foreground"
            />
          </label>
          <Btn
            size="sm"
            variant="secondary"
            disabled={!creditOrgId.trim() || !creditReason.trim() || isPending}
            onClick={() => {
              const delta = Number.parseInt(creditDelta, 10);
              if (Number.isFinite(delta) && delta !== 0) {
                onAction({
                  action: "adjust_credits",
                  organizationId: creditOrgId.trim(),
                  pool: "topup_credits",
                  deltaCredits: delta,
                  reason: creditReason.trim(),
                });
                setCreditReason("");
              }
            }}
          >
            Apply Credit Adjustment
          </Btn>
        </div>

        {wallets.length > 0 ? (
          <div className="overflow-x-auto border-t border-border/60 pt-3">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-4 font-medium">Organization</th>
                  <th className="py-1.5 pr-4 font-medium">Plan</th>
                  <th className="py-1.5 pr-4 font-medium">Monthly</th>
                  <th className="py-1.5 pr-4 font-medium">Top-Up</th>
                  <th className="py-1.5 pr-4 font-medium">Status</th>
                  <th className="py-1.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {wallets.map((wallet) => {
                  const sub = subByOrg.get(wallet.organizationId);
                  return (
                    <tr key={wallet.organizationId}>
                      <td className="py-2 pr-4 font-mono">
                        {wallet.organizationId}
                      </td>
                      <td className="py-2 pr-4 capitalize">
                        {sub?.planId ?? "free"}
                      </td>
                      <td className="py-2 pr-4">
                        {wallet.usageCredits.toLocaleString("en-NG")}
                      </td>
                      <td className="py-2 pr-4">
                        {wallet.topupCredits.toLocaleString("en-NG")}
                      </td>
                      <td className="py-2 pr-4">
                        {wallet.suspended ? (
                          <span className="font-medium text-destructive">
                            Suspended
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {sub?.status ?? "active"}
                          </span>
                        )}
                      </td>
                      <td className="py-2">
                        <Btn
                          size="sm"
                          variant="quiet"
                          disabled={isPending}
                          onClick={() =>
                            onAction({
                              action: "suspend_org",
                              organizationId: wallet.organizationId,
                              suspended: !wallet.suspended,
                              reason: wallet.suspended
                                ? undefined
                                : "Suspended by platform admin",
                            })
                          }
                        >
                          {wallet.suspended ? "Unsuspend" : "Suspend"}
                        </Btn>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No organization wallets created yet.
          </p>
        )}
      </Panel>
    </Section>
  );
}
