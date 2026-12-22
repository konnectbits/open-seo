CREATE TABLE `billing_invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`provider` text DEFAULT 'paystack' NOT NULL,
	`external_ref` text NOT NULL,
	`kind` text NOT NULL,
	`amount_kobo` integer NOT NULL,
	`currency` text DEFAULT 'NGN' NOT NULL,
	`status` text NOT NULL,
	`credits_granted` integer DEFAULT 0 NOT NULL,
	`paid_at` text,
	`refunded_at` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_invoices_external_ref_idx` ON `billing_invoices` (`external_ref`);--> statement-breakpoint
CREATE INDEX `billing_invoices_org_created_idx` ON `billing_invoices` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `billing_subscriptions` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`provider` text DEFAULT 'paystack' NOT NULL,
	`plan_id` text DEFAULT 'free' NOT NULL,
	`status` text DEFAULT 'free' NOT NULL,
	`paystack_customer_code` text,
	`paystack_subscription_code` text,
	`paystack_email_token` text,
	`current_period_start` text,
	`current_period_end` text,
	`cancel_at_period_end` integer DEFAULT false NOT NULL,
	`grace_until` text,
	`updated_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `billing_webhook_events` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`event_id` text NOT NULL,
	`event_type` text NOT NULL,
	`processed_at` text DEFAULT (current_timestamp) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_webhook_events_provider_event_idx` ON `billing_webhook_events` (`provider`,`event_id`);--> statement-breakpoint
CREATE TABLE `credit_holds` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`pool` text NOT NULL,
	`amount_credits` integer NOT NULL,
	`status` text DEFAULT 'held' NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `credit_holds_org_status_idx` ON `credit_holds` (`organization_id`,`status`);--> statement-breakpoint
CREATE TABLE `credit_ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`kind` text NOT NULL,
	`pool` text NOT NULL,
	`delta_credits` integer NOT NULL,
	`raw_usd` real,
	`provider` text,
	`feature` text,
	`metadata_json` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `credit_ledger_entries_idempotency_idx` ON `credit_ledger_entries` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `credit_ledger_entries_org_created_idx` ON `credit_ledger_entries` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `org_credit_wallets` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`usage_credits` integer DEFAULT 500 NOT NULL,
	`topup_credits` integer DEFAULT 0 NOT NULL,
	`suspended` integer DEFAULT false NOT NULL,
	`suspended_reason` text,
	`daily_spend_cap_usd` real,
	`updated_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
