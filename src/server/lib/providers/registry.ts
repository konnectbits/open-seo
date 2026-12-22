import {
  assertWithinSpendCaps,
  type SpendCapSnapshot,
} from "@/server/billing/spend-caps";
import { getPlatformSecretValue } from "@/server/lib/platform-secrets";
import { dataforseoProvider } from "./dataforseo-provider";
import { createHybridApiProviderFromEnv } from "./hybridapi-provider";
import {
  executeWithProviderFailover,
  resolveProviderRoute,
  type ProviderRoutingRule,
  type ResolveProviderRouteInput,
} from "./router";
import type {
  ProviderExecutionResult,
  SeoDataProvider,
  SeoProviderId,
} from "./types";

const providers: Partial<Record<SeoProviderId, SeoDataProvider>> = {
  dataforseo: dataforseoProvider,
};

export function getSeoDataProvider(id: SeoProviderId): SeoDataProvider {
  const provider = providers[id];
  if (!provider) {
    throw new Error(`SEO data provider "${id}" is not registered`);
  }
  return provider;
}

export function registerSeoDataProvider(provider: SeoDataProvider): void {
  providers[provider.id] = provider;
}

/**
 * Loads platform-configured SEO data providers from environment secrets
 * (`HYBRIDAPI_API_KEY` + optional `HYBRIDAPI_BASE_URL`). Platform keys only; no BYOK.
 */
export async function getConfiguredSeoProviders(): Promise<
  Partial<Record<SeoProviderId, SeoDataProvider>>
> {
  const result: Partial<Record<SeoProviderId, SeoDataProvider>> = {
    ...providers,
  };
  if (!result.hybridapi) {
    const apiKey = await getPlatformSecretValue("HYBRIDAPI_API_KEY");
    if (apiKey?.trim()) {
      const baseUrl = await getPlatformSecretValue("HYBRIDAPI_BASE_URL");
      result.hybridapi = createHybridApiProviderFromEnv(
        apiKey.trim(),
        baseUrl?.trim() || undefined,
      );
    }
  }
  return result;
}

export async function runRoutedSeoFeature<T>(
  input: Omit<ResolveProviderRouteInput, "providers"> & {
    rules?: readonly ProviderRoutingRule[];
    spendCapSnapshot?: SpendCapSnapshot;
    run: (provider: SeoDataProvider) => Promise<ProviderExecutionResult<T>>;
  },
): Promise<ProviderExecutionResult<T>> {
  const configured = await getConfiguredSeoProviders();
  const route = resolveProviderRoute({ ...input, providers: configured });
  if (input.spendCapSnapshot) {
    assertWithinSpendCaps(input.spendCapSnapshot, route.estimatedUsd);
  }
  return executeWithProviderFailover({ route, run: input.run });
}
