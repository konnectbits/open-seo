import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { organization } from "./better-auth-schema";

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
 * Platform-level configuration & compliance kill-switches.
 */
export const platformSettings = sqliteTable("platform_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

/** Per-organization credit wallet & spend-cap / suspension controls. */
export const orgCreditWallets = sqliteTable("org_credit_wallets", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  usageCredits: integer("usage_credits").notNull().default(500),
  topupCredits: integer("topup_credits").notNull().default(0),
  suspended: integer("suspended", { mode: "boolean" }).notNull().default(false),
  suspendedReason: text("suspended_reason"),
  dailySpendCapUsd: real("daily_spend_cap_usd"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

/** Pre-flight credit reservations settled atomically after provider calls. */
export const creditHolds = sqliteTable(
  "credit_holds",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    pool: text("pool", { enum: ["usage_credits", "topup_credits"] }).notNull(),
    amountCredits: integer("amount_credits").notNull(),
    status: text("status", { enum: ["held", "confirmed", "released"] })
      .notNull()
      .default("held"),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    index("credit_holds_org_status_idx").on(table.organizationId, table.status),
  ],
);

/** Idempotent credit ledger for subscriptions, top-ups, usage debits, refunds, and admin grants. */
export const creditLedgerEntries = sqliteTable(
  "credit_ledger_entries",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    kind: text("kind", {
      enum: [
        "subscription_grant",
        "topup_grant",
        "usage_debit",
        "refund_revoke",
        "admin_adjustment",
      ],
    }).notNull(),
    pool: text("pool", { enum: ["usage_credits", "topup_credits"] }).notNull(),
    deltaCredits: integer("delta_credits").notNull(),
    rawUsd: real("raw_usd"),
    provider: text("provider"),
    feature: text("feature"),
    metadataJson: text("metadata_json"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("credit_ledger_entries_idempotency_idx").on(
      table.idempotencyKey,
    ),
    index("credit_ledger_entries_org_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
  ],
);

/** Organization subscription state (Paystack Naira in v1, extensible for v1.1 USD). */
export const billingSubscriptions = sqliteTable("billing_subscriptions", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("paystack"),
  planId: text("plan_id").notNull().default("free"),
  status: text("status", {
    enum: ["free", "active", "past_due", "canceled"],
  })
    .notNull()
    .default("free"),
  paystackCustomerCode: text("paystack_customer_code"),
  paystackSubscriptionCode: text("paystack_subscription_code"),
  paystackEmailToken: text("paystack_email_token"),
  currentPeriodStart: text("current_period_start"),
  currentPeriodEnd: text("current_period_end"),
  cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" })
    .notNull()
    .default(false),
  graceUntil: text("grace_until"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

/** Naira subscription and top-up invoices/receipts. */
export const billingInvoices = sqliteTable(
  "billing_invoices",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("paystack"),
    externalRef: text("external_ref").notNull(),
    kind: text("kind", { enum: ["subscription", "topup"] }).notNull(),
    amountKobo: integer("amount_kobo").notNull(),
    currency: text("currency").notNull().default("NGN"),
    status: text("status", { enum: ["paid", "failed", "refunded"] }).notNull(),
    creditsGranted: integer("credits_granted").notNull().default(0),
    paidAt: text("paid_at"),
    refundedAt: text("refunded_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("billing_invoices_external_ref_idx").on(table.externalRef),
    index("billing_invoices_org_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
  ],
);

/** Replay-protection ledger for verified payment provider webhooks. */
export const billingWebhookEvents = sqliteTable(
  "billing_webhook_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    processedAt: text("processed_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("billing_webhook_events_provider_event_idx").on(
      table.provider,
      table.eventId,
    ),
  ],
);
