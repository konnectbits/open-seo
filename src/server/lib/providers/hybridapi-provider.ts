import { AppError } from "@/server/lib/errors";
import {
  createHybridApiClient,
  type HybridApiClient,
} from "@/server/lib/hybridapi/client";
import { HybridApiError } from "@/server/lib/hybridapi/errors";
import {
  estimateHybridApiUsd,
  type HybridApiEndpoint,
} from "@/server/lib/hybridapi/pricing";
import {
  asArray,
  asRecord,
  mapBacklinksHistory,
  mapBacklinksList,
  mapBacklinksTopPages,
  mapRankedKeywords,
  mapReferringDomains,
  mapRelevantPages,
  mapSerpCompetitors,
  num,
  optNum,
  optStr,
  str,
} from "./hybridapi-mappers";
import type { ProviderFailureKind, SeoDataProvider, SeoFeature } from "./types";

const FEATURE_TO_HYBRID_ENDPOINT: Partial<
  Record<SeoFeature, HybridApiEndpoint>
> = {
  organic_serp: "/v1/serp/google",
  rank_tracking: "/v1/serp/google",
  keyword_metrics: "/v1/seo/keywords",
  keyword_ideas: "/v1/seo/keywords/ideas",
  keyword_related: "/v1/seo/keywords/related",
  domain_overview: "/v1/seo/domain/overview",
  domain_ranked_keywords: "/v1/seo/domain/keywords",
  domain_relevant_pages: "/v1/seo/domain/top-pages",
  serp_competitors: "/v1/seo/competitors/serp",
  backlinks_summary: "/v1/seo/backlinks/summary",
  backlinks_list: "/v1/seo/backlinks/list",
  backlinks_referring_domains: "/v1/seo/backlinks/referring-domains",
  backlinks_top_pages: "/v1/seo/backlinks/pages",
  backlinks_history: "/v1/seo/backlinks/history",
};

function classifyHybridApiError(error: unknown): ProviderFailureKind {
  if (error instanceof HybridApiError) {
    if (error.isSafeFailover) return "non_billed_failover";
    if (error.isValidation) return "terminal";
    return "uncertain_no_failover";
  }
  return "uncertain_no_failover";
}

function supportsHybridFeature(feature: SeoFeature, params?: unknown): boolean {
  if (!FEATURE_TO_HYBRID_ENDPOINT[feature]) return false;
  const input = asRecord(params);
  // Complex DataForSEO 8-tuple filter expressions stay on DataForSEO.
  if (Array.isArray(input.filters) && input.filters.length > 0) return false;
  return true;
}

function estimateHybridFeatureUsd(
  feature: SeoFeature,
  params?: unknown,
): number {
  const endpoint = FEATURE_TO_HYBRID_ENDPOINT[feature];
  if (!endpoint) return 0;
  return estimateHybridApiUsd(endpoint, asRecord(params));
}

function unsupportedHybridFeature(feature: SeoFeature): never {
  throw new AppError(
    "UPSTREAM_UNAVAILABLE",
    `HybridAPI adapter does not support ${feature} in this mode`,
  );
}

