import { sql } from "drizzle-orm";
import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export const providerRoutingRules = pgTable(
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
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("provider_routing_rules_scope_feature_idx").on(
      table.scope,
      table.scopeId,
      table.feature,
    ),
  ],
);

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at").notNull().default(isoNow),
});
