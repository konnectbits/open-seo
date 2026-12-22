/**
 * HybridAPI (formerly YepAPI) pricing rules & estimators.
 * Ported from konnectbits/openseo packages/yepapi (MIT, Copyright (c) 2026 OpenSEO contributors).
 */

export type HybridApiEndpoint =
  | "/v1/serp/google"
  | "/v1/serp/google-ai-mode"
  | "/v1/seo/keywords"
  | "/v1/seo/keywords/overview"
  | "/v1/seo/keywords/ideas"
  | "/v1/seo/keywords/related"
  | "/v1/seo/domain/overview"
  | "/v1/seo/domain/rank-overview"
  | "/v1/seo/domain/keywords"
  | "/v1/seo/domain/top-pages"
  | "/v1/seo/domain/pages"
  | "/v1/seo/competitors/serp"
  | "/v1/seo/backlinks/summary"
  | "/v1/seo/backlinks/list"
  | "/v1/seo/backlinks/referring-domains"
  | "/v1/seo/backlinks/pages"
  | "/v1/seo/backlinks/history"
  | "/v1/seo/onpage/instant"
  | "/v1/seo/onpage/lighthouse"
  | "/v1/seo/ai/chatgpt"
  | "/v1/maps/search"
  | "/v1/maps/details"
  | "/v1/maps/reviews"
  | "/v1/scrape"
  | "/v1/scrape/js"
  | "/v1/scrape/stealth"
  | "/v1/scrape/extract"
  | "/v1/scrape/screenshot"
  | "/v1/instagram/user"
  | "/v1/instagram/search"
  | "/v1/instagram/hashtag"
  | "/v1/instagram/user-posts"
  | "/v1/instagram/user-reels"
  | "/v1/instagram/post"
  | "/v1/tiktok/search"
  | "/v1/tiktok/search-user"
  | "/v1/tiktok/user-posts"
  | "/v1/tiktok/challenge-videos"
  | "/v1/twitter/user-tweets"
  | "/v1/twitter/users"
  | "/v1/twitter/search"
  | "/v1/youtube/search"
  | "/v1/youtube/transcript"
  | "/v1/youtube/related"
  | "/v1/youtube/channel-playlists"
  | "/v1/account/balance";

export type HybridPriceRule =
  | { kind: "free" }
  | { kind: "flat"; usd: number }
  | {
      kind: "perPage";
      usdPerPage: number;
      pageSize: number;
      defaultDepth: number;
      maxDepth: number;
    }
  | {
      kind: "volume";
      baseUsd: number;
      per100Usd: number;
      minUsd?: number;
      clickstreamDoubles?: boolean;
    };

const flat = (usd: number): HybridPriceRule => ({ kind: "flat", usd });
const volume = (
  baseUsd: number,
  per100Usd: number,
  clickstreamDoubles = false,
): HybridPriceRule => ({
  kind: "volume",
  baseUsd,
  per100Usd,
  clickstreamDoubles,
});

const SERP_PAGES: HybridPriceRule = {
  kind: "perPage",
  usdPerPage: 0.01,
  pageSize: 10,
  defaultDepth: 10,
  maxDepth: 100,
};

export const HYBRIDAPI_PRICING: Readonly<
  Record<HybridApiEndpoint, HybridPriceRule>
> = {
  "/v1/serp/google": SERP_PAGES,
  "/v1/serp/google-ai-mode": flat(0.01),
  "/v1/seo/keywords": volume(0.03, 0.03, true),
  "/v1/seo/keywords/overview": volume(0.03, 0.03, true),
  "/v1/seo/keywords/ideas": volume(0.03, 0.03),
  "/v1/seo/keywords/related": volume(0.03, 0.03, true),
  "/v1/seo/domain/overview": flat(0.04),
  "/v1/seo/domain/rank-overview": flat(0.04),
  "/v1/seo/domain/keywords": volume(0.03, 0.03),
  "/v1/seo/domain/top-pages": volume(0.03, 0.03),
  "/v1/seo/domain/pages": volume(0.03, 0.03),
  "/v1/seo/competitors/serp": volume(0.03, 0.03),
  "/v1/seo/backlinks/summary": flat(0.05),
  "/v1/seo/backlinks/list": volume(0.05, 0.01),
  "/v1/seo/backlinks/referring-domains": volume(0.05, 0.01),
  "/v1/seo/backlinks/pages": volume(0.05, 0.01),
  "/v1/seo/backlinks/history": flat(0.05),
  "/v1/seo/onpage/instant": flat(0.02),
  "/v1/seo/onpage/lighthouse": flat(0.05),
  "/v1/seo/ai/chatgpt": flat(0.02),
  "/v1/maps/search": flat(0.01),
  "/v1/maps/details": flat(0.01),
  "/v1/maps/reviews": flat(0.01),
  "/v1/scrape": flat(0.01),
  "/v1/scrape/js": flat(0.02),
  "/v1/scrape/stealth": flat(0.03),
  "/v1/scrape/extract": flat(0.01),
  "/v1/scrape/screenshot": flat(0.02),
  "/v1/instagram/user": flat(0.01),
  "/v1/instagram/search": flat(0.01),
  "/v1/instagram/hashtag": flat(0.01),
  "/v1/instagram/user-posts": flat(0.01),
  "/v1/instagram/user-reels": flat(0.01),
  "/v1/instagram/post": flat(0.01),
  "/v1/tiktok/search": flat(0.01),
  "/v1/tiktok/search-user": flat(0.01),
  "/v1/tiktok/user-posts": flat(0.01),
  "/v1/tiktok/challenge-videos": flat(0.01),
  "/v1/twitter/user-tweets": flat(0.01),
  "/v1/twitter/users": flat(0.01),
  "/v1/twitter/search": flat(0.01),
  "/v1/youtube/search": flat(0.01),
  "/v1/youtube/transcript": flat(0.01),
  "/v1/youtube/related": flat(0.01),
  "/v1/youtube/channel-playlists": flat(0.01),
  "/v1/account/balance": { kind: "free" },
};

