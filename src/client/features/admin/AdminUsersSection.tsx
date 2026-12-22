import { useState } from "react";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import type { CatalogPlan } from "@/shared/plan-catalog-schema";
import type { AdminUserRecord } from "./adminApi";

export function AdminUsersSection({
  users,
  plans,
  isPending,
  onVerifyEmail,
  onAssignPlan,
}: {
  users: AdminUserRecord[];
  plans: CatalogPlan[];
  isPending: boolean;
  onVerifyEmail: (userId: string) => void;
  onAssignPlan: (organizationId: string, planId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const filtered = query
    ? users.filter(
        (u) =>
          u.email.toLowerCase().includes(query) ||
          u.name.toLowerCase().includes(query) ||
          u.organizations.some(
            (o) =>
              o.organizationName.toLowerCase().includes(query) ||
              o.organizationId.toLowerCase().includes(query),
          ),
      )
    : users;

  return (
    <Section
      title={`Users & Accounts (${users.length})`}
      description="Search registered users, manually verify emails, or assign any organization to a subscription plan."
    >
      <Panel className="space-y-3 p-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by email, name, or organization..."
          className="h-8 w-full max-w-sm rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
        />

        {filtered.length === 0 ? (
          <p className="text-xs text-muted-foreground">No matching users.</p>
        ) : (
          <div className="divide-y divide-border/60">
            {filtered.map((user) => (
              <div
                key={user.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {user.name || "Unnamed User"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {user.email}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        user.emailVerified
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {user.emailVerified ? "Verified" : "Unverified"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                    {user.organizations.length === 0 ? (
                      <span>No organization yet</span>
                    ) : (
                      user.organizations.map((org) => (
                        <span
                          key={org.organizationId}
                          className="inline-flex items-center gap-1.5 rounded border border-border/70 bg-muted/30 px-2 py-0.5"
                        >
                          <strong className="text-foreground">
                            {org.organizationName}
                          </strong>
                          <span>({org.role})</span>
                          <select
                            aria-label={`Assign plan for ${org.organizationName}`}
                            disabled={isPending}
                            value={org.planId}
                            onChange={(e) =>
                              onAssignPlan(org.organizationId, e.target.value)
                            }
                            className="rounded border border-border bg-background px-1 py-0.5 text-[11px] text-foreground"
                          >
                            {plans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {!user.emailVerified && (
                  <Btn
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => onVerifyEmail(user.id)}
                  >
                    Verify Email
                  </Btn>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Section>
  );
}
