import { eq } from "drizzle-orm";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import {
  findCatalogPlan,
  getLiveNairaCatalog,
} from "@/server/billing/plan-catalog";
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
import {
  assertSameOriginPost,
  isSafePublicHttpsUrl,
} from "@/server/lib/security-guards";
import {
  resolveSocialEndpoint,
  socialQuerySchema,
  type SocialQueryInput,
} from "./hybrid-social-endpoints";

export const SOCIAL_API_PATH = "/api/social/query";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

const SOCIAL_PLATFORMS = new Set(["instagram", "tiktok", "twitter", "youtube"]);
const SOCIAL_ALLOWED_PLANS = new Set(["pro", "agency"]);
const STARTER_ALLOWED_PLANS = new Set(["starter", "pro", "agency"]);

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
  suspended?: boolean;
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
    if (actor.suspended) {
      return {
        ok: false,
        status: 403,
        code: "ORG_SUSPENDED",
        error: "This organization is currently suspended. Contact support.",
      };
    }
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
    const catalog = await getLiveNairaCatalog();
    const orgPlan = findCatalogPlan(catalog, actor.planId);
    const requiredFeature = isSocial
      ? "social_apis"
      : input.platform === "maps"
        ? "google_maps"
        : "web_inspector";
    const allowedByCatalog = orgPlan
      ? orgPlan.features.includes(requiredFeature)
      : (isSocial ? SOCIAL_ALLOWED_PLANS : STARTER_ALLOWED_PLANS).has(
          actor.planId,
        );
    if (!allowedByCatalog) {
      return {
        ok: false,
        status: 402,
        code: "PLAN_UPGRADE_REQUIRED",
        error: isSocial
          ? "Social Intelligence (Instagram, TikTok, X, YouTube) is not included in your current plan. Upgrade in Billing to unlock."
          : "Google Maps & Web Inspector are not included in your current plan. Upgrade in Billing to unlock.",
      };
    }
  }

  if (input.platform === "scrape" && !isSafePublicHttpsUrl(input.query)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_URL",
      error:
        "Web Inspector only accepts public HTTPS URLs (private or loopback hosts are blocked).",
    };
  }

  const resolved = resolveSocialEndpoint(input);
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
  suspended: boolean;
}> {
  const [{ db }, { billingSubscriptions, orgCreditWallets, platformSettings }] =
    await Promise.all([import("@/db"), import("@/db/schema")]);

  const [settingsRows, subRows, walletRows] = await Promise.all([
    db.select().from(platformSettings).limit(100),
    db
      .select()
      .from(billingSubscriptions)
      .where(eq(billingSubscriptions.organizationId, organizationId))
      .limit(1),
    db
      .select()
      .from(orgCreditWallets)
      .where(eq(orgCreditWallets.organizationId, organizationId))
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
    suspended: Boolean(walletRows[0]?.suspended),
  };
}

export async function handleSocialApiRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const csrfError = assertSameOriginPost(request);
  if (csrfError) return csrfError;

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

  const [isPlatformAdmin, { flags, planId, suspended }, apiKey, baseUrl] =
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
        suspended,
      },
      { flags, client },
    );
    if (!result.ok) {
      return Response.json(result, { status: result.status });
    }
    return Response.json(result);
  } catch (error) {
    console.error("social.upstream-error", {
      platform: parsed.data.platform,
      action: parsed.data.action,
      error: error instanceof Error ? error.message : String(error),
    });
    return Response.json(
      {
        ok: false,
        code: "UPSTREAM_ERROR",
        error: "Upstream provider request failed. Please try again.",
      },
      { status: 502 },
    );
  }
}
