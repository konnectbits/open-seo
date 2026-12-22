import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * Admin-configurable provider routing rules:
 * - scope = "global" (scopeId = "*")
 * - scope = "plan" (scopeId = planId)
 * - scope = "organization" (scopeId = organizationId)
 */
export const providerRoutingRules = sqliteTable(
  "provider_routing_rules",
  {
    id: text("id").primaryKey(),
    scope: text("scope", { enum: ["global", "plan", "organization"] })
      .notNull()
      .default("global"),
    scopeId: text("scope_id").notNull().default("*"),
    feature: text("feature").notNull(),
    primaryProvider: text("primary_provider").notNull().default("dataforseo"),
    fallbackProvider: text("fallback_provider"),
    updatedBy: text("updated_by"),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("provider_routing_rules_scope_feature_idx").on(
      table.scope,
      table.scopeId,
      table.feature,
    ),
  ],
);

/**
 * Platform-level configuration & compliance kill-switches
 * (e.g. client_mcp_enabled, client_raw_exports_enabled, client_hybridapi_enabled,
 * platform_daily_spend_cap_usd, platform_monthly_spend_cap_usd).
 */
export const platformSettings = sqliteTable("platform_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});
