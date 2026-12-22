import {
  isComplianceSurfaceAllowed,
  type ComplianceFlags,
} from "@/server/lib/compliance";
import type {
  ProviderExecutionResult,
  SeoDataProvider,
  SeoFeature,
  SeoProviderId,
} from "./types";

export interface ProviderRoutingRule {
  scope: "global" | "plan" | "organization";
  scopeId: string;
  feature: SeoFeature;
  primaryProvider: SeoProviderId;
  fallbackProvider?: SeoProviderId | null;
}

export interface ResolveProviderRouteInput {
  feature: SeoFeature;
  organizationId: string;
  planId?: string | null;
  /** Pin for rank trackers / project histories so historical series never mix providers. */
  pinnedProvider?: SeoProviderId | null;
  isPlatformAdmin?: boolean;
  rules?: readonly ProviderRoutingRule[];
  complianceFlags?: Partial<ComplianceFlags>;
  providers: Partial<Record<SeoProviderId, SeoDataProvider>>;
  params?: unknown;
}

export interface ResolvedProviderRoute {
  primary: SeoDataProvider;
  fallback: SeoDataProvider | null;
  estimatedUsd: number;
}

function normalizeAllowedProvider(
  candidate: SeoProviderId,
  options: {
    complianceFlags?: Partial<ComplianceFlags>;
    isPlatformAdmin?: boolean;
    providers: Partial<Record<SeoProviderId, SeoDataProvider>>;
    feature: SeoFeature;
    params?: unknown;
  },
): SeoProviderId {
  if (
    candidate === "hybridapi" &&
    !isComplianceSurfaceAllowed("hybridapi", {
      flags: options.complianceFlags,
      isPlatformAdmin: options.isPlatformAdmin,
    })
  ) {
    return "dataforseo";
  }
  const provider = options.providers[candidate];
  if (!provider || !provider.supports(options.feature, options.params)) {
    return "dataforseo";
  }
  return candidate;
}

function findMatchingRule(
  rules: readonly ProviderRoutingRule[],
  feature: SeoFeature,
  organizationId: string,
  planId?: string | null,
): ProviderRoutingRule | undefined {
  const orgRule = rules.find(
    (r) =>
      r.feature === feature &&
      r.scope === "organization" &&
      r.scopeId === organizationId,
  );
  if (orgRule) return orgRule;

  if (planId) {
    const planRule = rules.find(
      (r) =>
        r.feature === feature && r.scope === "plan" && r.scopeId === planId,
    );
    if (planRule) return planRule;
  }

  return rules.find(
    (r) => r.feature === feature && r.scope === "global" && r.scopeId === "*",
  );
}

/**
 * Resolves which SEO data provider executes a feature call and calculates the
 * pre-call USD estimate from that exact resolved provider.
 */
export function resolveProviderRoute(
  input: ResolveProviderRouteInput,
): ResolvedProviderRoute {
  const defaultProvider = input.providers.dataforseo;
  if (!defaultProvider) {
    throw new Error("Default dataforseo provider must be registered");
  }

  let primaryId: SeoProviderId = "dataforseo";
  let fallbackId: SeoProviderId | null = null;

  if (input.pinnedProvider) {
    primaryId = normalizeAllowedProvider(input.pinnedProvider, input);
  } else {
    const rule = findMatchingRule(
      input.rules ?? [],
      input.feature,
      input.organizationId,
      input.planId,
    );
    if (rule) {
      primaryId = normalizeAllowedProvider(rule.primaryProvider, input);
      if (rule.fallbackProvider && rule.fallbackProvider !== primaryId) {
        const normalizedFallback = normalizeAllowedProvider(
          rule.fallbackProvider,
          input,
        );
        if (normalizedFallback !== primaryId) {
          fallbackId = normalizedFallback;
        }
      }
    }
  }

  const primary = input.providers[primaryId] ?? defaultProvider;
  const fallback =
    fallbackId && fallbackId !== primary.id
      ? (input.providers[fallbackId] ?? null)
      : null;

  return {
    primary,
    fallback,
    estimatedUsd: primary.estimateUsd(input.feature, input.params),
  };
}

/**
 * Runs a provider call with strict non-billed-only failover:
 * - Fails over ONLY when `primary.classifyError(error) === "non_billed_failover"`.
 * - NEVER retries or fails over on timeouts, mid-flight disconnects, 5xx, or billed errors.
 */
export async function executeWithProviderFailover<T>(options: {
  route: ResolvedProviderRoute;
  run: (provider: SeoDataProvider) => Promise<ProviderExecutionResult<T>>;
}): Promise<ProviderExecutionResult<T>> {
  const { primary, fallback } = options.route;
  try {
    return await options.run(primary);
  } catch (error) {
    const kind = primary.classifyError(error);
    if (kind === "non_billed_failover" && fallback) {
      return options.run(fallback);
    }
    throw error;
  }
}
