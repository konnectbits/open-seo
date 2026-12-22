import { eq } from "drizzle-orm";
import { z } from "zod";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import {
  DEFAULT_COMPLIANCE_FLAGS,
  isPlatformAdminEmail,
} from "@/server/lib/compliance";
import {
  createHybridApiClient,
  type HybridApiClient,
} from "@/server/lib/hybridapi/client";
import type { HybridApiEndpoint } from "@/server/lib/hybridapi/pricing";
import { getPlatformSecretValue } from "@/server/lib/platform-secrets";

export const SOCIAL_API_PATH = "/api/social/query";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

const SOCIAL_PLATFORMS = new Set(["instagram", "tiktok", "twitter", "youtube"]);
const SOCIAL_ALLOWED_PLANS = new Set(["pro", "agency"]);
const STARTER_ALLOWED_PLANS = new Set(["starter", "pro", "agency"]);

export const socialQuerySchema = z.object({
  platform: z.enum([
    "instagram",
    "tiktok",
    "twitter",
    "youtube",
    "maps",
    "scrape",
  ]),
  action: z.string().trim().min(1).max(60),
  query: z.string().trim().min(1).max(500),
});

export type SocialQueryInput = z.infer<typeof socialQuerySchema>;

interface EndpointResolution {
  endpoint: HybridApiEndpoint;
  body: Record<string, unknown>;
}

function resolveEndpoint(input: SocialQueryInput): EndpointResolution | null {
  const q = input.query.trim();
  const handle = q.replace(/^@/, "");
  const tag = q.replace(/^#/, "");

  switch (input.platform) {
    case "instagram":
      switch (input.action) {
        case "user":
          return { endpoint: "/v1/instagram/user", body: { username: handle } };
        case "search":
          return { endpoint: "/v1/instagram/search", body: { query: q } };
        case "hashtag":
          return { endpoint: "/v1/instagram/hashtag", body: { hashtag: tag } };
        case "user_posts":
          return {
            endpoint: "/v1/instagram/user-posts",
            body: { username: handle },
          };
        case "user_reels":
          return {
            endpoint: "/v1/instagram/user-reels",
            body: { username: handle },
          };
        default:
          return null;
      }
    case "tiktok":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/tiktok/search", body: { query: q } };
        case "search_user":
          return {
            endpoint: "/v1/tiktok/search-user",
            body: { query: handle },
          };
        case "user_posts":
          return {
            endpoint: "/v1/tiktok/user-posts",
            body: { username: handle },
          };
        case "challenge":
          return {
            endpoint: "/v1/tiktok/challenge-videos",
            body: { challenge: tag },
          };
        default:
          return null;
      }
    case "twitter":
      switch (input.action) {
        case "user_tweets":
          return {
            endpoint: "/v1/twitter/user-tweets",
            body: { username: handle },
          };
        case "search":
          return { endpoint: "/v1/twitter/search", body: { query: q } };
        default:
          return null;
      }
    case "youtube":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/youtube/search", body: { query: q } };
        case "transcript":
          return { endpoint: "/v1/youtube/transcript", body: { video_id: q } };
        case "related":
          return { endpoint: "/v1/youtube/related", body: { video_id: q } };
        default:
          return null;
      }
    case "maps":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/maps/search", body: { query: q } };
        case "details":
          return { endpoint: "/v1/maps/details", body: { place_id: q } };
        case "reviews":
          return { endpoint: "/v1/maps/reviews", body: { place_id: q } };
        default:
          return null;
      }
    case "scrape":
      switch (input.action) {
        case "markdown":
          return { endpoint: "/v1/scrape", body: { url: q } };
        case "js":
          return { endpoint: "/v1/scrape/js", body: { url: q } };
        case "screenshot":
          return { endpoint: "/v1/scrape/screenshot", body: { url: q } };
        default:
          return null;
      }
  }
}

interface CacheEntry {
  expiresAt: number;
  data: Record<string, unknown>;
  endpoint: HybridApiEndpoint;
}

const socialCache = new Map<string, CacheEntry>();

export function clearSocialQueryCache(): void {
  socialCache.clear();
}

function cacheKey(input: SocialQueryInput): string {
  return `${input.platform}:${input.action}:${input.query.trim().toLowerCase()}`;
}

export interface SocialQueryActor {
  organizationId: string;
  planId: string;
  isPlatformAdmin: boolean;
}

export interface SocialQueryFlags {
  clientHybridApiEnabled: boolean;
  clientSocialApisEnabled: boolean;
}

export interface SocialQueryResult {
  ok: true;
  platform: SocialQueryInput["platform"];
  action: string;
  endpoint: HybridApiEndpoint;
  cached: boolean;
  costUsd: number;
  data: Record<string, unknown>;
}

export interface SocialQueryErrorResult {
  ok: false;
  status: number;
  code: string;
  error: string;
}

