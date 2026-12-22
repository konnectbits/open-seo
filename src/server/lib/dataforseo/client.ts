import type { CreditFeature } from "@/shared/billing-credit-features";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  meterProviderCalls,
  postSearchBatch,
  type ResearchMeter,
  type SearchHold,
} from "@/server/billing/search";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import { dataforseoPricing } from "@/server/lib/dataforseo/pricing";
import {
  fetchBusinessListingsSearch,
  fetchMyBusinessInfo,
  fetchQuestionsAnswers,
  postGoogleReviewsTask,
  postMyBusinessUpdatesTask,
} from "@/server/lib/dataforseo/business";
import type {
  fetchBacklinksHistory,
  fetchBacklinksRows,
  fetchBacklinksSummary,
  fetchDomainPagesSummary,
  fetchReferringDomains,
} from "@/server/lib/dataforseo/backlinks";
import {
  type fetchDomainRankOverview,
  type fetchKeywordIdeas,
  type fetchKeywordOverview,
  fetchKeywordSuggestions,
  type fetchRankedKeywords,
  type fetchRelatedKeywords,
  type fetchRelevantPages,
  type fetchSerpCompetitors,
} from "@/server/lib/dataforseo/labs";
import {
  fetchAdsKeywordIdeas,
  fetchAdsSearchVolume,
} from "@/server/lib/dataforseo/google-ads";
import {
  fetchLocalSerp,
  postGoogleJobsTask,
  postLocalRankCheckTasks,
  postLocalSerpTasks,
  postSerpTask,
  type SerpTaskQuery,
  postRankCheckTasks,
} from "@/server/lib/dataforseo/serp";
import { fetchLighthouseResult } from "@/server/lib/dataforseo/lighthouse";
import { resolveGotoUrls } from "@/server/lib/dataforseo/appendix";
import { fetchLlmResponse } from "@/server/lib/dataforseo/ai";
import {
  fetchAiTrackingLiveAnswer,
  postAiTrackingTasks,
} from "@/server/lib/dataforseo/ai-tracking";
import { inDataforseoSlot } from "@/server/lib/dataforseo/request-slots";
import { executeLiveRoutedFeature } from "@/server/lib/providers/live-router";
import type {
  ProviderExecutionResult,
  SeoDataProvider,
  SeoFeature,
} from "@/server/lib/providers/types";

/**
 * Wraps a section fetcher with billing metering. Each entry on the client is
 * `meter(customer, fetchX, dataforseoPricing.section.x, defaultFeature)`,
 * which returns a function with the fetcher's own input type and resolves to
 * its unwrapped `.data`.
 *
 * `estimateRawUsd` is required: it is the upper bound reserved before the
 * call, so an entry cannot be added without a price (see pricing.ts).
 *
 * `defaultFeature` goes on the hold: Autumn keeps the hold and its settle as
 * separate events, so a feature set only at settle reads as "Other". Callers
 * can override it with `creditFeature` in the input (fetchers ignore it).
 */
function meter<I, T>(
  customer: BillingCustomerContext,
  fetcher: (input: I) => Promise<DataforseoApiResponse<T>>,
  estimateRawUsd: (input: I) => number,
  defaultFeature: CreditFeature,
): (input: I & { creditFeature?: CreditFeature }) => Promise<T> {
  return async function meterDataforseoCall(input) {
    // Leave a connection for settles. Batch calls have their own concurrency limits.
    const [result] = await meterProviderCalls(
      {
        customer,
        provider: "dataforseo",
        creditFeature: input.creditFeature ?? defaultFeature,
      },
      [
        {
          execute: () => inDataforseoSlot(() => fetcher(input)),
          estimatedUsd: estimateRawUsd(input),
        },
      ],
    );
    if (result.status === "rejected") throw result.reason;
    return result.value;
  };
}

function meterRouted<I, T>(
  customer: BillingCustomerContext,
  feature: SeoFeature,
  run: (
    provider: SeoDataProvider,
    input: I,
  ) => Promise<ProviderExecutionResult<T>>,
  estimateRawUsd: (input: I) => number,
  defaultFeature: CreditFeature,
): (input: I & { creditFeature?: CreditFeature }) => Promise<T> {
  return async function meterRoutedCall(input) {
    const [result] = await meterProviderCalls(
      {
        customer,
        provider: "dataforseo",
        creditFeature: input.creditFeature ?? defaultFeature,
      },
      [
        {
          execute: () =>
            inDataforseoSlot(() =>
              executeLiveRoutedFeature({
                feature,
                organizationId: customer.organizationId,
                params: input,
                run: (provider) => run(provider, input),
              }),
            ),
          estimatedUsd: estimateRawUsd(input),
        },
      ],
    );
    if (result.status === "rejected") throw result.reason;
    return result.value;
  };
}

