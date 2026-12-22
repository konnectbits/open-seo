/**
 * Offline test stand-in for HybridAPI (formerly YepAPI).
 * Ported from konnectbits/openseo apps/api/src/testing/fake-yepapi.ts
 * (MIT, Copyright (c) 2026 OpenSEO contributors).
 *
 * Accepts both new `ha_sk_*` keys and legacy `yep_sk_*` keys.
 * Zero network calls required; returns deterministic fixture data.
 */
import type { HybridFetchLike, HybridFetchResponseLike } from "./client";

export interface QueuedHybridFailure {
  status: number;
  code: string;
  message: string;
}

export interface FakeHybridApiServer {
  fetch: HybridFetchLike;
  requests: Array<{
    path: string;
    method: string;
    body: Record<string, unknown>;
  }>;
  queueFailure(failure: QueuedHybridFailure): void;
  queueThrow(error: Error): void;
}

function makeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): HybridFetchResponseLike {
  const lowerHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => lowerHeaders[name.toLowerCase()] ?? null,
    },
    text: async () => JSON.stringify(body),
  };
}

function buildFixture(
  path: string,
  body: Record<string, unknown>,
): Record<string, unknown> {
  switch (path) {
    case "/v1/serp/google": {
      const depth =
        typeof body.depth === "number" ? Math.min(100, body.depth) : 10;
      const query = typeof body.query === "string" ? body.query : "seo";
      const pagesFetched = Math.ceil(depth / 10);
      const results = Array.from({ length: depth }, (_, i) => ({
        position: i + 1,
        type: "organic",
        title: `${query} — result ${i + 1}`,
        url: `https://example${(i % 5) + 1}.com/${query.replace(/\s+/g, "-")}`,
        description: "Deterministic HybridAPI fixture result.",
        domain: `example${(i % 5) + 1}.com`,
      }));
      return { query, totalResults: 123456, pagesFetched, results };
    }
    case "/v1/seo/keywords":
    case "/v1/seo/keywords/overview":
    case "/v1/seo/keywords/ideas":
    case "/v1/seo/keywords/related": {
      const keywords = Array.isArray(body.keywords)
        ? body.keywords.filter((k): k is string => typeof k === "string")
        : [typeof body.keyword === "string" ? body.keyword : "seo"];
      return {
        keywords: keywords.map((kw, i) => ({
          keyword: kw,
          volume: 1000 + i * 250,
          cpc: 1.5,
          competition: 0.45,
          difficulty: 32,
          intent: "commercial",
          trend: [{ month: "2026-12", volume: 1000 + i * 250 }],
        })),
      };
    }
    case "/v1/seo/domain/overview":
    case "/v1/seo/domain/rank-overview":
      return {
        target: typeof body.domain === "string" ? body.domain : "example.com",
        organic: { keywords: 3120, traffic: 48210, trafficCost: 91000 },
      };
    case "/v1/seo/domain/keywords":
      return {
        totalCount: 1,
        keywords: [
          {
            keyword: "seo tool",
            volume: 2400,
            cpc: 2.1,
            difficulty: 35,
            position: 4,
            traffic: 320,
            url: "https://example.com/seo-tool",
          },
        ],
      };
    case "/v1/seo/domain/top-pages":
    case "/v1/seo/domain/pages":
      return {
        totalCount: 1,
        pages: [
          {
            url: "https://example.com/seo-tool",
            traffic: 1420,
            keywords: 48,
          },
        ],
      };
    case "/v1/seo/competitors/serp":
      return {
        competitors: [
          {
            domain: "competitor.example",
            avgPosition: 5.2,
            medianPosition: 4,
            visibility: 0.42,
            traffic: 18500,
            keywords: 210,
          },
        ],
      };
    case "/v1/seo/backlinks/summary":
      return {
        target: typeof body.target === "string" ? body.target : "example.com",
        totalBacklinks: 15400,
        referringDomains: 1280,
        referringPages: 9800,
        brokenBacklinks: 140,
        spamScore: 7,
        rank: 62,
      };
    case "/v1/seo/backlinks/list":
      return {
        totalCount: 1,
        backlinks: [
          {
            domainFrom: "blog.example",
            urlFrom: "https://blog.example/post",
            urlTo: "https://example.com/",
            anchor: "Example",
            dofollow: true,
            rank: 54,
          },
        ],
      };
    case "/v1/seo/backlinks/referring-domains":
      return {
        totalCount: 1,
        domains: [
          {
            domain: "blog.example",
            backlinks: 12,
            referringPages: 4,
            rank: 54,
          },
        ],
      };
    case "/v1/seo/backlinks/pages":
      return {
        totalCount: 1,
        pages: [
          {
            page: "https://example.com/",
            backlinks: 240,
            referringDomains: 85,
            rank: 62,
          },
        ],
      };
    case "/v1/seo/backlinks/history":
      return {
        history: [
          {
            date: "2026-12-01",
            rank: 62,
            backlinks: 15400,
            referringDomains: 1280,
          },
        ],
      };
    case "/v1/seo/onpage/lighthouse":
      return {
        url: typeof body.url === "string" ? body.url : "https://example.com",
        performance: 92,
        accessibility: 96,
        bestPractices: 100,
        seo: 98,
      };
    case "/v1/maps/search":
      return {
        places: [
          {
            place_id: "ChIJ_lagos_1",
            name: "BitSEO Agency Lagos",
            address: "Victoria Island, Lagos, Nigeria",
            rating: 4.9,
            reviews_count: 142,
            category: "Marketing Agency",
          },
        ],
      };
    case "/v1/scrape":
    case "/v1/scrape/js":
      return {
        url: typeof body.url === "string" ? body.url : "https://example.com",
        html: "<html><head><title>Scraped Page</title></head><body><h1>Hello</h1></body></html>",
        markdown: "# Hello\nScraped content from HybridAPI.",
      };
    case "/v1/instagram/user":
      return {
        username: typeof body.username === "string" ? body.username : "bitseo",
        full_name: "BitSEO Nigeria",
        followers: 24500,
        following: 310,
        posts_count: 184,
        verified: true,
        biography: "SEO & Growth Intelligence for African teams.",
      };
    case "/v1/tiktok/search":
      return {
        videos: [
          {
            id: "tt_1",
            author: "bitseo_ng",
            description: "How to rank #1 on Google Nigeria",
            views: 48200,
            likes: 3100,
          },
        ],
      };
    case "/v1/twitter/user-tweets":
    case "/v1/twitter/search":
      return {
        tweets: [
          {
            id: "tw_1",
            author: "bitseo",
            text: "Local SEO & AI Visibility tips for 2026.",
            likes: 120,
            retweets: 34,
          },
        ],
      };
    case "/v1/youtube/search":
      return {
        videos: [
          {
            id: "yt_1",
            title: "Complete SEO Tutorial for Nigerian Businesses",
            channel: "BitSEO Academy",
            views: 19400,
            url: "https://www.youtube.com/watch?v=yt_1",
          },
        ],
      };
    default:
      return {};
  }
}

