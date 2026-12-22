import { eq } from "drizzle-orm";
import {
  getDefaultNairaCatalog,
  nairaPlanCatalogSchema,
  type CatalogPlan,
  type NairaPlanCatalog,
} from "@/shared/plan-catalog-schema";

export const PLAN_CATALOG_SETTING_KEY = "naira_plans_catalog";
export const BILLING_PLANS_API_PATH = "/api/billing/plans";

/**
 * Loads the live Naira plan & top-up catalog from `platform_settings`.
 * Falls back cleanly to the default catalog if not customized or in pure-Node
 * unit tests without a DB.
 */
export async function getLiveNairaCatalog(): Promise<NairaPlanCatalog> {
  try {
    const [{ db }, { platformSettings }] = await Promise.all([
      import("@/db"),
      import("@/db/schema"),
    ]);
    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, PLAN_CATALOG_SETTING_KEY))
      .limit(1);
    const row = rows[0];
    if (!row) return getDefaultNairaCatalog();
    const parsed = nairaPlanCatalogSchema.safeParse(JSON.parse(row.valueJson));
    return parsed.success ? parsed.data : getDefaultNairaCatalog();
  } catch {
    return getDefaultNairaCatalog();
  }
}

export async function saveLiveNairaCatalog(
  catalog: NairaPlanCatalog,
  adminEmail: string,
): Promise<NairaPlanCatalog> {
  const validated = nairaPlanCatalogSchema.parse(catalog);
  const [{ db }, { platformSettings }] = await Promise.all([
    import("@/db"),
    import("@/db/schema"),
  ]);
  const nowIso = new Date().toISOString();
  await db
    .insert(platformSettings)
    .values({
      key: PLAN_CATALOG_SETTING_KEY,
      valueJson: JSON.stringify(validated),
      updatedBy: adminEmail,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: JSON.stringify(validated),
        updatedBy: adminEmail,
        updatedAt: nowIso,
      },
    });
  return validated;
}

export function findCatalogPlan(
  catalog: NairaPlanCatalog,
  planId: string,
): CatalogPlan | undefined {
  return catalog.plans.find((plan) => plan.id === planId);
}

export async function handlePublicPlansRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }
  const catalog = await getLiveNairaCatalog();
  return Response.json({
    plans: catalog.plans.filter((plan) => plan.active),
    topups: catalog.topups,
  });
}
