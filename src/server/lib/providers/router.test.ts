import { describe, expect, it, vi } from "vitest";
import {
  assertClientComplianceAllowed,
  DEFAULT_COMPLIANCE_FLAGS,
} from "@/server/lib/compliance";
import { createHybridApiClient } from "@/server/lib/hybridapi/client";
import { HybridApiError } from "@/server/lib/hybridapi/errors";
import { createFakeHybridApi } from "@/server/lib/hybridapi/fake-hybridapi";
import { estimateHybridApiUsd } from "@/server/lib/hybridapi/pricing";
import { createHybridApiSeoProvider } from "./hybridapi-provider";
import {
  executeWithProviderFailover,
  resolveProviderRoute,
  type ProviderRoutingRule,
} from "./router";
import type { SeoDataProvider } from "./types";

async function notUsed(): Promise<never> {
  throw new Error("not used");
}

function makeStubDataforseo(): SeoDataProvider {
  return {
    id: "dataforseo",
    supports: () => true,
    estimateUsd: () => 0.002,
    classifyError: () => "uncertain_no_failover",
    organicSerp: vi.fn(async () => ({
      provider: "dataforseo" as const,
      data: [
        {
          type: "organic",
          rank_absolute: 1,
          rank_group: 1,
          title: "DFS Result",
          url: "https://dfs.example.com",
          domain: "dfs.example.com",
          description: "From DataForSEO",
          is_paid: false,
        },
      ],
      billing: { path: ["v3", "serp"], costUsd: 0.002, costEstimated: false },
    })),
    keywordOverview: notUsed,
    keywordIdeas: notUsed,
    relatedKeywords: notUsed,
    domainOverview: notUsed,
    domainRankedKeywords: notUsed,
    domainRelevantPages: notUsed,
    serpCompetitors: notUsed,
    backlinksSummary: notUsed,
    backlinksList: notUsed,
    backlinksReferringDomains: notUsed,
    backlinksTopPages: notUsed,
    backlinksHistory: notUsed,
    lighthouse: notUsed,
  };
}

