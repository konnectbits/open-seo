import { AppError } from "@/server/lib/errors";
import { DataforseoChargedTaskError } from "@/server/lib/dataforseo/envelope";
/* oxlint-disable openseo/billing-imports -- provider adapter returns billing metadata for meterProviderCalls */
import {
  fetchBacklinksHistory,
  fetchBacklinksRows,
  fetchBacklinksSummary,
  fetchDomainPagesSummary,
  fetchReferringDomains,
} from "@/server/lib/dataforseo/backlinks";
import {
  fetchDomainRankOverview,
  fetchKeywordIdeas,
  fetchKeywordOverview,
  fetchRankedKeywords,
  fetchRelatedKeywords,
  fetchRelevantPages,
  fetchSerpCompetitors,
} from "@/server/lib/dataforseo/labs";
import { fetchLighthouseResult } from "@/server/lib/dataforseo/lighthouse";
import { fetchLiveSerp } from "@/server/lib/dataforseo/serp";
/* oxlint-enable openseo/billing-imports */
import { LIGHTHOUSE_LIVE_USD } from "@/shared/audit-schedule";
import {
  costPerSerpRead,
  serpKeywordCostMultiplier,
} from "@/shared/rank-tracking";
import type {
  ProviderExecutionResult,
  ProviderFailureKind,
  SeoDataProvider,
  SeoFeature,
} from "./types";

function tagDataforseo<T>(response: {
  data: T;
  billing: { path: string[]; costUsd: number };
}): ProviderExecutionResult<T> {
  return {
    provider: "dataforseo",
    data: response.data,
    billing: {
      path: response.billing.path,
      costUsd: response.billing.costUsd,
      costEstimated: false,
    },
  };
}

/**
 * Classifies DataForSEO errors for safe failover:
 * only confirmed non-billed errors (`DATAFORSEO_AUTH_FAILED`,
 * `BACKLINKS_BILLING_ISSUE`, `AI_SEARCH_BILLING_ISSUE`, `RATE_LIMITED`) allow failover.
 */
function classifyDataforseoError(error: unknown): ProviderFailureKind {
  if (error instanceof DataforseoChargedTaskError) {
    return error.billing.costUsd > 0 ? "uncertain_no_failover" : "terminal";
  }
  if (error instanceof AppError) {
    if (
      error.code === "DATAFORSEO_AUTH_FAILED" ||
      error.code === "BACKLINKS_BILLING_ISSUE" ||
      error.code === "AI_SEARCH_BILLING_ISSUE" ||
      error.code === "RATE_LIMITED"
    ) {
      return "non_billed_failover";
    }
    if (error.code === "VALIDATION_ERROR") {
      return "terminal";
    }
  }
  return "uncertain_no_failover";
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value));
  }
  return {};
}

function readString(
  rec: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const val = rec[key];
  return typeof val === "string" ? val : fallback;
}

function readNumber(
  rec: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const val = rec[key];
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function readBoolean(rec: Record<string, unknown>, key: string): boolean {
  return rec[key] === true;
}

function readStringArray(rec: Record<string, unknown>, key: string): string[] {
  const val = rec[key];
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string");
}

const LABS_TASK_USD = 0.012;
const LABS_ROW_USD = 0.00012;
const BACKLINKS_TASK_USD = 0.024;
const BACKLINKS_ROW_USD = 0.000036;

function labsUsd(rows: number, clickstream: boolean): number {
  return (LABS_TASK_USD + rows * LABS_ROW_USD) * (clickstream ? 2 : 1);
}

function backlinksUsd(rows: number): number {
  return BACKLINKS_TASK_USD + rows * BACKLINKS_ROW_USD;
}

function estimateDataforseoUsd(feature: SeoFeature, params?: unknown): number {
  const input = asRecord(params);
  const limit = readNumber(input, "limit", 100);
  const clickstream = readBoolean(input, "includeClickstreamData");

  switch (feature) {
    case "organic_serp":
    case "rank_tracking": {
      const depth = Math.ceil(readNumber(input, "depth", 10) / 10) * 10;
      const keyword = readString(input, "keyword", "");
      return costPerSerpRead(depth) * serpKeywordCostMultiplier(keyword);
    }
    case "keyword_metrics":
      return labsUsd(readStringArray(input, "keywords").length, clickstream);
    case "keyword_ideas":
    case "keyword_related":
      return labsUsd(limit, clickstream);
    case "domain_overview":
      return labsUsd(1, false);
    case "domain_ranked_keywords":
    case "domain_relevant_pages":
    case "serp_competitors":
      return labsUsd(limit, false);
    case "backlinks_summary":
      return backlinksUsd(1);
    case "backlinks_list":
    case "backlinks_referring_domains":
    case "backlinks_top_pages":
      return backlinksUsd(limit);
    case "backlinks_history": {
      const from = Date.parse(readString(input, "dateFrom", "2026-01-01"));
      const to = Date.parse(readString(input, "dateTo", "2026-01-31"));
      const days =
        Number.isFinite(from) && Number.isFinite(to)
          ? Math.max(1, Math.floor((to - from) / 86_400_000) + 1)
          : 31;
      return backlinksUsd(days);
    }
    case "lighthouse":
      return LIGHTHOUSE_LIVE_USD;
  }
}

export const dataforseoProvider: SeoDataProvider = {
  id: "dataforseo",
  supports: () => true,
  estimateUsd: estimateDataforseoUsd,
  classifyError: classifyDataforseoError,
  async organicSerp(query) {
    return tagDataforseo(await fetchLiveSerp(query));
  },
  async keywordOverview(input) {
    return tagDataforseo(await fetchKeywordOverview(input));
  },
  async keywordIdeas(input) {
    return tagDataforseo(await fetchKeywordIdeas(input));
  },
  async relatedKeywords(input) {
    return tagDataforseo(await fetchRelatedKeywords(input));
  },
  async domainOverview(input) {
    return tagDataforseo(await fetchDomainRankOverview(input));
  },
  async domainRankedKeywords(input) {
    return tagDataforseo(await fetchRankedKeywords(input));
  },
  async domainRelevantPages(input) {
    return tagDataforseo(await fetchRelevantPages(input));
  },
  async serpCompetitors(input) {
    return tagDataforseo(await fetchSerpCompetitors(input));
  },
  async backlinksSummary(input) {
    return tagDataforseo(await fetchBacklinksSummary(input));
  },
  async backlinksList(input) {
    return tagDataforseo(await fetchBacklinksRows(input));
  },
  async backlinksReferringDomains(input) {
    return tagDataforseo(await fetchReferringDomains(input));
  },
  async backlinksTopPages(input) {
    return tagDataforseo(await fetchDomainPagesSummary(input));
  },
  async backlinksHistory(input) {
    return tagDataforseo(await fetchBacklinksHistory(input));
  },
  async lighthouse(input) {
    return tagDataforseo(await fetchLighthouseResult(input));
  },
};