export function createHybridApiSeoProvider(
  client: HybridApiClient,
): SeoDataProvider {
  return {
    id: "hybridapi",
    supports: supportsHybridFeature,
    estimateUsd: estimateHybridFeatureUsd,
    classifyError: classifyHybridApiError,

    async organicSerp(query) {
      const res = await client.call("/v1/serp/google", {
        query: query.keyword,
        depth: query.depth ?? 10,
        device: query.device ?? "desktop",
        location_code: query.locationCode,
        language_code: query.languageCode,
      });
      const items = asArray(res.data.results).map((row, idx) => ({
        type: str(row.type, "organic"),
        rank_absolute: num(row.position, idx + 1),
        rank_group: num(row.position, idx + 1),
        title: str(row.title),
        url: str(row.url),
        domain: str(row.domain),
        description: str(row.description),
        is_paid: row.type === "paid",
      }));
      return {
        provider: "hybridapi",
        data: items,
        billing: {
          path: ["v1", "serp", "google"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async keywordOverview(input) {
      const res = await client.call("/v1/seo/keywords", {
        keywords: input.keywords,
        location_code: input.locationCode,
        language_code: input.languageCode,
        include_clickstream: input.includeClickstreamData === true,
      });
      const rows = asArray(res.data.keywords).map((row) => ({
        keyword: str(row.keyword),
        searchVolume: optNum(row.volume),
        cpc: optNum(row.cpc),
        competition: optNum(row.competition),
        keywordDifficulty: optNum(row.difficulty),
        intent: optStr(row.intent),
        monthlySearches: asArray(row.trend).map((point) => {
          const [y, m] = str(point.month, "2026-01").split("-");
          return {
            year: Number(y) || 2026,
            month: Number(m) || 1,
            searchVolume: num(point.volume, 0),
          };
        }),
      }));
      return {
        provider: "hybridapi",
        data: rows,
        billing: {
          path: ["v1", "seo", "keywords", "overview"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async keywordIdeas(input) {
      const res = await client.call("/v1/seo/keywords/ideas", {
        keyword: input.keyword,
        location_code: input.locationCode,
        language_code: input.languageCode,
        limit: input.limit,
      });
      const rows = asArray(res.data.keywords).map((row) => ({
        keyword: str(row.keyword),
        keyword_info: {
          search_volume: optNum(row.volume),
          cpc: optNum(row.cpc),
          competition: optNum(row.competition),
          competition_level: optStr(row.competitionLevel),
          monthly_searches: [],
        },
        keyword_properties: {
          keyword_difficulty: optNum(row.difficulty),
        },
        search_intent_info: {
          main_intent: optStr(row.intent),
        },
      }));
      return {
        provider: "hybridapi",
        data: rows,
        billing: {
          path: ["v1", "seo", "keywords", "ideas"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async relatedKeywords(input) {
      const res = await client.call("/v1/seo/keywords/related", {
        keyword: input.keyword,
        location_code: input.locationCode,
        language_code: input.languageCode,
        limit: input.limit,
        include_clickstream: input.includeClickstreamData === true,
      });
      const items = asArray(res.data.keywords).map((row) => ({
        keyword_data: {
          keyword: str(row.keyword),
          keyword_info: {
            search_volume: optNum(row.volume),
            cpc: optNum(row.cpc),
            competition: optNum(row.competition),
            competition_level: optStr(row.competitionLevel),
            monthly_searches: [],
          },
          keyword_properties: {
            keyword_difficulty: optNum(row.difficulty),
          },
          search_intent_info: {
            main_intent: optStr(row.intent),
          },
        },
        related_keywords: [],
      }));
      return {
        provider: "hybridapi",
        data: items,
        billing: {
          path: ["v1", "seo", "keywords", "related"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async domainOverview(input) {
      const res = await client.call("/v1/seo/domain/overview", {
        domain: input.target,
        target: input.target,
        location_code: input.locationCode,
        language_code: input.languageCode,
      });
      const organic = asRecord(res.data.organic);
      return {
        provider: "hybridapi",
        data: [
          {
            metrics: {
              organic: {
                etv: num(organic.traffic, 0),
                count: num(organic.keywords, 0),
              },
            },
          },
        ],
        billing: {
          path: ["v1", "seo", "domain", "rank-overview"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async domainRankedKeywords(input) {
      const res = await client.call("/v1/seo/domain/keywords", {
        domain: input.target,
        location_code: input.locationCode,
        language_code: input.languageCode,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        provider: "hybridapi",
        data: mapRankedKeywords(res.data),
        billing: {
          path: ["v1", "seo", "domain", "keywords"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async domainRelevantPages(input) {
      const res = await client.call("/v1/seo/domain/top-pages", {
        domain: input.target,
        target: input.target,
        location_code: input.locationCode,
        language_code: input.languageCode,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        provider: "hybridapi",
        data: mapRelevantPages(res.data),
        billing: {
          path: ["v1", "seo", "domain", "pages"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async serpCompetitors(input) {
      const res = await client.call("/v1/seo/competitors/serp", {
        keywords: input.keywords,
        location_code: input.locationCode,
        language_code: input.languageCode,
        limit: input.limit,
      });
      return {
        provider: "hybridapi",
        data: mapSerpCompetitors(res.data),
        billing: {
          path: ["v1", "seo", "competitors", "serp"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async backlinksSummary(input) {
      const res = await client.call("/v1/seo/backlinks/summary", {
        target: input.target,
      });
      return {
        provider: "hybridapi",
        data: {
          rank: optNum(res.data.rank),
          backlinks: optNum(res.data.totalBacklinks),
          referring_domains: optNum(res.data.referringDomains),
          referring_pages: optNum(res.data.referringPages),
          broken_backlinks: optNum(res.data.brokenBacklinks),
          backlinks_spam_score: optNum(res.data.spamScore),
          target_spam_score: optNum(res.data.spamScore),
        },
        billing: {
          path: ["v1", "seo", "backlinks", "summary"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async backlinksList(input) {
      const res = await client.call("/v1/seo/backlinks/list", {
        target: input.target,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        provider: "hybridapi",
        data: mapBacklinksList(res.data),
        billing: {
          path: ["v1", "seo", "backlinks", "list"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async backlinksReferringDomains(input) {
      const res = await client.call("/v1/seo/backlinks/referring-domains", {
        target: input.target,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        provider: "hybridapi",
        data: mapReferringDomains(res.data),
        billing: {
          path: ["v1", "seo", "backlinks", "referring-domains"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async backlinksTopPages(input) {
      const res = await client.call("/v1/seo/backlinks/pages", {
        target: input.target,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        provider: "hybridapi",
        data: mapBacklinksTopPages(res.data),
        billing: {
          path: ["v1", "seo", "backlinks", "pages"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async backlinksHistory(input) {
      const res = await client.call("/v1/seo/backlinks/history", {
        target: input.target,
        date_from: input.dateFrom,
        date_to: input.dateTo,
      });
      return {
        provider: "hybridapi",
        data: mapBacklinksHistory(res.data),
        billing: {
          path: ["v1", "seo", "backlinks", "history"],
          costUsd: res.costUsd,
          costEstimated: true,
        },
      };
    },

    async lighthouse() {
      return unsupportedHybridFeature("lighthouse");
    },
  };
}

export function createHybridApiProviderFromEnv(
  apiKey: string,
  baseUrl?: string,
): SeoDataProvider {
  return createHybridApiSeoProvider(createHybridApiClient({ apiKey, baseUrl }));
}
