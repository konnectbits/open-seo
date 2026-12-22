CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value_json" text NOT NULL,
	"updated_by" text,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_routing_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"scope" text DEFAULT 'global' NOT NULL,
	"scope_id" text DEFAULT '*' NOT NULL,
	"feature" text NOT NULL,
	"primary_provider" text DEFAULT 'dataforseo' NOT NULL,
	"fallback_provider" text,
	"updated_by" text,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "provider_routing_rules_scope_feature_idx" ON "provider_routing_rules" USING btree ("scope","scope_id","feature");