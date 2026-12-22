import { eq } from "drizzle-orm";
import { getLiveNairaCatalog } from "@/server/billing/plan-catalog";
import {
  getDefaultLandingContent,
  landingContentSchema,
  type LandingContent,
} from "@/shared/landing-content";

export const LANDING_CONTENT_SETTING_KEY = "landing_page_content";
export const PUBLIC_LANDING_API_PATH = "/api/landing";

/**
 * Loads the live landing page content from `platform_settings`.
 * Falls back cleanly to default BitSEO copy when unset or in unit tests.
 */
export async function getLiveLandingContent(): Promise<LandingContent> {
  try {
    const [{ db }, { platformSettings }] = await Promise.all([
      import("@/db"),
      import("@/db/schema"),
    ]);
    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, LANDING_CONTENT_SETTING_KEY))
      .limit(1);
    const row = rows[0];
    if (!row) return getDefaultLandingContent();
    const parsed = landingContentSchema.safeParse(JSON.parse(row.valueJson));
    return parsed.success ? parsed.data : getDefaultLandingContent();
  } catch {
    return getDefaultLandingContent();
  }
}

export async function saveLiveLandingContent(
  content: LandingContent,
  adminEmail: string,
): Promise<LandingContent> {
  const validated = landingContentSchema.parse(content);
  const [{ db }, { platformSettings }] = await Promise.all([
    import("@/db"),
    import("@/db/schema"),
  ]);
  const nowIso = new Date().toISOString();
  await db
    .insert(platformSettings)
    .values({
      key: LANDING_CONTENT_SETTING_KEY,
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

export async function handlePublicLandingRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }
  const [content, catalog] = await Promise.all([
    getLiveLandingContent(),
    getLiveNairaCatalog(),
  ]);
  return Response.json({
    content,
    plans: catalog.plans.filter((plan) => plan.active),
  });
}
