import type {
  fetchBacklinksHistory,
  fetchBacklinksRows,
  fetchBacklinksSummary,
  fetchDomainPagesSummary,
  fetchReferringDomains,
} from "@/server/lib/dataforseo/backlinks";
import type {
  fetchDomainRankOverview,
  fetchKeywordIdeas,
  fetchKeywordOverview,
  fetchRankedKeywords,
  fetchRelatedKeywords,
  fetchRelevantPages,
  fetchSerpCompetitors,
} from "@/server/lib/dataforseo/labs";
import type { fetchLighthouseResult } from "@/server/lib/dataforseo/lighthouse";
import type { fetchLiveSerp } from "@/server/lib/dataforseo/serp";

type FetcherInput<F extends (input: never) => unknown> = Parameters<F>[0];
type FetcherData<F extends (...args: never[]) => Promise<{ data: unknown }>> =
  Awaited<ReturnType<F>>["data"];

export type SeoProviderId = "dataforseo" | "hybridapi" | "cloro";

export type SeoFeature =
  | "organic_serp"
  | "rank_tracking"
  | "keyword_metrics"
  | "keyword_ideas"
  | "keyword_related"
  | "domain_overview"
  | "domain_ranked_keywords"
  | "domain_relevant_pages"
  | "serp_competitors"
  | "backlinks_summary"
  | "backlinks_list"
  | "backlinks_referring_domains"
  | "backlinks_top_pages"
  | "backlinks_history"
  | "lighthouse";

export interface ProviderBillingInfo {
  path: string[];
  costUsd: number;
  costEstimated?: boolean;
}

export interface ProviderExecutionResult<T> {
  provider: SeoProviderId;
  data: T;
  billing: ProviderBillingInfo;
}

/**
 * Classification of provider errors for failover safety:
 * - `non_billed_failover`: provider provably did NOT bill (bad key, zero balance,
 *   account frozen, 429 rate limit, or pre-send connection error). Safe to fail over.
 * - `uncertain_no_failover`: timeout, connection drop mid-flight, malformed 2xx,
 *   or 5xx where provider may have billed. NEVER retry or fail over automatically.
 * - `terminal`: validation / 4xx client error that will fail on any provider.
 */
export type ProviderFailureKind =
  | "non_billed_failover"
  | "uncertain_no_failover"
  | "terminal";

export interface SeoDataProvider {
  readonly id: SeoProviderId;
  supports(feature: SeoFeature, params?: unknown): boolean;
  estimateUsd(feature: SeoFeature, params?: unknown): number;
  classifyError(error: unknown): ProviderFailureKind;
  organicSerp(
    query: FetcherInput<typeof fetchLiveSerp>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchLiveSerp>>>;
  keywordOverview(
    input: FetcherInput<typeof fetchKeywordOverview>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchKeywordOverview>>>;
  keywordIdeas(
    input: FetcherInput<typeof fetchKeywordIdeas>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchKeywordIdeas>>>;
  relatedKeywords(
    input: FetcherInput<typeof fetchRelatedKeywords>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchRelatedKeywords>>>;
  domainOverview(
    input: FetcherInput<typeof fetchDomainRankOverview>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchDomainRankOverview>>
  >;
  domainRankedKeywords(
    input: FetcherInput<typeof fetchRankedKeywords>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchRankedKeywords>>>;
  domainRelevantPages(
    input: FetcherInput<typeof fetchRelevantPages>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchRelevantPages>>>;
  serpCompetitors(
    input: FetcherInput<typeof fetchSerpCompetitors>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchSerpCompetitors>>>;
  backlinksSummary(
    input: FetcherInput<typeof fetchBacklinksSummary>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchBacklinksSummary>>
  >;
  backlinksList(
    input: FetcherInput<typeof fetchBacklinksRows>,
  ): Promise<ProviderExecutionResult<FetcherData<typeof fetchBacklinksRows>>>;
  backlinksReferringDomains(
    input: FetcherInput<typeof fetchReferringDomains>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchReferringDomains>>
  >;
  backlinksTopPages(
    input: FetcherInput<typeof fetchDomainPagesSummary>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchDomainPagesSummary>>
  >;
  backlinksHistory(
    input: FetcherInput<typeof fetchBacklinksHistory>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchBacklinksHistory>>
  >;
  lighthouse(
    input: FetcherInput<typeof fetchLighthouseResult>,
  ): Promise<
    ProviderExecutionResult<FetcherData<typeof fetchLighthouseResult>>
  >;
}
