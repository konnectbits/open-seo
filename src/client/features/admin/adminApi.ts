import type { LandingContent } from "@/shared/landing-content";
import type { NairaPlanCatalog } from "@/shared/plan-catalog-schema";

export interface AdminWallet {
  organizationId: string;
  usageCredits: number;
  topupCredits: number;
  suspended: boolean;
  suspendedReason: string | null;
  dailySpendCapUsd: number | null;
}

export interface AdminSubscription {
  organizationId: string;
  planId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
}

export interface AdminRoutingRule {
  id: string;
  scope: "global" | "plan" | "organization";
  scopeId: string;
  feature: string;
  primaryProvider: string;
  fallbackProvider: string | null;
}

export interface AdminSetting {
  key: string;
  valueJson: string;
}

export interface AdminCredentialStatus {
  key: string;
  label: string;
  description: string;
  placeholder: string;
  isSecret: boolean;
  source: "admin" | "env" | "none";
  hint: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface AdminUserOrgMembership {
  organizationId: string;
  organizationName: string;
  role: string;
  planId: string;
}

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  organizations: AdminUserOrgMembership[];
}

export interface AdminOverviewResponse {
  defaults: {
    compliance: {
      clientMcpEnabled: boolean;
      clientRawExportsEnabled: boolean;
      clientHybridApiEnabled: boolean;
      clientSocialApisEnabled: boolean;
    };
    dailySpendCapUsd: number;
    monthlySpendCapUsd: number;
  };
  canStoreSecrets: boolean;
  credentials: AdminCredentialStatus[];
  catalog: NairaPlanCatalog;
  landingContent: LandingContent;
  users: AdminUserRecord[];
  wallets: AdminWallet[];
  subscriptions: AdminSubscription[];
  rules: AdminRoutingRule[];
  settings: AdminSetting[];
}

export const ADMIN_QUERY_KEY = ["platform-admin", "saas"] as const;

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const response = await fetch("/api/admin/saas", { credentials: "include" });
  if (response.status === 403) {
    throw new Error("FORBIDDEN");
  }
  if (!response.ok) {
    throw new Error(`Admin API returned ${response.status}`);
  }
  return response.json();
}

export async function postAdminAction(payload: Record<string, unknown>) {
  const response = await fetch("/api/admin/saas", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Action failed (${response.status})`);
  }
  return response.json();
}

export function readSettingBoolean(
  settings: AdminSetting[],
  key: string,
  fallback: boolean,
): boolean {
  const found = settings.find((item) => item.key === key);
  if (!found) return fallback;
  try {
    const parsed: unknown = JSON.parse(found.valueJson);
    return typeof parsed === "boolean" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function readSettingNumber(
  settings: AdminSetting[],
  key: string,
  fallback: number,
): number {
  const found = settings.find((item) => item.key === key);
  if (!found) return fallback;
  try {
    const parsed: unknown = JSON.parse(found.valueJson);
    return typeof parsed === "number" && Number.isFinite(parsed)
      ? parsed
      : fallback;
  } catch {
    return fallback;
  }
}
