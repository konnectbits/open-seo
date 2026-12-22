import type {
  BacklinksHistoryItem,
  BacklinksItem,
  DomainPageSummaryItem,
  ReferringDomainItem,
} from "@/server/lib/dataforseo/backlinks";
import type {
  DomainRankedKeywordItem,
  RelevantPagesItem,
} from "@/server/lib/dataforseo/labs";

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value));
  }
  return {};
}

export function asArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asRecord(item));
}

export function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function optNum(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function optStr(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

export function optBool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function firstArray(
  data: Record<string, unknown>,
  keys: string[],
): Record<string, unknown>[] {
  for (const key of keys) {
    if (Array.isArray(data[key])) {
      return asArray(data[key]);
    }
  }
  return [];
}

export function mapRankedKeywords(data: Record<string, unknown>): {
  items: DomainRankedKeywordItem[];
  totalCount: number | null;
} {
  const rows = firstArray(data, ["keywords", "items", "results"]);
  const items: DomainRankedKeywordItem[] = rows.map((row) => ({
    keyword: optStr(row.keyword),
    keyword_data: {
      keyword: optStr(row.keyword),
      keyword_info: {
        search_volume: optNum(row.volume ?? row.search_volume),
        cpc: optNum(row.cpc),
        keyword_difficulty: optNum(row.difficulty ?? row.keyword_difficulty),
      },
      keyword_properties: {
        keyword_difficulty: optNum(row.difficulty ?? row.keyword_difficulty),
      },
    },
    ranked_serp_element: {
      url: optStr(row.url),
      relative_url: optStr(row.relative_url),
      rank_absolute: optNum(row.position ?? row.rank ?? row.rank_absolute),
      etv: optNum(row.traffic ?? row.etv),
      serp_item: {
        url: optStr(row.url),
        relative_url: optStr(row.relative_url),
        rank_absolute: optNum(row.position ?? row.rank ?? row.rank_absolute),
        etv: optNum(row.traffic ?? row.etv),
      },
    },
  }));
  return {
    items,
    totalCount: optNum(data.totalCount ?? data.total_count) ?? items.length,
  };
}

export function mapRelevantPages(data: Record<string, unknown>): {
  items: RelevantPagesItem[];
  totalCount: number | null;
} {
  const rows = firstArray(data, ["pages", "items", "results"]);
  const items: RelevantPagesItem[] = rows.map((row) => ({
    page_address: optStr(row.url ?? row.page ?? row.page_address),
    metrics: {
      organic: {
        etv: num(row.traffic ?? row.etv, 0),
        count: num(row.keywords ?? row.count, 0),
      },
    },
  }));
  return {
    items,
    totalCount: optNum(data.totalCount ?? data.total_count) ?? items.length,
  };
}

export function mapSerpCompetitors(data: Record<string, unknown>) {
  const rows = firstArray(data, ["competitors", "items", "results"]);
  return rows.map((row) => ({
    domain: optStr(row.domain),
    avg_position: optNum(row.avgPosition ?? row.avg_position),
    median_position: optNum(row.medianPosition ?? row.median_position),
    visibility: optNum(row.visibility),
    etv: optNum(row.traffic ?? row.etv),
    keywords_count: optNum(row.keywords ?? row.keywords_count),
  }));
}

export function mapBacklinksList(data: Record<string, unknown>): {
  items: BacklinksItem[];
  totalCount: number | null;
} {
  const rows = firstArray(data, ["backlinks", "items", "results"]);
  const items: BacklinksItem[] = rows.map((row) => ({
    domain_from: optStr(row.domainFrom ?? row.domain_from),
    url_from: optStr(row.urlFrom ?? row.url_from),
    url_to: optStr(row.urlTo ?? row.url_to),
    anchor: optStr(row.anchor),
    item_type: optStr(row.itemType ?? row.item_type ?? row.type),
    dofollow: optBool(row.dofollow),
    rank: optNum(row.rank),
    domain_from_rank: optNum(row.domainFromRank ?? row.domain_from_rank),
    page_from_rank: optNum(row.pageFromRank ?? row.page_from_rank),
    backlink_spam_score: optNum(row.spamScore ?? row.backlink_spam_score),
    first_seen: optStr(row.firstSeen ?? row.first_seen),
    last_seen: optStr(row.lastSeen ?? row.last_seen),
    is_new: optBool(row.isNew ?? row.is_new),
    is_lost: optBool(row.isLost ?? row.is_lost),
    is_broken: optBool(row.isBroken ?? row.is_broken),
  }));
  return {
    items,
    totalCount: optNum(data.totalCount ?? data.total_count) ?? items.length,
  };
}

export function mapReferringDomains(data: Record<string, unknown>): {
  items: ReferringDomainItem[];
  totalCount: number | null;
} {
  const rows = firstArray(data, ["domains", "referringDomains", "items"]);
  const items: ReferringDomainItem[] = rows.map((row) => ({
    domain: optStr(row.domain),
    backlinks: optNum(row.backlinks ?? row.totalBacklinks),
    referring_pages: optNum(row.referringPages ?? row.referring_pages),
    rank: optNum(row.rank),
    first_seen: optStr(row.firstSeen ?? row.first_seen),
    broken_backlinks: optNum(row.brokenBacklinks ?? row.broken_backlinks),
    backlinks_spam_score: optNum(row.spamScore ?? row.backlinks_spam_score),
  }));
  return {
    items,
    totalCount: optNum(data.totalCount ?? data.total_count) ?? items.length,
  };
}

export function mapBacklinksTopPages(data: Record<string, unknown>): {
  items: DomainPageSummaryItem[];
  totalCount: number | null;
} {
  const rows = firstArray(data, ["pages", "items", "results"]);
  const items: DomainPageSummaryItem[] = rows.map((row) => ({
    page: optStr(row.page ?? row.url),
    url: optStr(row.url ?? row.page),
    backlinks: optNum(row.backlinks ?? row.totalBacklinks),
    referring_domains: optNum(row.referringDomains ?? row.referring_domains),
    rank: optNum(row.rank),
    broken_backlinks: optNum(row.brokenBacklinks ?? row.broken_backlinks),
  }));
  return {
    items,
    totalCount: optNum(data.totalCount ?? data.total_count) ?? items.length,
  };
}

export function mapBacklinksHistory(
  data: Record<string, unknown>,
): BacklinksHistoryItem[] {
  const rows = firstArray(data, ["history", "items", "results"]);
  return rows.map((row) => ({
    date: optStr(row.date),
    rank: optNum(row.rank),
    backlinks: optNum(row.backlinks ?? row.totalBacklinks),
    referring_domains: optNum(row.referringDomains ?? row.referring_domains),
    new_backlinks: optNum(row.newBacklinks ?? row.new_backlinks),
    lost_backlinks: optNum(row.lostBacklinks ?? row.lost_backlinks),
    new_referring_domains: optNum(
      row.newReferringDomains ?? row.new_referring_domains,
    ),
    lost_referring_domains: optNum(
      row.lostReferringDomains ?? row.lost_referring_domains,
    ),
  }));
}
