import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHybridApiClient } from "@/server/lib/hybridapi/client";
import { createFakeHybridApi } from "@/server/lib/hybridapi/fake-hybridapi";

vi.mock("cloudflare:workers", () => ({ env: {} }));

import { clearSocialQueryCache, executeSocialQuery } from "./hybrid-social";

function makeFake() {
  const fake = createFakeHybridApi();
  const client = createHybridApiClient({
    apiKey: "ha_sk_test_1234",
    fetch: fake.fetch,
  });
  return { fake, client };
}

describe("HybridAPI Social, Maps & Web Inspector gating and caching", () => {
  beforeEach(() => {
    clearSocialQueryCache();
  });

  it("enforces separate client_social_apis_enabled switch independently from client_hybridapi_enabled", async () => {
    const { client } = makeFake();
    const flags = {
      clientHybridApiEnabled: true,
      clientSocialApisEnabled: false,
    };
    const proActor = {
      organizationId: "org_pro",
      planId: "pro",
      isPlatformAdmin: false,
    };

    const socialRes = await executeSocialQuery(
      { platform: "instagram", action: "user", query: "@bitseo" },
      proActor,
      { flags, client },
    );
    expect(socialRes.ok).toBe(false);
    if (!socialRes.ok) {
      expect(socialRes.code).toBe("SOCIAL_APIS_DISABLED");
    }

    // Maps still works even when Social APIs are paused.
    const mapsRes = await executeSocialQuery(
      { platform: "maps", action: "search", query: "agency lagos" },
      proActor,
      { flags, client },
    );
    expect(mapsRes.ok).toBe(true);
    if (mapsRes.ok) {
      expect(mapsRes.endpoint).toBe("/v1/maps/search");
    }
  });

  it("restricts Social channels to Pro & Agency while allowing Starter on Maps & Web Inspector", async () => {
    const { client } = makeFake();
    const flags = {
      clientHybridApiEnabled: true,
      clientSocialApisEnabled: true,
    };
    const starterActor = {
      organizationId: "org_starter",
      planId: "starter",
      isPlatformAdmin: false,
    };

    const blockedSocial = await executeSocialQuery(
      { platform: "tiktok", action: "search", query: "seo lagos" },
      starterActor,
      { flags, client },
    );
    expect(blockedSocial.ok).toBe(false);
    if (!blockedSocial.ok) {
      expect(blockedSocial.status).toBe(402);
      expect(blockedSocial.code).toBe("PLAN_UPGRADE_REQUIRED");
    }

    const allowedMaps = await executeSocialQuery(
      { platform: "maps", action: "search", query: "agency lagos" },
      starterActor,
      { flags, client },
    );
    expect(allowedMaps.ok).toBe(true);

    const allowedScrape = await executeSocialQuery(
      { platform: "scrape", action: "markdown", query: "https://example.com" },
      starterActor,
      { flags, client },
    );
    expect(allowedScrape.ok).toBe(true);
  });

  it("caches responses for 24h and allows Platform Admin regardless of plan/switches", async () => {
    const { fake, client } = makeFake();
    const adminActor = {
      organizationId: "org_admin",
      planId: "free",
      isPlatformAdmin: true,
    };
    const flags = {
      clientHybridApiEnabled: false,
      clientSocialApisEnabled: false,
    };

    const first = await executeSocialQuery(
      { platform: "instagram", action: "user", query: "@bitseo" },
      adminActor,
      { flags, client },
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.cached).toBe(false);
      expect(first.costUsd).toBeGreaterThan(0);
    }

    const second = await executeSocialQuery(
      { platform: "instagram", action: "user", query: "@bitseo" },
      adminActor,
      { flags, client },
    );
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.cached).toBe(true);
      expect(second.costUsd).toBe(0);
    }
    expect(fake.requests).toHaveLength(1);
  });
});
