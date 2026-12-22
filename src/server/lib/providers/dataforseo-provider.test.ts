import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("cloudflare:workers", () => ({ env: {} }));

import { AppError } from "@/server/lib/errors";
import {
  DataforseoChargedTaskError,
  parseTaskItems,
} from "@/server/lib/dataforseo/envelope";
import { buildProviderCacheKey } from "@/server/lib/r2-cache";
import { dataforseoProvider } from "./dataforseo-provider";
import { getSeoDataProvider, registerSeoDataProvider } from "./registry";

describe("PR 2: provider interface, provenance cache & billing safety", () => {
  it("tags provider cache keys so dataforseo and hybridapi never collide", async () => {
    const dfsKey = await buildProviderCacheKey("serp:analysis", "dataforseo", {
      keyword: "seo tools",
      depth: 20,
    });
    const hybridKey = await buildProviderCacheKey(
      "serp:analysis",
      "hybridapi",
      {
        keyword: "seo tools",
        depth: 20,
      },
    );
    expect(dfsKey).not.toBe(hybridKey);
    expect(dfsKey.startsWith("serp:analysis:")).toBe(true);
  });

  it("throws DataforseoChargedTaskError from parseTaskItems when task was billed", () => {
    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      expect(() =>
        parseTaskItems(
          "ranked_keywords",
          {
            status_code: 20000,
            status_message: "Ok.",
            path: [
              "v3",
              "dataforseo_labs",
              "google",
              "ranked_keywords",
              "live",
            ],
            cost: 0.015,
            result: [{ items: [{ badField: true }] }],
          },
          z.object({ keyword: z.string() }),
        ),
      ).toThrow(DataforseoChargedTaskError);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("classifies DataForSEO failover errors conservatively", () => {
    expect(
      dataforseoProvider.classifyError(new AppError("DATAFORSEO_AUTH_FAILED")),
    ).toBe("non_billed_failover");
    expect(
      dataforseoProvider.classifyError(new AppError("BACKLINKS_BILLING_ISSUE")),
    ).toBe("non_billed_failover");
    expect(dataforseoProvider.classifyError(new AppError("RATE_LIMITED"))).toBe(
      "non_billed_failover",
    );
    expect(
      dataforseoProvider.classifyError(new AppError("UPSTREAM_UNAVAILABLE")),
    ).toBe("uncertain_no_failover");
    expect(
      dataforseoProvider.classifyError(
        new DataforseoChargedTaskError(
          "charged",
          { path: ["v3", "serp"], costUsd: 0.002 },
          false,
        ),
      ),
    ).toBe("uncertain_no_failover");
  });

  it("resolves registered DataForSEO provider from registry", () => {
    registerSeoDataProvider(dataforseoProvider);
    const provider = getSeoDataProvider("dataforseo");
    expect(provider.id).toBe("dataforseo");
    expect(provider.supports("organic_serp")).toBe(true);
    expect(provider.estimateUsd("lighthouse")).toBeGreaterThan(0);
  });
});
