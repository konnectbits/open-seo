import { dataforseoProvider } from "./dataforseo-provider";
import type { SeoDataProvider, SeoProviderId } from "./types";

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
