import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHybridApiClient } from "@/server/lib/hybridapi/client";
import { createFakeHybridApi } from "@/server/lib/hybridapi/fake-hybridapi";
import { createHybridApiSeoProvider } from "./hybridapi-provider";

const { mocks } = vi.hoisted(() => {
  const secrets: Record<string, string | undefined> = {};
  const settingsRows: Array<{ key: string; valueJson: string }> = [];
  const ruleRows: Array<{
    scope: string;
    scopeId: string;
    feature: string;
    primaryProvider: string;
    fallbackProvider: string | null;
  }> = [];
  let hybridProvider: ReturnType<typeof createHybridApiSeoProvider> | null =
    null;
  const result: {
    secrets: Record<string, string | undefined>;
    settingsRows: Array<{ key: string; valueJson: string }>;
    ruleRows: Array<{
      scope: string;
      scopeId: string;
      feature: string;
      primaryProvider: string;
      fallbackProvider: string | null;
    }>;
    hybridProvider: ReturnType<typeof createHybridApiSeoProvider> | null;
    dataforseoOrganicSerp: ReturnType<typeof vi.fn>;
  } = {
    secrets,
    settingsRows,
    ruleRows,
    hybridProvider,
    dataforseoOrganicSerp: vi.fn(),
  };
  return { mocks: result };
});

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/lib/platform-secrets", () => ({
  getPlatformSecretValue: async (key: string) => mocks.secrets[key],
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        limit: async () => {
          const hasScopeCol =
            typeof table === "object" &&
            table !== null &&
            "primaryProvider" in table;
          if (hasScopeCol) return mocks.ruleRows;
          return mocks.settingsRows;
        },
      }),
    }),
  },
}));

vi.mock("./registry", () => ({
  getConfiguredSeoProviders: async () => ({
    dataforseo: {
      id: "dataforseo" as const,
      supports: () => true,
      estimateUsd: () => 0.002,
      classifyError: () => "non_billed_failover" as const,
      organicSerp: mocks.dataforseoOrganicSerp,
    },
    ...(mocks.hybridProvider ? { hybridapi: mocks.hybridProvider } : {}),
  }),
}));

import { executeLiveRoutedFeature } from "./live-router";