export async function executeSocialQuery(
  input: SocialQueryInput,
  actor: SocialQueryActor,
  deps: {
    flags: SocialQueryFlags;
    client: HybridApiClient | null;
  },
): Promise<SocialQueryResult | SocialQueryErrorResult> {
  const isSocial = SOCIAL_PLATFORMS.has(input.platform);

  if (!actor.isPlatformAdmin) {
    if (isSocial && !deps.flags.clientSocialApisEnabled) {
      return {
        ok: false,
        status: 403,
        code: "SOCIAL_APIS_DISABLED",
        error:
          "Social Intelligence (Instagram, TikTok, X, YouTube) is currently paused by the platform administrator.",
      };
    }
    if (!isSocial && !deps.flags.clientHybridApiEnabled) {
      return {
        ok: false,
        status: 403,
        code: "HYBRIDAPI_DISABLED",
        error:
          "HybridAPI Maps & Web Inspector is currently paused by the platform administrator.",
      };
    }
    const allowedPlans = isSocial
      ? SOCIAL_ALLOWED_PLANS
      : STARTER_ALLOWED_PLANS;
    if (!allowedPlans.has(actor.planId)) {
      return {
        ok: false,
        status: 402,
        code: "PLAN_UPGRADE_REQUIRED",
        error: isSocial
          ? "Social Intelligence (Instagram, TikTok, X, YouTube) is available on Pro and Agency plans. Upgrade in Billing to unlock."
          : "Google Maps & Web Inspector require a Starter, Pro, or Agency plan. Upgrade in Billing to unlock.",
      };
    }
  }

  const resolved = resolveEndpoint(input);
  if (!resolved) {
    return {
      ok: false,
      status: 400,
      code: "UNSUPPORTED_ACTION",
      error: `Unsupported action "${input.action}" for ${input.platform}.`,
    };
  }

  const key = cacheKey(input);
  const cached = socialCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ok: true,
      platform: input.platform,
      action: input.action,
      endpoint: cached.endpoint,
      cached: true,
      costUsd: 0,
      data: cached.data,
    };
  }

  if (!deps.client) {
    return {
      ok: false,
      status: 503,
      code: "PROVIDER_NOT_CONFIGURED",
      error:
        "HYBRIDAPI_API_KEY is not configured yet. Add it in /admin under Provider & Billing API Keys.",
    };
  }

  const response = await deps.client.call(resolved.endpoint, resolved.body);
  if (socialCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = socialCache.keys().next().value;
    if (oldest) socialCache.delete(oldest);
  }
  socialCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: response.data,
    endpoint: resolved.endpoint,
  });

  return {
    ok: true,
    platform: input.platform,
    action: input.action,
    endpoint: resolved.endpoint,
    cached: false,
    costUsd: response.costUsd,
    data: response.data,
  };
}

async function loadRuntimeFlagsAndPlan(organizationId: string): Promise<{
  flags: SocialQueryFlags;
  planId: string;
}> {
  const [{ db }, { billingSubscriptions, platformSettings }] =
    await Promise.all([import("@/db"), import("@/db/schema")]);

  const [settingsRows, subRows] = await Promise.all([
    db.select().from(platformSettings).limit(100),
    db
      .select()
      .from(billingSubscriptions)
      .where(eq(billingSubscriptions.organizationId, organizationId))
      .limit(1),
  ]);

  const readBool = (key: string, fallback: boolean) => {
    const found = settingsRows.find((row) => row.key === key);
    if (!found) return fallback;
    try {
      const parsed: unknown = JSON.parse(found.valueJson);
      return typeof parsed === "boolean" ? parsed : fallback;
    } catch {
      return fallback;
    }
  };

  const activeSub = subRows[0];
  const planId = activeSub?.status === "active" ? activeSub.planId : "free";

  return {
    flags: {
      clientHybridApiEnabled: readBool(
        "client_hybridapi_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientHybridApiEnabled,
      ),
      clientSocialApisEnabled: readBool(
        "client_social_apis_enabled",
        DEFAULT_COMPLIANCE_FLAGS.clientSocialApisEnabled,
      ),
    },
    planId,
  };
}

export async function handleSocialApiRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  let auth;
  try {
    auth = await resolveUserContextFromHeaders(request.headers);
  } catch {
    return Response.json(
      { ok: false, code: "UNAUTHORIZED", error: "Sign in required." },
      { status: 401 },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { ok: false, code: "INVALID_JSON", error: "Invalid JSON payload." },
      { status: 400 },
    );
  }

  const parsed = socialQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: "Invalid query parameters.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const [isPlatformAdmin, { flags, planId }, apiKey, baseUrl] =
    await Promise.all([
      isPlatformAdminEmail(auth.userEmail),
      loadRuntimeFlagsAndPlan(auth.organizationId),
      getPlatformSecretValue("HYBRIDAPI_API_KEY"),
      getPlatformSecretValue("HYBRIDAPI_BASE_URL"),
    ]);

  const client = apiKey?.trim()
    ? createHybridApiClient({
        apiKey: apiKey.trim(),
        baseUrl: baseUrl?.trim() || undefined,
      })
    : null;

  try {
    const result = await executeSocialQuery(
      parsed.data,
      {
        organizationId: auth.organizationId,
        planId,
        isPlatformAdmin,
      },
      { flags, client },
    );
    if (!result.ok) {
      return Response.json(result, { status: result.status });
    }
    return Response.json(result);
  } catch (error) {
    return Response.json(
      {
        ok: false,
        code: "UPSTREAM_ERROR",
        error:
          error instanceof Error ? error.message : "HybridAPI request failed.",
      },
      { status: 502 },
    );
  }
}