export function createDataforseoClient(customer: BillingCustomerContext) {
  return {
    business: {
      businessListings: meter(
        customer,
        fetchBusinessListingsSearch,
        dataforseoPricing.business.businessListings,
        "local_seo",
      ),
      questionsAnswers: meter(
        customer,
        fetchQuestionsAnswers,
        dataforseoPricing.business.questionsAnswers,
        "local_seo",
      ),
      myBusinessInfo: meter(
        customer,
        fetchMyBusinessInfo,
        dataforseoPricing.business.myBusinessInfo,
        "local_seo",
      ),
      // task_post is where DataForSEO charges; collection runs unmetered
      // through fetchBusinessDataTaskResult (see index.ts).
      reviewsTaskPost: meter(
        customer,
        postGoogleReviewsTask,
        dataforseoPricing.business.reviewsTaskPost,
        "local_seo",
      ),
      updatesTaskPost: meter(
        customer,
        postMyBusinessUpdatesTask,
        dataforseoPricing.business.updatesTaskPost,
        "local_seo",
      ),
    },
    backlinks: {
      summary: meterRouted(
        customer,
        "backlinks_summary",
        (provider, input: Parameters<typeof fetchBacklinksSummary>[0]) =>
          provider.backlinksSummary(input),
        dataforseoPricing.backlinks.summary,
        "backlinks",
      ),
      rows: meterRouted(
        customer,
        "backlinks_list",
        (provider, input: Parameters<typeof fetchBacklinksRows>[0]) =>
          provider.backlinksList(input),
        dataforseoPricing.backlinks.rows,
        "backlinks",
      ),
      referringDomains: meterRouted(
        customer,
        "backlinks_referring_domains",
        (provider, input: Parameters<typeof fetchReferringDomains>[0]) =>
          provider.backlinksReferringDomains(input),
        dataforseoPricing.backlinks.referringDomains,
        "backlinks",
      ),
      domainPages: meterRouted(
        customer,
        "backlinks_top_pages",
        (provider, input: Parameters<typeof fetchDomainPagesSummary>[0]) =>
          provider.backlinksTopPages(input),
        dataforseoPricing.backlinks.domainPages,
        "backlinks",
      ),
      history: meterRouted(
        customer,
        "backlinks_history",
        (provider, input: Parameters<typeof fetchBacklinksHistory>[0]) =>
          provider.backlinksHistory(input),
        dataforseoPricing.backlinks.history,
        "backlinks",
      ),
    },
    keywords: {
      related: meterRouted(
        customer,
        "keyword_related",
        (provider, input: Parameters<typeof fetchRelatedKeywords>[0]) =>
          provider.relatedKeywords(input),
        dataforseoPricing.keywords.related,
        "keyword_research",
      ),
      suggestions: meter(
        customer,
        fetchKeywordSuggestions,
        dataforseoPricing.keywords.suggestions,
        "keyword_research",
      ),
      ideas: meterRouted(
        customer,
        "keyword_ideas",
        (provider, input: Parameters<typeof fetchKeywordIdeas>[0]) =>
          provider.keywordIdeas(input),
        dataforseoPricing.keywords.ideas,
        "keyword_research",
      ),
      // Google Ads endpoints for countries Labs doesn't support.
      adsIdeas: meter(
        customer,
        fetchAdsKeywordIdeas,
        dataforseoPricing.keywords.adsIdeas,
        "keyword_research",
      ),
      adsSearchVolume: meter(
        customer,
        fetchAdsSearchVolume,
        dataforseoPricing.keywords.adsSearchVolume,
        "keyword_research",
      ),
    },
    domain: {
      rankOverview: meterRouted(
        customer,
        "domain_overview",
        (provider, input: Parameters<typeof fetchDomainRankOverview>[0]) =>
          provider.domainOverview(input),
        dataforseoPricing.domain.rankOverview,
        "domain_overview",
      ),
      rankedKeywords: meterRouted(
        customer,
        "domain_ranked_keywords",
        (provider, input: Parameters<typeof fetchRankedKeywords>[0]) =>
          provider.domainRankedKeywords(input),
        dataforseoPricing.domain.rankedKeywords,
        "domain_overview",
      ),
      relevantPages: meterRouted(
        customer,
        "domain_relevant_pages",
        (provider, input: Parameters<typeof fetchRelevantPages>[0]) =>
          provider.domainRelevantPages(input),
        dataforseoPricing.domain.relevantPages,
        "domain_overview",
      ),
    },
    serp: {
      // Posts each query's search; one credit hold covers the batch, and each
      // query is placed and refused as its own hold would be (see
      // meterProviderCalls). DataForSEO bills task_post, collection is free.
      // Resolves per query, in order.
      taskPostBatch: (
        inputs: SerpTaskQuery[],
        onBilled?: (costUsd: number) => void,
      ) =>
        meterProviderCalls(
          {
            customer,
            provider: "dataforseo",
            creditFeature: "keyword_research",
          },
          inputs.map((input) => ({
            execute: () => postSerpTask(input),
            estimatedUsd: dataforseoPricing.serp.taskPost(input),
          })),
          onBilled,
        ),
      // Posts one Google Jobs search; DataForSEO bills task_post, collection
      // is free.
      googleJobsTaskPost: meter(
        customer,
        postGoogleJobsTask,
        dataforseoPricing.serp.googleJobsTaskPost,
        "keyword_research",
      ),
      // Posts up to 100 queued rank check tasks; one metered charge covers the
      // whole batch (DataForSEO bills task_post at post time, collection is
      // free).
      rankCheckTaskPost: meter(
        customer,
        postRankCheckTasks,
        dataforseoPricing.serp.rankCheckTaskPost,
        "rank_tracking",
      ),
      // Replaces a rank check's google.com/goto result URLs with the pages
      // they lead to; billed per request of up to 100 URLs.
      gotoUrls: meter(
        customer,
        resolveGotoUrls,
        dataforseoPricing.serp.gotoUrls,
        "rank_tracking",
      ),
      local: meter(
        customer,
        fetchLocalSerp,
        dataforseoPricing.serp.local,
        "local_seo",
      ),
      // Live Maps searches for a Local SEO check, one per grid point; one
      // credit hold covers the batch.
      localBatch: (inputs: Parameters<typeof fetchLocalSerp>[0][]) =>
        meterProviderCalls(
          { customer, provider: "dataforseo", creditFeature: "local_seo" },
          inputs.map((input) => ({
            execute: () => fetchLocalSerp(input),
            estimatedUsd: dataforseoPricing.serp.local(input),
          })),
        ),
      // One queued Maps task per rank grid point; one metered charge covers
      // them all (DataForSEO bills task_post, collection is free).
      localTaskPost: meter(
        customer,
        postLocalSerpTasks,
        dataforseoPricing.serp.localTaskPost,
        "local_seo",
      ),
      // Standard-queue Maps tasks for scheduled local rank checks (up to 100
      // per batch; billed at task_post, collection is free).
      localRankCheckTaskPost: meter(
        customer,
        postLocalRankCheckTasks,
        dataforseoPricing.serp.localRankCheckTaskPost,
        "local_seo",
      ),
    },
    labs: {
      // Callers (e.g. the keyword-metrics MCP tool) can attribute the spend to
      // their own feature by passing `creditFeature` in the input; defaults to
      // rank_tracking when omitted.
      keywordOverview: meterRouted(
        customer,
        "keyword_metrics",
        (provider, input: Parameters<typeof fetchKeywordOverview>[0]) =>
          provider.keywordOverview(input),
        dataforseoPricing.labs.keywordOverview,
        "rank_tracking",
      ),
      serpCompetitors: meterRouted(
        customer,
        "serp_competitors",
        (provider, input: Parameters<typeof fetchSerpCompetitors>[0]) =>
          provider.serpCompetitors(input),
        dataforseoPricing.labs.serpCompetitors,
        "keyword_research",
      ),
    },
    lighthouse: {
      live: meter(
        customer,
        fetchLighthouseResult,
        dataforseoPricing.lighthouse.live,
        "site_audit",
      ),
    },
    aiSearch: {
      llmResponse: meter(
        customer,
        fetchLlmResponse,
        dataforseoPricing.aiSearch.llmResponse,
        "ai_prompt_responses",
      ),
      // DataForSEO charges at task_post. Settle the batch once with the
      // reported costs of the initial submission and any free-item retries.
      trackingTaskPost: (
        input: Parameters<typeof postAiTrackingTasks>[0] & {
          reservation?: SearchHold;
        },
      ) =>
        postSearchBatch({
          customer,
          provider: "dataforseo",
          creditFeature: "ai_prompt_responses",
          estimatedUsd: dataforseoPricing.aiSearch.trackingTaskPost(input),
          execute: () => postAiTrackingTasks(input),
          reservation: input.reservation,
        }),
      // A manual run's live answers share one credit hold and one settle (see
      // meterProviderCalls). Resolves per call, in order.
      trackingLiveBatch: (
        inputs: Parameters<typeof fetchAiTrackingLiveAnswer>[0][],
        research?: ResearchMeter,
      ) =>
        meterProviderCalls(
          research ?? {
            customer,
            provider: "dataforseo",
            creditFeature: "ai_prompt_responses",
          },
          inputs.map((input) => ({
            execute: () => fetchAiTrackingLiveAnswer(input),
            estimatedUsd: dataforseoPricing.aiSearch.trackingLive(input),
          })),
        ),
    },
  } as const;
}
