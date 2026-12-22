import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  billingSubscriptions,
  creditLedgerEntries,
  orgCreditWallets,
  platformSettings,
  providerRoutingRules,
} from "@/db/schema";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import {
  getLiveNairaCatalog,
  saveLiveNairaCatalog,
} from "@/server/billing/plan-catalog";
import {
  getLiveLandingContent,
  saveLiveLandingContent,
} from "@/server/landing/landing-content";
import { landingContentSchema } from "@/shared/landing-content";
import {
  DEFAULT_PLATFORM_DAILY_SPEND_CAP_USD,
  DEFAULT_PLATFORM_MONTHLY_SPEND_CAP_USD,
} from "@/server/billing/spend-caps";
import { nairaPlanCatalogSchema } from "@/shared/plan-catalog-schema";
import { canStoreApiKeys } from "@/server/lib/apiKeyEncryption";
import {
  DEFAULT_COMPLIANCE_FLAGS,
  isPlatformAdminEmail,
} from "@/server/lib/compliance";
import {
  clearPlatformSecretValue,
  isPlatformSecretSettingKey,
  listPlatformCredentialStatuses,
  MANAGED_PLATFORM_SECRET_KEYS,
  setPlatformSecretValue,
} from "@/server/lib/platform-secrets";
import { HYBRIDAPI_BOOTSTRAP_FEATURES } from "@/server/lib/providers/live-router";
import { assertSameOriginPost } from "@/server/lib/security-guards";
import { BRAND } from "@/shared/brand";
import { testPlatformCredential } from "./credential-test";
import {
  assignOrgPlanByAdmin,
  listAdminUsers,
  verifyAdminUserEmail,
} from "./saas-admin-users";

export const SAAS_ADMIN_PATH = "/api/admin/saas";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("suspend_org"),
    organizationId: z.string().min(1),
    suspended: z.boolean(),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("adjust_credits"),
    organizationId: z.string().min(1),
    pool: z.enum(["usage_credits", "topup_credits"]),
    deltaCredits: z.number().int(),
    reason: z.string().min(1).max(300),
  }),
  z.object({
    action: z.literal("upsert_routing_rule"),
    scope: z.enum(["global", "plan", "organization"]),
    scopeId: z.string().min(1),
    feature: z.string().min(1),
    primaryProvider: z.enum(["dataforseo", "hybridapi", "cloro"]),
    fallbackProvider: z
      .enum(["dataforseo", "hybridapi", "cloro"])
      .nullable()
      .optional(),
  }),
  z.object({
    action: z.literal("update_setting"),
    key: z.enum([
      "client_mcp_enabled",
      "client_raw_exports_enabled",
      "client_hybridapi_enabled",
      "client_social_apis_enabled",
      "platform_daily_spend_cap_usd",
      "platform_monthly_spend_cap_usd",
    ]),
    value: z.union([z.boolean(), z.number().nonnegative()]),
  }),
  z.object({
    action: z.literal("set_credential"),
    key: z.enum(MANAGED_PLATFORM_SECRET_KEYS),
    value: z.string().trim().min(1).max(2048),
  }),
  z.object({
    action: z.literal("clear_credential"),
    key: z.enum(MANAGED_PLATFORM_SECRET_KEYS),
  }),
  z.object({
    action: z.literal("test_credential"),
    key: z.enum(["DATAFORSEO_API_KEY", "TREG_API_TOKEN", "HYBRIDAPI_API_KEY"]),
  }),
  z.object({
    action: z.literal("apply_hybridapi_bootstrap_preset"),
  }),
  z.object({
    action: z.literal("save_plan_catalog"),
    catalog: nairaPlanCatalogSchema,
  }),
  z.object({
    action: z.literal("save_landing_content"),
    content: landingContentSchema,
  }),
  z.object({
    action: z.literal("verify_user_email"),
    userId: z.string().min(1),
  }),
  z.object({
    action: z.literal("assign_org_plan"),
    organizationId: z.string().min(1),
    planId: z.string().min(1),
  }),
]);

async function requireAdmin(request: Request) {
  let auth;
  try {
    auth = await resolveUserContextFromHeaders(request.headers);
  } catch {
    return null;
  }
  if (!(await isPlatformAdminEmail(auth.userEmail))) return null;
  return auth;
}

