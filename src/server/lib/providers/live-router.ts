import {
  DEFAULT_COMPLIANCE_FLAGS,
  type ComplianceFlags,
} from "@/server/lib/compliance";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import { AppError } from "@/server/lib/errors";
import { getPlatformSecretValue } from "@/server/lib/platform-secrets";
import { getConfiguredSeoProviders } from "./registry";
import {
  executeWithProviderFailover,
  resolveProviderRoute,
  type ProviderRoutingRule,
} from "./router";
import type {
  ProviderExecutionResult,
  SeoDataProvider,
  SeoFeature,
  SeoProviderId,
} from "./types";

export const HYBRIDAPI_BOOTSTRAP_FEATURES: readonly SeoFeature[] = [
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
] as const;

interface LiveRoutingState {
  compliance: ComplianceFlags;
  rules: ProviderRoutingRule[];
  hasDataforseo: boolean;
  hasHybridApi: boolean;
}

function parseBoolSetting(
  rows: Array<{ key: string; valueJson: string }>,
  key: string,
  fallback: boolean,
): boolean {
  const row = rows.find((item) => item.key === key);
  if (!row) return fallback;
  try {
    const parsed: unknown = JSON.parse(row.valueJson);
    return typeof parsed === "boolean" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function isProviderId(value: string): value is SeoProviderId {
  return value === "dataforseo" || value === "hybridapi" || value === "cloro";
}

const ALL_SEO_FEATURES = new Set<string>([
  ...HYBRIDAPI_BOOTSTRAP_FEATURES,
  "lighthouse",
]);

function isSeoFeature(value: string): value is SeoFeature {
  return ALL_SEO_FEATURES.has(value);
}

function isRuleScope(value: string): value is ProviderRoutingRule["scope"] {
  return value === "global" || value === "plan" || value === "organization";
}

async function loadLiveRoutingState(): Promise<LiveRoutingState> {
  const [dfsKey, tregKey, hybridKey] = await Promise.all([
    getPlatformSecretValue("DATAFORSEO_API_KEY"),
    getPlatformSecretValue("TREG_API_TOKEN"),
    getPlatformSecretValue("HYBRIDAPI_API_KEY"),
  ]);

  let settingsRows: Array<{ key: string; valueJson: string }> = [];
  let ruleRows: Array<{
    scope: string;
    scopeId: string;
    feature: string;
    primaryProvider: string;
    fallbackProvider: string | null;
  }> = [];

  try {
    const [{ db }, { platformSettings, providerRoutingRules }] =
      await Promise.all([import("@/db"), import("@/db/schema")]);
    [settingsRows, ruleRows] = await Promise.all([
      db.select().from(platformSettings).limit(100),
      db.select().from(providerRoutingRules).limit(200),
    ]);
  } catch {
    // Allow unit tests without a live DB to fall back cleanly to defaults.
  }

  const rules: ProviderRoutingRule[] = [];
  for (const row of ruleRows) {
    if (
      !isRuleScope(row.scope) ||
      !isSeoFeature(row.feature) ||
      !isProviderId(row.primaryProvider)
    ) {
      continue;
    }
    rules.push({
      scope: row.scope,
      scopeId: row.scopeId,
      feature: row.feature,
      primaryProvider: row.primaryProvider,
      fallbackProvider:
        row.fallbackProvider && isProviderId(row.fallbackProvider)
          ? row.fallbackProvider
          : null,
    });
  }

  return {
    compliance: {
      clientMcpEnabled: parseBoolSetting(
        settingsRows,
        "client_mcp_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientMcpEnabled,
      ),
      clientRawExportsEnabled: parseBoolSetting(
        settingsRows,
        "client_raw_exports_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientRawExportsEnabled,
      ),
      clientHybridApiEnabled: parseBoolSetting(
        settingsRows,
        "client_hybridapi_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientHybridApiEnabled,
      ),
      clientSocialApisEnabled: parseBoolSetting(
        settingsRows,
        "client_social_apis_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientSocialApisEnabled,
      ),
    },
    rules,
    hasDataforseo: Boolean(dfsKey || tregKey),
    hasHybridApi: Boolean(hybridKey),
  };
}

/**
 * Executes an SEO feature using live DB routing rules and configured platform
 * credentials. Supports HybridAPI-only bootstrap mode (before DataForSEO is
 * funded) as well as dual-provider routing with safe non-billed failover.
 */
export async function executeLiveRoutedFeature<T>(input: {
  feature: SeoFeature;
  organizationId: string;
  planId?: string | null;
  params?: unknown;
  run: (provider: SeoDataProvider) => Promise<ProviderExecutionResult<T>>;
}): Promise<DataforseoApiResponse<T>> {
  const [state, configured] = await Promise.all([
    loadLiveRoutingState(),
    getConfiguredSeoProviders(),
  ]);

  // If only HybridAPI is configured and DataForSEO is not funded yet:
  if (state.hasHybridApi && !state.hasDataforseo) {
    if (!state.compliance.clientHybridApiEnabled) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "HybridAPI is configured, but Client HybridAPI Routing is switched OFF in /admin. Enable it in /admin or add DATAFORSEO_API_KEY.",
      );
    }
    const hybrid = configured.hybridapi;
    if (!hybrid || !hybrid.supports(input.feature, input.params)) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        `This feature (${input.feature}) requires DataForSEO. Add DATAFORSEO_API_KEY or TREG_API_TOKEN in /admin to enable it.`,
      );
    }
    const res = await input.run(hybrid);
    return {
      data: res.data,
      billing: {
        path: res.billing.path,
        costUsd: res.billing.costUsd,
      },
    };
  }

  // Dual-provider or DataForSEO-only mode: resolve via DB routing rules.
  const availableProviders: Partial<Record<SeoProviderId, SeoDataProvider>> = {
    ...(state.hasDataforseo && configured.dataforseo
      ? { dataforseo: configured.dataforseo }
      : {}),
    ...(state.hasHybridApi && configured.hybridapi
      ? { hybridapi: configured.hybridapi }
      : {}),
  };

  // Preserve DataForSEO as registered default when neither key is set so
  // upstream DATAFORSEO_AUTH_FAILED / setup errors remain consistent.
  if (!state.hasDataforseo && !state.hasHybridApi && configured.dataforseo) {
    availableProviders.dataforseo = configured.dataforseo;
  }

  const route = resolveProviderRoute({
    feature: input.feature,
    organizationId: input.organizationId,
    planId: input.planId,
    rules: state.rules,
    complianceFlags: state.compliance,
    params: input.params,
    providers: availableProviders,
  });

  const executed = await executeWithProviderFailover({
    route,
    run: input.run,
  });
  return {
    data: executed.data,
    billing: {
      path: executed.billing.path,
      costUsd: executed.billing.costUsd,
    },
  };
}