describe("live-router HybridAPI bootstrap and dual-provider routing", () => {
  beforeEach(() => {
    mocks.secrets = {};
    mocks.settingsRows = [];
    mocks.ruleRows = [];
    mocks.dataforseoOrganicSerp.mockReset();

    const fake = createFakeHybridApi();
    mocks.hybridProvider = createHybridApiSeoProvider(
      createHybridApiClient({
        apiKey: "yep_sk_test_1234",
        fetch: fake.fetch,
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks HybridAPI-only mode when Client HybridAPI Routing is switched OFF", async () => {
    mocks.secrets = { HYBRIDAPI_API_KEY: "yep_sk_test_1234" };
    mocks.settingsRows = [
      { key: "client_hybridapi_enabled", valueJson: "false" },
    ];

    await expect(
      executeLiveRoutedFeature({
        feature: "organic_serp",
        organizationId: "org_starter",
        run: (provider) =>
          provider.organicSerp({
            keyword: "seo agency lagos",
            locationCode: 2566,
            languageCode: "en",
            device: "desktop",
            depth: 10,
          }),
      }),
    ).rejects.toThrow("Client HybridAPI Routing is switched OFF");
  });

  it("routes SERP, keywords, domain, competitors, and backlinks to HybridAPI when DataForSEO is not funded yet", async () => {
    mocks.secrets = { HYBRIDAPI_API_KEY: "yep_sk_test_1234" };
    mocks.settingsRows = [
      { key: "client_hybridapi_enabled", valueJson: "true" },
    ];

    const serp = await executeLiveRoutedFeature({
      feature: "organic_serp",
      organizationId: "org_starter",
      run: (p) =>
        p.organicSerp({
          keyword: "seo lagos",
          locationCode: 2566,
          languageCode: "en",
          device: "desktop",
          depth: 10,
        }),
    });
    expect(serp.data).toHaveLength(10);
    expect(serp.billing.path).toEqual(["v1", "serp", "google"]);

    const ranked = await executeLiveRoutedFeature({
      feature: "domain_ranked_keywords",
      organizationId: "org_starter",
      run: (p) =>
        p.domainRankedKeywords({
          target: "example.com",
          locationCode: 2566,
          languageCode: "en",
          limit: 10,
        }),
    });
    expect(ranked.data.items[0]?.keyword).toBe("seo tool");

    const pages = await executeLiveRoutedFeature({
      feature: "domain_relevant_pages",
      organizationId: "org_starter",
      run: (p) =>
        p.domainRelevantPages({
          target: "example.com",
          locationCode: 2566,
          languageCode: "en",
          limit: 10,
        }),
    });
    expect(pages.data.items[0]?.page_address).toBe(
      "https://example.com/seo-tool",
    );

    const competitors = await executeLiveRoutedFeature({
      feature: "serp_competitors",
      organizationId: "org_starter",
      run: (p) =>
        p.serpCompetitors({
          keywords: ["seo lagos"],
          locationCode: 2566,
          languageCode: "en",
          limit: 10,
        }),
    });
    expect(competitors.data[0]?.domain).toBe("competitor.example");

    const backlinks = await executeLiveRoutedFeature({
      feature: "backlinks_list",
      organizationId: "org_starter",
      run: (p) => p.backlinksList({ target: "example.com", limit: 10 }),
    });
    expect(backlinks.data.items[0]?.domain_from).toBe("blog.example");

    const refDomains = await executeLiveRoutedFeature({
      feature: "backlinks_referring_domains",
      organizationId: "org_starter",
      run: (p) =>
        p.backlinksReferringDomains({ target: "example.com", limit: 10 }),
    });
    expect(refDomains.data.items[0]?.domain).toBe("blog.example");

    const topPages = await executeLiveRoutedFeature({
      feature: "backlinks_top_pages",
      organizationId: "org_starter",
      run: (p) => p.backlinksTopPages({ target: "example.com", limit: 10 }),
    });
    expect(topPages.data.items[0]?.page).toBe("https://example.com/");

    const history = await executeLiveRoutedFeature({
      feature: "backlinks_history",
      organizationId: "org_starter",
      run: (p) =>
        p.backlinksHistory({
          target: "example.com",
          dateFrom: "2026-01-01",
          dateTo: "2026-12-01",
        }),
    });
    expect(history.data[0]?.date).toBe("2026-12-01");
  });

  it("returns an actionable error for DataForSEO-only features when DataForSEO is not funded", async () => {
    mocks.secrets = { HYBRIDAPI_API_KEY: "yep_sk_test_1234" };
    mocks.settingsRows = [
      { key: "client_hybridapi_enabled", valueJson: "true" },
    ];

    await expect(
      executeLiveRoutedFeature({
        feature: "lighthouse",
        organizationId: "org_starter",
        run: (p) =>
          p.lighthouse({ url: "https://example.com", strategy: "mobile" }),
      }),
    ).rejects.toThrow("requires DataForSEO");
  });

  it("respects DB routing rules when both HybridAPI and DataForSEO are configured", async () => {
    mocks.secrets = {
      HYBRIDAPI_API_KEY: "yep_sk_test_1234",
      DATAFORSEO_API_KEY: "dfs_encoded_key",
    };
    mocks.settingsRows = [
      { key: "client_hybridapi_enabled", valueJson: "true" },
    ];
    mocks.ruleRows = [
      {
        scope: "global",
        scopeId: "*",
        feature: "organic_serp",
        primaryProvider: "hybridapi",
        fallbackProvider: "dataforseo",
      },
      {
        scope: "organization",
        scopeId: "org_enterprise",
        feature: "organic_serp",
        primaryProvider: "dataforseo",
        fallbackProvider: null,
      },
    ];
    mocks.dataforseoOrganicSerp.mockResolvedValue({
      provider: "dataforseo",
      data: [{ type: "organic", title: "DFS Result" }],
      billing: { path: ["v3", "serp", "google"], costUsd: 0.002 },
    });

    const starterRes = await executeLiveRoutedFeature({
      feature: "organic_serp",
      organizationId: "org_starter",
      run: (p) =>
        p.organicSerp({
          keyword: "seo",
          locationCode: 2566,
          languageCode: "en",
          device: "desktop",
          depth: 10,
        }),
    });
    expect(starterRes.billing.path).toEqual(["v1", "serp", "google"]);

    const enterpriseRes = await executeLiveRoutedFeature({
      feature: "organic_serp",
      organizationId: "org_enterprise",
      run: (p) =>
        p.organicSerp({
          keyword: "seo",
          locationCode: 2566,
          languageCode: "en",
          device: "desktop",
          depth: 10,
        }),
    });
    expect(enterpriseRes.billing.path).toEqual(["v3", "serp", "google"]);
    expect(mocks.dataforseoOrganicSerp).toHaveBeenCalledTimes(1);
  });
});