export function createFakeHybridApi(): FakeHybridApiServer {
  const requests: FakeHybridApiServer["requests"] = [];
  const failures: QueuedHybridFailure[] = [];
  const thrownErrors: Error[] = [];

  const fakeFetch: HybridFetchLike = async (input, init) => {
    const url = new URL(input);
    const apiKey = init?.headers?.["x-api-key"] ?? "";
    const parsedBody: unknown = init?.body ? JSON.parse(init.body) : {};
    const body =
      typeof parsedBody === "object" &&
      parsedBody !== null &&
      !Array.isArray(parsedBody)
        ? Object.fromEntries(Object.entries(parsedBody))
        : {};
    requests.push({
      path: url.pathname,
      method: init?.method ?? "GET",
      body,
    });

    const nextThrow = thrownErrors.shift();
    if (nextThrow) {
      throw nextThrow;
    }

    if (!apiKey.startsWith("ha_sk_") && !apiKey.startsWith("yep_sk_")) {
      return makeResponse(401, {
        ok: false,
        error: { code: "INVALID_API_KEY", message: "Invalid API key" },
      });
    }

    const nextFailure = failures.shift();
    if (nextFailure) {
      return makeResponse(nextFailure.status, {
        ok: false,
        error: { code: nextFailure.code, message: nextFailure.message },
      });
    }

    return makeResponse(200, {
      ok: true,
      request_id: `req_fake_${requests.length}`,
      data: buildFixture(url.pathname, body),
    });
  };

  return {
    fetch: fakeFetch,
    requests,
    queueFailure(failure) {
      failures.push(failure);
    },
    queueThrow(error) {
      thrownErrors.push(error);
    },
  };
}
