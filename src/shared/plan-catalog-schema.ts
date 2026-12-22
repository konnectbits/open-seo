import { z } from "zod";
import {
  BITSEO_NAIRA_PLANS,
  BITSEO_NAIRA_TOPUPS,
  type NairaTopUpPack,
} from "./naira-plans";

export const PLAN_FEATURE_KEYS = [
  "google_seo",
  "google_maps",
  "web_inspector",
  "social_apis",
  "ai_visibility",
  "reports",
] as const;

export type PlanFeatureKey = (typeof PLAN_FEATURE_KEYS)[number];

export const PLAN_FEATURE_LABELS: Readonly<Record<PlanFeatureKey, string>> = {
  google_seo: "Google SEO (SERP, Keywords, Domain, Backlinks)",
  google_maps: "Google Maps & Local SEO",
  web_inspector: "Web Inspector (Scrape & Screenshot)",
  social_apis: "Social APIs (Instagram, TikTok, X, YouTube)",
  ai_visibility: "AI Visibility",
  reports: "Client Reports",
};

export const catalogPlanSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/),
  name: z.string().trim().min(1).max(60),
  badge: z.string().trim().max(30).optional(),
  active: z.boolean().default(true),
  priceNgn: z.number().int().nonnegative().max(100_000_000),
  monthlyCredits: z.number().int().nonnegative().max(100_000_000),
  maxProjects: z.number().int().positive().max(10_000).default(5),
  maxKeywordsPerTracker: z.number().int().nonnegative().max(1_000_000),
  maxAuditPages: z.number().int().nonnegative().max(1_000_000),
  dailySpendCapUsd: z.number().nonnegative().max(100_000).default(25),
  features: z.array(z.enum(PLAN_FEATURE_KEYS)),
});

export const catalogTopUpSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/),
  priceNgn: z.number().int().positive().max(100_000_000),
  credits: z.number().int().positive().max(100_000_000),
});

export const nairaPlanCatalogSchema = z
  .object({
    plans: z.array(catalogPlanSchema).min(1).max(20),
    topups: z.array(catalogTopUpSchema).max(20),
  })
  .refine(
    (data) => new Set(data.plans.map((p) => p.id)).size === data.plans.length,
    { message: "Plan IDs must be unique", path: ["plans"] },
  )
  .refine(
    (data) => new Set(data.topups.map((t) => t.id)).size === data.topups.length,
    { message: "Top-up pack IDs must be unique", path: ["topups"] },
  );

export type CatalogPlan = z.infer<typeof catalogPlanSchema>;
export type CatalogTopUp = z.infer<typeof catalogTopUpSchema>;
export type NairaPlanCatalog = z.infer<typeof nairaPlanCatalogSchema>;

export function getDefaultNairaCatalog(): NairaPlanCatalog {
  const defaultFeatures: Record<string, PlanFeatureKey[]> = {
    free: ["google_seo"],
    starter: ["google_seo", "google_maps", "web_inspector", "reports"],
    pro: [
      "google_seo",
      "google_maps",
      "web_inspector",
      "social_apis",
      "ai_visibility",
      "reports",
    ],
    agency: [
      "google_seo",
      "google_maps",
      "web_inspector",
      "social_apis",
      "ai_visibility",
      "reports",
    ],
  };

  const defaultProjects: Record<string, number> = {
    free: 1,
    starter: 5,
    pro: 15,
    agency: 50,
  };

  const plans: CatalogPlan[] = Object.values(BITSEO_NAIRA_PLANS).map(
    (plan) => ({
      id: plan.id,
      name: plan.name,
      badge: plan.id === "pro" ? "Recommended" : undefined,
      active: true,
      priceNgn: plan.priceNgn,
      monthlyCredits: plan.monthlyCredits,
      maxProjects: defaultProjects[plan.id] ?? 5,
      maxKeywordsPerTracker: plan.maxKeywordsPerTracker,
      maxAuditPages: plan.maxAuditPages,
      dailySpendCapUsd: plan.dailySpendCapUsd,
      features: defaultFeatures[plan.id] ?? ["google_seo"],
    }),
  );

  const topups: CatalogTopUp[] = BITSEO_NAIRA_TOPUPS.map(
    (pack: NairaTopUpPack) => ({
      id: pack.id,
      priceNgn: pack.priceNgn,
      credits: pack.credits,
    }),
  );

  return { plans, topups };
}