const MICROS = 1_000_000;
const MICROS_PER_CENT = 10_000;

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function volumeUsd(
  rule: Extract<HybridPriceRule, { kind: "volume" }>,
  rows: number,
  doubled: boolean,
): number {
  const safeRows = Math.max(0, Math.floor(rows));
  const micros =
    Math.round(rule.baseUsd * MICROS) +
    Math.round((Math.round(rule.per100Usd * MICROS) * safeRows) / 100);
  const cents = Math.max(
    Math.ceil(micros / MICROS_PER_CENT),
    Math.ceil(Math.round((rule.minUsd ?? 0) * MICROS) / MICROS_PER_CENT),
  );
  return (doubled ? cents * 2 : cents) / 100;
}

function serpPages(
  rule: Extract<HybridPriceRule, { kind: "perPage" }>,
  depth: unknown,
): number {
  const requested = finite(depth) ?? rule.defaultDepth;
  const clamped = Math.min(Math.max(requested, 1), rule.maxDepth);
  return Math.ceil(clamped / rule.pageSize);
}

/** Pre-call upper-bound USD estimate (includes depth for SERP endpoints). */
export function estimateHybridApiUsd(
  endpoint: HybridApiEndpoint,
  params: Record<string, unknown> = {},
): number {
  const rule = HYBRIDAPI_PRICING[endpoint];
  switch (rule.kind) {
    case "free":
      return 0;
    case "flat":
      return rule.usd;
    case "perPage": {
      const pages = serpPages(rule, params.depth);
      return Math.round(pages * rule.usdPerPage * 100) / 100;
    }
    case "volume": {
      const doubled =
        rule.clickstreamDoubles === true && params.include_clickstream === true;
      const rows = Array.isArray(params.keywords)
        ? params.keywords.length
        : (finite(params.limit) ?? 100);
      return volumeUsd(rule, rows, doubled);
    }
  }
}

/** Post-call USD calculation from the actual HybridAPI response payload. */
export function computeHybridApiUsd(
  endpoint: HybridApiEndpoint,
  params: Record<string, unknown>,
  data: Record<string, unknown>,
): number {
  const rule = HYBRIDAPI_PRICING[endpoint];
  switch (rule.kind) {
    case "free":
      return 0;
    case "flat":
      return rule.usd;
    case "perPage": {
      const requested = serpPages(rule, params.depth);
      const fetched = finite(data.pagesFetched);
      const pages =
        fetched === undefined
          ? requested
          : Math.min(Math.max(fetched, 1), requested);
      return Math.round(pages * rule.usdPerPage * 100) / 100;
    }
    case "volume": {
      const doubled =
        rule.clickstreamDoubles === true && params.include_clickstream === true;
      const returned =
        (Array.isArray(data.keywords) ? data.keywords.length : undefined) ??
        (Array.isArray(data.pages) ? data.pages.length : undefined) ??
        (Array.isArray(data.competitors)
          ? data.competitors.length
          : undefined) ??
        (Array.isArray(data.backlinks) ? data.backlinks.length : undefined) ??
        (Array.isArray(data.referringDomains)
          ? data.referringDomains.length
          : undefined) ??
        (Array.isArray(params.keywords)
          ? params.keywords.length
          : (finite(params.limit) ?? 100));
      return volumeUsd(rule, returned, doubled);
    }
  }
}