describe("PR 3: HybridAPI client, routing, failover safety, pricing & compliance switch", () => {
  it("authenticates ha_sk_ and legacy yep_sk_ keys against fake HybridAPI and computes depth-based SERP pricing", async () => {
    const fake = createFakeHybridApi();
    const haClient = createHybridApiClient({
      apiKey: "ha_sk_test_123",
      fetch: fake.fetch,
    });
    const yepClient = createHybridApiClient({
      apiKey: "yep_sk_legacy_456",
      fetch: fake.fetch,
    });

    expect(estimateHybridApiUsd("/v1/serp/google", { depth: 10 })).toBe(0.01);
    expect(estimateHybridApiUsd("/v1/serp/google", { depth: 25 })).toBe(0.03);
    expect(estimateHybridApiUsd("/v1/serp/google", { depth: 100 })).toBe(0.1);

    const res1 = await haClient.call("/v1/serp/google", {
      query: "bitseo",
      depth: 30,
    });
    expect(res1.costUsd).toBe(0.03);

    const res2 = await yepClient.call("/v1/seo/domain/rank-overview", {
      domain: "example.com",
    });
    expect(res2.costUsd).toBe(0.04);
  });

  it("blocks client access to MCP, raw exports, and HybridAPI by default while allowing platform admin", () => {
    expect(DEFAULT_COMPLIANCE_FLAGS.clientMcpEnabled).toBe(false);
    expect(DEFAULT_COMPLIANCE_FLAGS.clientRawExportsEnabled).toBe(false);
    expect(DEFAULT_COMPLIANCE_FLAGS.clientHybridApiEnabled).toBe(false);

    expect(() => assertClientComplianceAllowed("mcp")).toThrow();
    expect(() => assertClientComplianceAllowed("raw_exports")).toThrow();
    expect(() => assertClientComplianceAllowed("hybridapi")).toThrow();

    expect(() =>
      assertClientComplianceAllowed("hybridapi", { isPlatformAdmin: true }),
    ).not.toThrow();
  });

  it("enforces routing precedence (org > plan > global), compliance gate, and rank-tracker provider pinning", () => {
    const fake = createFakeHybridApi();
    const hybrid = createHybridApiSeoProvider(
      createHybridApiClient({ apiKey: "ha_sk_test", fetch: fake.fetch }),
    );
    const dfs = makeStubDataforseo();
    const rules: ProviderRoutingRule[] = [
      {
        scope: "global",
        scopeId: "*",
        feature: "organic_serp",
        primaryProvider: "hybridapi",
        fallbackProvider: "dataforseo",
      },
      {
        scope: "plan",
        scopeId: "pro",
        feature: "organic_serp",
        primaryProvider: "dataforseo",
      },
      {
        scope: "organization",
        scopeId: "org-vip",
        feature: "organic_serp",
        primaryProvider: "hybridapi",
        fallbackProvider: "dataforseo",
      },
    ];

    // Compliance OFF forces non-admin client onto DataForSEO even when org rule picks hybridapi
    const blockedRoute = resolveProviderRoute({
      feature: "organic_serp",
      organizationId: "org-vip",
      planId: "pro",
      rules,
      complianceFlags: { clientHybridApiEnabled: false },
      providers: { dataforseo: dfs, hybridapi: hybrid },
      params: { keyword: "seo", depth: 30 },
    });
    expect(blockedRoute.primary.id).toBe("dataforseo");
    expect(blockedRoute.estimatedUsd).toBe(0.002);

    // Compliance ON respects org override > plan override > global default and uses HybridAPI depth price
    const allowedRoute = resolveProviderRoute({
      feature: "organic_serp",
      organizationId: "org-vip",
      planId: "pro",
      rules,
      complianceFlags: { clientHybridApiEnabled: true },
      providers: { dataforseo: dfs, hybridapi: hybrid },
      params: { keyword: "seo", depth: 30 },
    });
    expect(allowedRoute.primary.id).toBe("hybridapi");
    expect(allowedRoute.fallback?.id).toBe("dataforseo");
    expect(allowedRoute.estimatedUsd).toBe(0.03);

    // Rank tracker pinning keeps a single provider across history even if global routing changes
    const pinnedRoute = resolveProviderRoute({
      feature: "organic_serp",
      organizationId: "org-vip",
      pinnedProvider: "dataforseo",
      rules,
      complianceFlags: { clientHybridApiEnabled: true },
      providers: { dataforseo: dfs, hybridapi: hybrid },
      params: { keyword: "seo", depth: 30 },
    });
    expect(pinnedRoute.primary.id).toBe("dataforseo");
  });

  it("fails over ONLY on confirmed non-billed errors (401/402/429/pre-send) and NEVER on timeout or 5xx", async () => {
    const fake = createFakeHybridApi();
    const hybrid = createHybridApiSeoProvider(
      createHybridApiClient({ apiKey: "ha_sk_test", fetch: fake.fetch }),
    );
    const dfs = makeStubDataforseo();

    const route = resolveProviderRoute({
      feature: "organic_serp",
      organizationId: "org-1",
      isPlatformAdmin: true,
      rules: [
        {
          scope: "global",
          scopeId: "*",
          feature: "organic_serp",
          primaryProvider: "hybridapi",
          fallbackProvider: "dataforseo",
        },
      ],
      providers: { dataforseo: dfs, hybridapi: hybrid },
      params: { keyword: "seo", depth: 10 },
    });

    // 1. Confirmed non-billed 402 NO_CREDITS -> fails over to DataForSEO
    fake.queueFailure({
      status: 402,
      code: "NO_CREDITS",
      message: "Insufficient balance",
    });
    const failoverResult = await executeWithProviderFailover({
      route,
      run: (provider) =>
        provider.organicSerp({
          keyword: "seo",
          locationCode: 2840,
          languageCode: "en",
          depth: 10,
        }),
    });
    expect(failoverResult.provider).toBe("dataforseo");

    // 2. Confirmed non-billed 429 rate limit -> fails over to DataForSEO
    fake.queueFailure({
      status: 429,
      code: "RATE_LIMITED",
      message: "Slow down",
    });
    const rateLimitResult = await executeWithProviderFailover({
      route,
      run: (provider) =>
        provider.organicSerp({
          keyword: "seo",
          locationCode: 2840,
          languageCode: "en",
          depth: 10,
        }),
    });
    expect(rateLimitResult.provider).toBe("dataforseo");

    // 3. Uncertain 500 server error -> NEVER fails over
    fake.queueFailure({
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Upstream 500",
    });
    await expect(
      executeWithProviderFailover({
        route,
        run: (provider) =>
          provider.organicSerp({
            keyword: "seo",
            locationCode: 2840,
            languageCode: "en",
            depth: 10,
          }),
      }),
    ).rejects.toBeInstanceOf(HybridApiError);

    // 4. Mid-flight connection drop (requestSent unknown) -> NEVER fails over
    fake.queueThrow(new Error("socket hang up"));
    await expect(
      executeWithProviderFailover({
        route,
        run: (provider) =>
          provider.organicSerp({
            keyword: "seo",
            locationCode: 2840,
            languageCode: "en",
            depth: 10,
          }),
      }),
    ).rejects.toBeInstanceOf(HybridApiError);
  });
});
