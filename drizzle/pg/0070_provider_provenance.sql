ALTER TABLE "backlink_snapshots" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "keyword_metrics" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "rank_snapshots" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "rank_tracking_configs" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_lighthouse_results" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_rank_trackers" ADD COLUMN "provider" text DEFAULT 'dataforseo' NOT NULL;