export async function handleSaasAdminRequest(
  request: Request,
): Promise<Response> {
  const admin = await requireAdmin(request);
  if (!admin) return new Response("Forbidden", { status: 403 });

  if (request.method === "GET") {
    const [wallets, subscriptions, rules, allSettings] = await Promise.all([
      db.select().from(orgCreditWallets).limit(100),
      db.select().from(billingSubscriptions).limit(100),
      db.select().from(providerRoutingRules).limit(100),
      db.select().from(platformSettings).limit(100),
    ]);
    const settings = allSettings.filter(
      (row) => !isPlatformSecretSettingKey(row.key),
    );
    const [{ canStoreSecrets, credentials }, catalog, landingContent, users] =
      await Promise.all([
        listPlatformCredentialStatuses(allSettings),
        getLiveNairaCatalog(),
        getLiveLandingContent(),
        listAdminUsers(),
      ]);

    return Response.json({
      brand: BRAND,
      defaults: {
        compliance: DEFAULT_COMPLIANCE_FLAGS,
        dailySpendCapUsd: DEFAULT_PLATFORM_DAILY_SPEND_CAP_USD,
        monthlySpendCapUsd: DEFAULT_PLATFORM_MONTHLY_SPEND_CAP_USD,
      },
      canStoreSecrets,
      credentials,
      catalog,
      landingContent,
      users,
      wallets,
      subscriptions,
      rules,
      settings,
    });
  }

  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const csrfError = assertSameOriginPost(request);
  if (csrfError) return csrfError;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const parsed = adminActionSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const nowIso = new Date().toISOString();
  const body = parsed.data;
  try {
    switch (body.action) {
      case "suspend_org":
        await db
          .insert(orgCreditWallets)
          .values({
            organizationId: body.organizationId,
            suspended: body.suspended,
            suspendedReason: body.reason ?? null,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: orgCreditWallets.organizationId,
            set: {
              suspended: body.suspended,
              suspendedReason: body.reason ?? null,
              updatedAt: nowIso,
            },
          });
        break;

      case "adjust_credits":
        await db
          .insert(orgCreditWallets)
          .values({
            organizationId: body.organizationId,
            usageCredits:
              body.pool === "usage_credits"
                ? Math.max(0, body.deltaCredits)
                : 0,
            topupCredits:
              body.pool === "topup_credits"
                ? Math.max(0, body.deltaCredits)
                : 0,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: orgCreditWallets.organizationId,
            set:
              body.pool === "topup_credits"
                ? {
                    topupCredits: sql`MAX(0, ${orgCreditWallets.topupCredits} + ${body.deltaCredits})`,
                    updatedAt: nowIso,
                  }
                : {
                    usageCredits: sql`MAX(0, ${orgCreditWallets.usageCredits} + ${body.deltaCredits})`,
                    updatedAt: nowIso,
                  },
          });
        await db.insert(creditLedgerEntries).values({
          id: crypto.randomUUID(),
          organizationId: body.organizationId,
          idempotencyKey: `admin:${crypto.randomUUID()}`,
          kind: "admin_adjustment",
          pool: body.pool,
          deltaCredits: body.deltaCredits,
          metadataJson: JSON.stringify({
            reason: body.reason,
            adminEmail: admin.userEmail,
          }),
          createdAt: nowIso,
        });
        break;

      case "upsert_routing_rule":
        await db
          .insert(providerRoutingRules)
          .values({
            id: crypto.randomUUID(),
            scope: body.scope,
            scopeId: body.scopeId,
            feature: body.feature,
            primaryProvider: body.primaryProvider,
            fallbackProvider: body.fallbackProvider ?? null,
            updatedBy: admin.userEmail,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: [
              providerRoutingRules.scope,
              providerRoutingRules.scopeId,
              providerRoutingRules.feature,
            ],
            set: {
              primaryProvider: body.primaryProvider,
              fallbackProvider: body.fallbackProvider ?? null,
              updatedBy: admin.userEmail,
              updatedAt: nowIso,
            },
          });
        break;

      case "update_setting":
        await db
          .insert(platformSettings)
          .values({
            key: body.key,
            valueJson: JSON.stringify(body.value),
            updatedBy: admin.userEmail,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: {
              valueJson: JSON.stringify(body.value),
              updatedBy: admin.userEmail,
              updatedAt: nowIso,
            },
          });
        break;

      case "set_credential": {
        if (!(await canStoreApiKeys())) {
          return Response.json(
            {
              error:
                "Set BETTER_AUTH_SECRET (at least 32 characters) in the server environment to encrypt and store API keys.",
            },
            { status: 400 },
          );
        }
        await setPlatformSecretValue(body.key, body.value, admin.userEmail);
        break;
      }

      case "clear_credential":
        await clearPlatformSecretValue(body.key);
        break;

      case "test_credential": {
        const result = await testPlatformCredential(body.key);
        return Response.json({ ok: result.ok, action: body.action, result });
      }

      case "apply_hybridapi_bootstrap_preset": {
        for (const feature of HYBRIDAPI_BOOTSTRAP_FEATURES) {
          await db
            .insert(providerRoutingRules)
            .values({
              id: crypto.randomUUID(),
              scope: "global",
              scopeId: "*",
              feature,
              primaryProvider: "hybridapi",
              fallbackProvider: "dataforseo",
              updatedBy: admin.userEmail,
              updatedAt: nowIso,
            })
            .onConflictDoUpdate({
              target: [
                providerRoutingRules.scope,
                providerRoutingRules.scopeId,
                providerRoutingRules.feature,
              ],
              set: {
                primaryProvider: "hybridapi",
                fallbackProvider: "dataforseo",
                updatedBy: admin.userEmail,
                updatedAt: nowIso,
              },
            });
        }
        await db
          .insert(platformSettings)
          .values({
            key: "client_hybridapi_enabled",
            valueJson: JSON.stringify(true),
            updatedBy: admin.userEmail,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: {
              valueJson: JSON.stringify(true),
              updatedBy: admin.userEmail,
              updatedAt: nowIso,
            },
          });
        break;
      }

      case "save_plan_catalog": {
        await saveLiveNairaCatalog(body.catalog, admin.userEmail);
        break;
      }

      case "save_landing_content": {
        await saveLiveLandingContent(body.content, admin.userEmail);
        break;
      }

      case "verify_user_email": {
        await verifyAdminUserEmail(body.userId);
        break;
      }

      case "assign_org_plan": {
        await assignOrgPlanByAdmin(
          body.organizationId,
          body.planId,
          admin.userEmail,
        );
        break;
      }
    }
  } catch (error) {
    console.error("saas-admin.action-error", {
      action: body.action,
      error: error instanceof Error ? error.message : String(error),
    });
    return Response.json(
      {
        ok: false,
        error:
          "Action could not be completed. Verify the organization ID or plan ID exists.",
      },
      { status: 400 },
    );
  }

  return Response.json({ ok: true, action: body.action });
}
