# BitSEO Multi-Tenant SaaS & Multi-Provider Design Plan (`PLAN.md`)

- **Repository**: `/home/konnect/projects/bitseo/open-seo`
- **Design Target**: `chore/sync-upstream-v0.1.37` (`0c8af8d2`, synced cleanly from `every-app/open-seo` `v0.1.37`, 0 conflicts)
- **Brand**: **BitSEO** (placeholder domain `bitseo.example` / `support@bitseo.example` until final domain is provided)
- **Locked v1 Boundaries**:
  - **In v1**: `v0.1.37` upstream sync, feature-level provider abstraction over DataForSEO (keeping `treg`) + ported MIT HybridAPI client (`konnectbits/openseo`), admin routing + compliance kill-switch (`OFF` for clients by default), Naira-first billing via **Paystack** behind a clean `BillingProvider` interface, Free/Starter/Pro/Agency Naira plans, minimal Platform Admin (orgs, plans, credits, routing, suspend, hard spend caps), spend/rate/abuse protection, hosting comparison, isolated BitSEO branding + landing page + emails, lawyer-review legal drafts (incl. Nigeria NDPA 2023), and provider outreach emails.
  - **Deferred to v1.1**: USD / Autumn dual billing (pluggable via `BillingProvider`); full Admin financial/profit analytics dashboards.
  - **Explicit Non-Goals**: **No BYOK** (Bring Your Own Key — platform-managed secrets only). No second auth, organization, or credit system (reuse `AUTH_MODE=hosted`).
- **Verification Note**: Code claims are verified against `open-seo` (`v0.1.37`) and `konnectbits/openseo` (`packages/yepapi`). Direct `curl` requests to `docs.hybridapi.com/llms.txt`, `docs.hybridapi.com/openapi.json`, and `hybridapi.com/terms` were blocked by Cloudflare WAF (`403` HTML); HybridAPI endpoints and prices below are sourced from `konnectbits/openseo/packages/yepapi/src/pricing.ts` and web search summaries, and every unverified price/endpoint is explicitly tagged `[UNVERIFIED — re-check against HybridAPI dashboard/docs before enabling client access]`.

---

## A. Data Providers Architecture

### A.1 Feature-Level Provider Interface (Extending `v0.1.37` Seams)

`v0.1.37` already introduced `SearchProvider` (`src/server/billing/searchCharges.ts`), `meterProviderCalls` / `postSearchBatch` / `settleSearchHold` (`src/server/billing/search.ts`), `serp-provider.ts`, and `organic-serps.ts`. Rather than building a parallel metering stack, BitSEO extends those native seams with a feature-level provider registry:

```ts
export type SeoProviderId = "dataforseo" | "hybridapi" | "cloro";

export type SeoFeature =
  | "organic_serp"
  | "rank_tracking"
  | "keyword_metrics"
  | "keyword_ideas"
  | "keyword_related"
  | "domain_overview"
  | "domain_ranked_keywords"
  | "domain_relevant_pages"
  | "serp_competitors"
  | "backlinks_summary"
  | "backlinks_list"
  | "backlinks_referring_domains"
  | "backlinks_top_pages"
  | "backlinks_history"
  | "local_serp"
  | "local_rank_grid"
  | "business_profile"
  | "business_reviews"
  | "lighthouse"
  | "ai_visibility_google_ai_mode"
  | "ai_visibility_other" // chatgpt, gemini, aio, claude, perplexity, llm_mentions
  | "google_jobs";

export interface ProviderExecutionResult<T> {
  provider: SeoProviderId;
  data: T;
  billing: {
    path: string[];
    costUsd: number;
    costEstimated: boolean;
  };
}

export interface SeoDataProvider {
  readonly id: SeoProviderId;
  supports(feature: SeoFeature, params: unknown): boolean;
  estimateUsd(feature: SeoFeature, params: unknown): number;
  // Feature methods return normalized BitSEO domain types, never raw DataForSEO/HybridAPI envelopes
}
```

- **DataForSEO Adapter (First Implementation)**: Wraps existing `src/server/lib/dataforseo/*` with **zero behavior change** and keeps `treg` (`TREG_API_TOKEN` → `https://treg.to/call/dataforseo/`) intact via `src/server/lib/provider-access.ts`. Also fixes the Phase 1 `parseTaskItems` bug (`envelope.ts:351-354`) so Zod mismatches after a billed `status_code: 20000` throw `DataforseoChargedTaskError` and never leak unbilled spend.
- **HybridAPI Adapter (Ported from `konnectbits/openseo`)**: Ports `packages/yepapi/src/*` into `src/server/lib/hybridapi/` and `apps/api/src/testing/fake-yepapi.ts` into `src/server/lib/hybridapi/fake-hybridapi.ts`:
  - Preserves the MIT `LICENSE` and `Copyright (c) 2026 OpenSEO contributors` notice in `src/server/lib/hybridapi/LICENSE`.
  - Updates default `DEFAULT_BASE_URL` to `https://api.hybridapi.com` (overridable via `HYBRIDAPI_BASE_URL`), auth header `x-api-key` reading `HYBRIDAPI_API_KEY` (accepts both `ha_sk_*` and legacy `yep_sk_*`).
  - Branches on `{ ok: false, error: { code, message } }` (`HybridApiError`), preserving `requestSent === false` detection and key redaction.

---

### A.2 Capability, Field-Mapping & Per-Call Price Table

_(DataForSEO raw USD prices verified from `src/server/lib/dataforseo/pricing.ts`; HybridAPI endpoints & prices from `konnectbits/openseo/packages/yepapi/src/pricing.ts` — marked `[UNVERIFIED]` where Cloudflare WAF prevented live OpenAPI confirmation.)_

| App Feature                                                                 | DataForSEO (Verified)                                                                         | HybridAPI (`packages/yepapi`, `[UNVERIFIED]` live)                                                           | Support Level                                                       | Key Field Mapping Notes                                                                                                                                         | Default v1 Route                                               |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Organic SERP (Live / Analysis)**                                          | `/v3/serp/google/organic/task_post` (`$0.0012–$0.0024` / 10 results) or live (`$0.002`)       | `POST /v1/serp/google` (`$0.01` per page of 10 results, `ceil(depth/10) * $0.01`, max depth 100)             | **Full**                                                            | `depth` maps directly; HybridAPI returns synchronous organic items + `pagesFetched`.                                                                            | DataForSEO (cheaper at depth > 10; HybridAPI fast live option) |
| **Organic Rank Tracking**                                                   | `/v3/serp/google/organic/task_post` (`$0.0006–$0.0012`/10 res) + `goto_url_converter`         | `POST /v1/serp/google` (`$0.01`/page; `stop_at_domain` stops early)                                          | **Partial** (no queued batching; synchronous per keyword)           | Single-provider pinned per `rank_tracking_configs.provider`.                                                                                                    | DataForSEO                                                     |
| **Keyword Metrics (Volume/CPC/KD)**                                         | Labs `keyword_overview` (`$0.012 + $0.00012/row`) or Ads `search_volume` (`$0.09` flat)       | `/v1/seo/keywords/overview` (`$0.03 + $0.03/100`, `clickstreamDoubles`) or `/v1/seo/keywords` (`$0.15` flat) | **Full**                                                            | Map `search_volume`, `cpc`, `competition`, `keyword_difficulty`, `main_intent`, `monthly_searches`.                                                             | DataForSEO                                                     |
| **Keyword Ideas / Suggestions**                                             | Labs `keyword_ideas` / `keyword_suggestions` (`$0.012 + $0.00012/row`)                        | `/v1/seo/keywords/ideas` (`$0.03 + $0.03/100`)                                                               | **Full**                                                            | Normalize `keywords[]` → `KeywordResearchRow[]`; HybridAPI lacks DataForSEO's 8-tuple filter syntax (filter in memory or route filtered queries to DataForSEO). | DataForSEO (HybridAPI switchable)                              |
| **Related Keywords**                                                        | Labs `related_keywords` (`$0.012 + $0.00012/row`)                                             | `/v1/seo/keywords/related` (`$0.03 + $0.03/100`, `clickstreamDoubles`)                                       | **Full**                                                            | Same normalized keyword schema.                                                                                                                                 | DataForSEO (HybridAPI switchable)                              |
| **Domain Overview**                                                         | Labs `domain_rank_overview` (`$0.012`)                                                        | `/v1/seo/domain/overview` (`$0.08` flat) or `/v1/seo/domain/rank-overview` (`$0.04` flat)                    | **Full**                                                            | HybridAPI `overview` returns combined metrics + sample keywords; `rank-overview` maps 1:1 to `etv` + `count`.                                                   | DataForSEO                                                     |
| **Domain Ranked Keywords**                                                  | Labs `ranked_keywords` (`$0.012 + $0.00012/row`)                                              | `/v1/seo/domain/keywords` (`$0.03 + $0.03/100`)                                                              | **Partial** (no DataForSEO 8-tuple filter pushdown)                 | Map `keywords[]` → `DomainKeywordRow[]`; complex server-side filters stay on DataForSEO.                                                                        | DataForSEO                                                     |
| **Domain Relevant Pages**                                                   | Labs `relevant_pages` (`$0.012 + $0.00012/row`)                                               | `/v1/seo/domain/pages` (`$0.03 + $0.03/100`)                                                                 | **Partial**                                                         | Map `pages[]` → `DomainPageRow[]`.                                                                                                                              | DataForSEO                                                     |
| **SERP Competitors**                                                        | Labs `serp_competitors` (`$0.012 + $0.00012/row`)                                             | `/v1/seo/competitors/serp` (`$0.03 + $0.03/100`)                                                             | **Full**                                                            | Map `competitors[]` (`domain`, `avg_position`, `visibility`, `etv`).                                                                                            | DataForSEO                                                     |
| **Backlinks Summary**                                                       | `backlinks/summary/live` (`$0.024`)                                                           | `/v1/seo/backlinks/summary` (`$0.05` flat)                                                                   | **Full**                                                            | Normalize authority rank scale (`0–100` vs HybridAPI scale — verify scale in PR 3 tests).                                                                       | DataForSEO                                                     |
| **Backlinks List / Ref Domains / Top Pages / History**                      | `backlinks/*` (`$0.024 + $0.000036/row`)                                                      | `/v1/seo/backlinks/{list,referring-domains,pages,history}` (`$0.05 + $0.01/100` rows; history `$0.05` flat)  | **Partial** (no subfolder filter pushdown)                          | Map `backlinks`, `referringDomains`, `pages`, `history`; complex filtered views stay on DataForSEO.                                                             | DataForSEO                                                     |
| **Local SERP & Maps Search**                                                | `maps/live` (`$0.002`), `maps/task_post` (`$0.0012`), `local_finder` (`$0.002/10`)            | `/v1/maps/search` (`$0.07` flat)                                                                             | **Partial** (coordinate grid & `local_finder` better on DataForSEO) | Local rank grids (`LocalRankWorkflow`) stay on DataForSEO.                                                                                                      | DataForSEO                                                     |
| **Google Business Profile & Reviews**                                       | `my_business_info` (`$0.0054`), `reviews/task_post` (`$0.001 + $0.0015/10`), `Q&A`, `updates` | `/v1/maps/place` (`$0.05`), `/v1/maps/reviews` (`$0.015/100`, min `$0.01` `[UNVERIFIED]`)                    | **Partial** (no Q&A or GBP updates)                                 | Q&A and updates stay on DataForSEO.                                                                                                                             | DataForSEO                                                     |
| **Lighthouse Audit**                                                        | `on_page/lighthouse/live/json` (`$0.005`)                                                     | `/v1/seo/onpage/lighthouse` (`$0.05` flat)                                                                   | **Full**                                                            | Map Lighthouse JSON payload through `dataforseoLighthousePayload.ts` normalizer.                                                                                | DataForSEO                                                     |
| **AI Visibility — Google AI Mode**                                          | `serp/google/ai_mode`                                                                         | `/v1/serp/google-ai-mode` (`$0.01` flat)                                                                     | **Full**                                                            | Maps answer + citations to `AiEvidence`.                                                                                                                        | DataForSEO (or Cloro / HybridAPI)                              |
| **AI Visibility (ChatGPT, Gemini, AIO, Claude, Perplexity) & LLM Mentions** | `llm_scraper`, `llm_responses`, `llm_mentions`                                                | **None** (`/v1/ai/chat` is generic LLM proxy, not SERP/AI-search scraper)                                    | **None**                                                            | **Stays on DataForSEO** (or Cloro for supported engines).                                                                                                       | DataForSEO                                                     |
| **Google Jobs, Business Categories, SERP Locations, Goto URL Converter**    | DataForSEO `/v3/serp/google/jobs`, `/locations`, `/appendix/goto_url_converter`               | **None**                                                                                                     | **None**                                                            | **Stays on DataForSEO**.                                                                                                                                        | DataForSEO                                                     |

---

### A.3 Routing, Compliance Gate & Safe Failover

1. **Routing Resolution Order** (configured via Admin screen, stored in `provider_routing_rules` table):
   1. **Compliance Kill-Switch Check**: If `compliance_flags.hybridapi_client_enabled === false` and the caller is a non-admin client org → force `dataforseo` (even if a rule points to `hybridapi`). Admin orgs can test `hybridapi` while the client switch is `OFF`.
   2. **Tracker Continuity Pin**: For `rank_tracking_configs`, `local_rank_trackers`, and `ai_trackers`, if `config.provider` is already set, **always** use `config.provider` so historical charts never mix providers.
   3. **Org Override** (`scope = "organization"`, `scopeId = orgId`, `feature`).
   4. **Plan Override** (`scope = "plan"`, `scopeId = planId`, `feature`).
   5. **Global Feature Default** (`scope = "global"`, `feature`) → fallback `"dataforseo"`.
   6. **Capability Guard**: If the chosen provider's `supports(feature, params)` returns `false` (e.g., unsupported filter or feature), route directly to `"dataforseo"` before making any HTTP call.

2. **Safe Failover Policy (Strict No-Double-Bill Invariant)**:
   - **Fail over to backup provider ONLY when the primary provider provably did NOT bill**:
     - HybridAPI: `isInvalidKey` (`401` / `INVALID_API_KEY` / `REVOKED_API_KEY`), `isAccountFrozen` (`403` / `ACCOUNT_FROZEN`), `isInsufficientBalance` (`402` / `NO_CREDITS`), `isRateLimited` (`429`), or `isNetworkError && requestSent === false` (`ECONNREFUSED`/`ENOTFOUND`/connect timeout before send).
     - DataForSEO: `DATAFORSEO_AUTH_FAILED` (`401`/`403`), `DATAFORSEO_BILLING_REQUIRED` (`402`/`40200`/`40210`), `RATE_LIMITED` (`429`), or pre-send connection error.
   - **NEVER retry or fail over automatically** on:
     - `TIMEOUT` (client timeout), `ABORTED` (after request sent), `NETWORK_ERROR` with `requestSent !== false` (dropped connection mid-flight), `INVALID_RESPONSE` (malformed 2xx), or `5xx` where billing is uncertain. Return a clear error to the caller instead.

3. **Provenance, Caching & Credit Alignment**:
   - **DB Tagging**: Add nullable/defaulted `provider` (`text`, default `"dataforseo"`) to `rank_tracking_configs`, `rank_snapshots`, `local_rank_trackers`, `ai_trackers`, `ai_runs`, `backlink_snapshots`, `keyword_metrics`, and `audit_lighthouse_results`.
   - **Cache Keys (`src/server/lib/r2-cache.ts`)**: Update `buildCacheKey(namespace, params)` to require `provider: SeoProviderId` (and `schemaVersion`) for all provider-backed namespaces. Keep the `dataforseo-cache/` R2 prefix (or add `provider-cache/` alongside the Alchemy 7-day lifecycle rule) so existing lifecycle expiration continues working cleanly.
   - **Credits**: Both pre-call UI/API estimates (`quoteFeatureCredits`) and post-call settlement (`meterProviderCalls`) call the **exact same resolved provider** (`provider.estimateUsd(feature, params)` and actual `result.billing.costUsd`). HybridAPI SERP estimates always include `depth` (`Math.ceil(clamp(depth, 1, 100) / 10) * 0.01`).
   - **Secrets**: Platform secrets only (`DATAFORSEO_API_KEY`, `TREG_API_TOKEN`, `HYBRIDAPI_API_KEY`, `HYBRIDAPI_BASE_URL`). **No BYOK.**

---

## B. SaaS Design

### B.1 Client Space (Reusing `AUTH_MODE=hosted`)

- Each paying client is a Better Auth **organization** (`AUTH_MODE=hosted`).
- **What clients see**:
  - **Team / Members & Roles** (`/settings/organization`): Owner, Admin, Member (with `member_projects` scoping). Fix the 2 Phase 1 RBAC bypasses (`aiVisibilityExport.ts:110-114` and `serverFunctions/projects.ts:141-149`) so `member` users can never access unassigned projects.
  - **Projects** (`/projects`, `/p/$projectId/*`): Scoped by `organizationId` + `member_projects`.
  - **Billing, Usage & Invoices** (`/billing`): Current Naira plan, remaining `usage_credits` + `topup_credits`, monthly renewal date, one-click Paystack upgrade/top-up, credit usage history, and NGN payment receipts/invoices.

---

### B.2 Payments — Paystack vs Flutterwave & Naira-First Billing Interface

#### Paystack vs Flutterwave Comparison (Nigeria NGN SaaS)

| Dimension                                   | Paystack (Selected for v1)                                                                                                                                                  | Flutterwave                                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Local NGN Fees**                          | **1.5% + ₦100** (₦100 waived under ₦2,500; **capped at ₦2,000** per tx)                                                                                                     | **2.0%** (1.4% + 0.6% platform fee) + **7.5% VAT on fee**; no ₦2,000 cap on high tickets |
| **International Cards**                     | 3.9% + ₦100                                                                                                                                                                 | 4.8% (settled in NGN for Naira cards)                                                    |
| **Subscriptions & Recurring**               | Mature Plans + Subscriptions API (Cards + Nigeria Direct Debit); webhook events (`subscription.create`, `charge.success`, `invoice.payment_failed`, `subscription.disable`) | Payment Plans + Subscriptions API (`charge.completed`, `subscription.cancelled`)         |
| **Webhook Security**                        | HMAC-SHA512 `x-paystack-signature` computed over raw request body with secret key (cryptographically stronger than static header)                                           | Static `verif-hash` header comparison                                                    |
| **Refunds**                                 | Dashboard + `/refund` API (`refund.processed` / `refund.failed` webhooks); original tx fee not refunded                                                                     | Dashboard + `/refunds` API (min ₦100; requires partial-refund indemnity)                 |
| **Fee Economics on Agency Plan (₦120,000)** | **₦2,000** (capped!) = **1.67%** effective                                                                                                                                  | **₦2,400 + ₦180 VAT = ₦2,580** = **2.15%** effective                                     |

**Recommendation & User Preference**: Use **Paystack** for v1 Naira billing. It is cheaper on Pro/Agency tiers (due to the ₦2,000 cap), uses HMAC-SHA512 webhook signatures, and aligns with your stated preference. Defer USD / Autumn dual billing to **v1.1** behind the `BillingProvider` interface.

#### Billing Interface (`src/server/billing/provider.ts`)

Replace direct Autumn imports in feature/UI layers with a small `BillingProvider` interface backed by a **local DB credit ledger** (`org_credit_wallets`, `credit_holds`, `credit_ledger_entries`, `billing_subscriptions`, `billing_invoices`, `billing_webhook_events`) for Paystack (and cleanly extensible for an `AutumnBillingProvider` in v1.1):

- `ensureOrganizationWallet(orgId, email)`
- `getBillingAccount(orgId)` → `{ planId, status, currency, usageCredits, topupCredits, renewsAt, cancelAtPeriodEnd }`
- `hasPaidPlan(orgId)` / `getPaidPlanId(orgId)`
- `reserveCredits(orgId, calls[], ttlMs)` → atomic DB hold (`usage_credits` first, `topup_credits` second; enforces hard spend caps before approving)
- `settleHold(holdId, actualCredits, idempotencyKey)` → idempotent confirmation/release (eliminates Phase 1 Risk H4)
- `recordSpend(orgId, credits, idempotencyKey)` → idempotent debit with strict overdraft ceiling (eliminates uncapped `overflow`, Risk H2)
- `createSubscriptionCheckout(orgId, planId, returnUrl)` → Paystack `POST /transaction/initialize` with `plan: PAYSTACK_PLAN_CODE` + `metadata: { organizationId, type: "subscription", planId }`
- `createTopUpCheckout(orgId, amountNgn, returnUrl)` → Paystack `POST /transaction/initialize` with `metadata: { organizationId, type: "topup", credits }`
- `cancelSubscription(orgId)` → Paystack `POST /subscription/disable`
- `refundInvoice(invoiceId, reason)` → Paystack `POST /refund` + revokes unspent top-up/cycle credits atomically.

#### Paystack Webhook Lifecycle (`POST /api/billing/paystack/webhook`)

1. **Verify Signature**: Compute `HMAC-SHA512(rawBody, PAYSTACK_SECRET_KEY)` and constant-time compare against `x-paystack-signature`. Reject invalid signatures with `401`.
2. **Idempotency**: Insert `(provider = "paystack", eventId = "<event>:<data.id|reference>")` into `billing_webhook_events` (`UNIQUE(provider, event_id)`). If already processed, return `200 OK` immediately (safe against replays).
3. **Event Handling**:
   - `charge.success`:
     - If `metadata.type === "topup"` → credit `topup_credits` atomically + record paid invoice.
     - If subscription initial charge or renewal → set `status = "active"`, reset monthly `usage_credits` to plan allowance, update `current_period_end`, record paid invoice.
   - `subscription.create`: Store `paystack_subscription_code` & `paystack_email_token` on `billing_subscriptions`.
   - `invoice.payment_failed`: Mark `status = "past_due"`, start **3-day grace window** (read-only access, no new paid API calls), email org billing managers.
   - `subscription.disable` / `subscription.not_renew`: Mark `cancel_at_period_end = true` (or `canceled` once period expires); downgrade to `free` at period end while preserving `topup_credits`.
   - `refund.processed`: Mark invoice `refunded`, deduct unspent granted credits (clamped at 0), and if subscription initial payment was refunded, cancel active plan.

---

### B.3 Naira Plans & Margin Math (v1)

**FX & Cost Assumptions**:

- Baseline FX: **₦1,400 / $1 USD** (CBN NFEM rate verified ~₦1,398 on 2026-12-22).
- FX Stress Buffer: Pricing is sized to remain profitable even if NGN moves to **₦1,700–₦1,800 / $1 USD** (built into the FX cushion + adjustable credit-to-USD rate in config).
- Internal Credit Value: `1,000` credits = `$1.00` retail SEO data value (at `1.28x` markup over DataForSEO raw USD cost → max raw provider cost per `$1.00` of credits = `$0.781`).
- Paystack Local Fee: `1.5% + ₦100` (capped at `₦2,000`).

| Plan        | Monthly Price (NGN)            | Monthly Credits (`usage_credits`) | Max Raw Provider Cost (100% Util @ ₦1,400/$) | Paystack Fee (NGN) | Net Revenue After Fee (NGN) | Worst-Case Gross Margin @ ₦1,400/$      | Worst-Case Gross Margin @ ₦1,750/$ | Plan Limits                                                                |
| ----------- | ------------------------------ | --------------------------------- | -------------------------------------------- | ------------------ | --------------------------- | --------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| **Free**    | **₦0**                         | `500` one-time (`$0.50`)          | ₦547 (`$0.39`) one-time                      | ₦0                 | ₦0                          | Acquisition cost (capped by anti-abuse) | Acquisition cost                   | 1 project, 25-page × 2 concurrent audits, no rank checks/AI Search/top-ups |
| **Starter** | **₦20,000 / mo** (~`$14.29`)   | `10,000` (`$10.00`)               | ₦10,938 (`$7.81`)                            | ₦400               | ₦19,600                     | **₦8,662 (44.2%)**                      | **₦5,928 (30.2%)**                 | `paid_plan`, 1,000 kw/tracker, 10k-page audits, top-ups enabled            |
| **Pro**     | **₦55,000 / mo** (~`$39.29`)   | `30,000` (`$30.00`)               | ₦32,813 (`$23.44`)                           | ₦925               | ₦54,075                     | **₦21,262 (39.3%)**                     | **₦13,059 (24.1%)**                | `paid_plan`, 2,500 kw/tracker, priority support                            |
| **Agency**  | **₦165,000 / mo** (~`$117.86`) | `100,000` (`$100.00`)             | ₦109,375 (`$78.13`)                          | **₦2,000** (cap)   | ₦163,000                    | **₦53,625 (32.9%)**                     | **₦26,281 (16.1%)**                | `paid_plan`, 5,000 kw/tracker, multi-seat agency workspace                 |

- **Top-Ups (NGN, Paid Plans Only)**: `₦15,000` (`7,500` credits), `₦30,000` (`15,000` credits), `₦75,000` (`40,000` credits), `₦150,000` (`85,000` credits) — never expire; ~35–42% worst-case margin at ₦1,400/$ and >18% even at ₦1,750/$.
- _(Note: Typical SaaS credit utilization is 40–65%, so realized gross margins are significantly higher than the 100%-utilization floor above. USD tiers are deferred to v1.1.)_

---

### B.4 Minimal Platform Admin (v1)

Gated by `PLATFORM_ADMIN_EMAILS` env var (comma-separated) + verified session (`requirePlatformAdmin`), mounted at `/admin`:

1. **Organizations & Clients**: Search/list orgs, inspect plan, credit balances (`usage_credits` / `topup_credits`), active status, and **Suspend / Unsuspend** an org (blocks all API/UI/MCP/workflow calls immediately).
2. **Plans & Credits**: Manually grant/deduct org credits (with required audit reason written to `credit_ledger_entries`) or override an org's plan.
3. **Provider Routing & Compliance Switch**: Edit `provider_routing_rules` (global default per feature, org override, plan override) and toggle the 3 compliance kill-switches (`client_mcp_enabled`, `client_raw_exports_enabled`, `client_hybridapi_enabled` — all default **`OFF`**).
4. **Hard Spend Caps**: Configure platform-wide daily/monthly raw USD spend cap and per-org daily/monthly cap overrides.
   _(Full per-provider financial/profit analytics dashboards are deferred to v1.1.)_

---

### B.5 Abuse & Runaway Spend Protection

Addresses Phase 1 Critical/High Risks **C1, C3, H2**:

1. **Hard Spend Caps (`spend_caps` / KV+DB atomic counter)**:
   - **Platform-wide circuit breaker**: Configurable `PLATFORM_DAILY_SPEND_CAP_USD` (default `$50/day`) and `PLATFORM_MONTHLY_SPEND_CAP_USD` (default `$500/mo`). Checked before _every_ paid provider call (DataForSEO, HybridAPI, OpenRouter, Context); when tripped, rejects paid calls with `503 SERVICE_SPEND_CAP_REACHED` and alerts admin.
   - **Per-org hard cap**: Defaults by plan (Free `$0.50` lifetime, Starter `$25/day`, Pro `$60/day`, Agency `$150/day`, overridable in Admin).
2. **Tightened Credit Holds & Fanout Limits**:
   - Replace `overageBehavior: "overflow"` with a strict max overdraft cap of `50` credits (`$0.05`) so abandoned accounts cannot run up unbounded bills.
   - Cap manual `RankCheckWorkflow` fanout per run (`MAX_MANUAL_RANK_TASK_UNITS = 2_000`) and enforce realistic pre-flight holds on agent/research turns.
3. **Signup & Rate-Limit Hardening**:
   - Fail **closed** on Turnstile in `hosted` production (startup error if `TURNSTILE_SECRET_KEY` missing); apply signup velocity limits per IP/subnet and per email domain (blocks custom catch-all domain Sybil farms, including Google OAuth signups).
   - Reduce Free audit limits to `25` pages / `2` concurrent audits.
   - Lower `MCP_RATE_LIMIT` from `5,000/min` to plan-tiered limits (e.g., `60/min` Starter, `180/min` Pro, `600/min` Agency) once MCP is enabled for clients.

---

### B.6 Hosting Comparison: Cloudflare Workers vs Self-Hosted Docker (`celld`)

| Factor                                                 | Cloudflare Workers (`deploy/alchemy/`) — **Recommended**                                                                                                                        | Self-Hosted Docker (`deploy/standalone/compose.yaml`)                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Architecture**                                       | Native Workers (`open-seo` + `open-seo-audit`), Hyperdrive + managed Postgres (Neon/Supabase), R2, KV, Workflows, Durable Objects, Browser Rendering, Turnstile, Rate Limiting. | `celld` Workers emulator + `RustFS` (S3) + Nginx + `crawl-gateway` on a single Linux VPS (4+ GiB RAM, 4 KiB page size).                                                                                                                                                                                                                                                                                                            |
| **Estimated Monthly Cost (Early Launch, 10–200 orgs)** | **~$25–$45/mo**: Workers Paid (`$5`), Managed Postgres (`$19–$25` Neon/Supabase), R2 + KV (`$0–$5` within free/low tier), Loops free/starter (`$0–$20`).                        | **~$20–$40/mo**: 4–8 GiB VPS (Hetzner/DigitalOcean `$12–$24`) + managed Postgres or self-hosted backup storage (`$5–$15`) + Context.dev key for JS rendering (`pay-per-use`).                                                                                                                                                                                                                                                      |
| **What Breaks / Limitations**                          | Requires Cloudflare Workers Paid (Free tier's 50-subrequest cap breaks audits/rank checks) and Hyperdrive + Postgres for `hosted-prod`.                                         | **Multiple hosted SaaS blockers**: 1) Standalone image defaults to `AUTH_MODE=password` (single-tenant; registration closes after first admin user — `docs/SELF_HOSTING_DOCKER.md:26`). 2) No Cloudflare Browser Rendering (`BROWSER` binding absent — requires `CONTEXT_API_KEY`). 3) No Cloudflare `*_RATE_LIMIT` bindings or `FLAGS`. 4) Single-node vertical scaling only; backups require stopping containers (`backup.mjs`). |
| **Ops & Upstream Parity**                              | **100% native** to how `AUTH_MODE=hosted` is developed, tested, and deployed upstream. Zero custom infra patches to maintain across merges.                                     | High maintenance burden to retrofit multi-tenant `hosted` mode, rate limits, and zero-downtime backups onto `celld`.                                                                                                                                                                                                                                                                                                               |

**Recommendation**: Deploy BitSEO on **Cloudflare Workers Paid + Hyperdrive Postgres (Neon or Supabase) + R2 + KV**. It costs roughly the same (~`$25–$45/mo`) as a production VPS while preserving 100% compatibility with `AUTH_MODE=hosted`, Workflows, Durable Objects, Browser Rendering, Rate Limiting, and future upstream merges.

---

### B.7 White-Label Branding (Isolated for Clean Upstream Merges)

Create a single central brand module **`src/shared/brand.ts`**:

```ts
export const BRAND = {
  name: "BitSEO",
  legalEntity: "[YOUR REGISTERED COMPANY NAME]",
  domain: "bitseo.example", // placeholder — replace before launch
  appUrl: "https://app.bitseo.example",
  supportEmail: "support@bitseo.example",
  privacyEmail: "privacy@bitseo.example",
  billingEmail: "billing@bitseo.example",
  jurisdiction: "Federal Republic of Nigeria",
  logoPath: "/brand/bitseo-logo.svg",
  faviconPath: "/brand/bitseo-favicon.svg",
} as const;
```

- Replace client-visible `"OpenSEO"` / `"openseo.so"` strings in app shell, auth pages, billing UI (removing `"Payments run through Stripe"` → `"Payments run through Paystack"`), transactional email templates, and the landing page with `BRAND.*` imports.
- **License Compliance**: Keep upstream `LICENSE` (`MIT`) and copyright notices intact in the repo root, and retain `Copyright (c) 2026 OpenSEO contributors` in `src/server/lib/hybridapi/LICENSE`.

---

### B.8 Legal Drafts (For Nigerian Lawyer Review)

_(Will be placed in `docs/legal/` and served at `/legal/terms`, `/legal/privacy`, `/legal/refunds` in PR 5. Below are the substantive draft outlines to be reviewed by qualified Nigerian legal counsel before launch.)_

1. **Terms of Service (`docs/legal/TERMS.md`)**:
   - Service description (BitSEO SaaS SEO analytics workspace by `[LEGAL ENTITY]`, governed by the laws of the Federal Republic of Nigeria, Lagos State courts / arbitration).
   - Account & organization responsibility, acceptable use (no automated scraping of BitSEO, no credential sharing outside org seats, no reselling BitSEO outputs as a raw API feed).
   - Credit wallet mechanics (`usage_credits` expire monthly on renewal; `topup_credits` do not expire while account is active; pricing in NGN subject to notice for FX/provider changes).
   - Suspension/termination for abuse, non-payment, or provider terms violations; limitation of liability; third-party data disclaimer (metrics are estimates from third-party SEO data providers).
2. **Privacy Policy — Nigeria Data Protection Act (NDPA) 2023 Compliant (`docs/legal/PRIVACY.md`)**:
   - Data Controller details (`[LEGAL ENTITY]`, contact `privacy@bitseo.example`, Data Protection Officer contact).
   - Lawful bases under **NDPA 2023 Section 25**: contract performance (account, billing, SEO workspace), legal obligation (tax/accounting), legitimate interest (fraud/abuse prevention), consent (marketing emails, optional analytics).
   - Categories of data collected (account identity, org membership, project domains/keywords, payment transaction metadata from Paystack — no raw card PANs stored, optional GSC/GA4 OAuth tokens encrypted at rest).
   - Sub-processors & cross-border transfers (**NDPA 2023 Sections 41–43**): Cloudflare (compute/storage), Postgres host, Paystack (Nigeria payments), DataForSEO / HybridAPI (query terms only, no user PII), email provider, Google (OAuth).
   - Data Subject Rights (**NDPA 2023 Part VI**): right of access, rectification, erasure (self-serve account deletion), restriction, portability, withdrawal of consent, and right to lodge a complaint with the **Nigeria Data Protection Commission (NDPC)**.
   - Retention periods and 72-hour breach notification commitment (**NDPA 2023 Section 40**).
3. **Refund Policy (`docs/legal/REFUNDS.md`)**:
   - Subscriptions: Cancellable anytime (access continues until end of billing period). Full refund within **7 days** of initial subscription charge if `< 10%` of monthly credits were consumed; duplicate charges or verified platform billing errors refunded in full.
   - Credit Top-Ups: Non-refundable once >10% consumed; unused top-ups refundable within 7 days of purchase (net of non-refundable Paystack processing fees where permitted by law).
   - Refund timeline: Processed via Paystack within 5–10 business days to original card/bank account; refunds revoke corresponding unspent credits.

---

### B.9 Provider Terms Compliance, Affected Surfaces & Outreach Emails

#### Affected Surfaces Gated Behind Compliance Kill-Switch (`OFF` by Default for Clients)

| Surface                      | Code Location                                                                                                                                                                                                              | Provider Exposure                                                                                              | v1 Switch Flag (Default `OFF` for Clients)                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **MCP Server (`/mcp`)**      | `src/server/mcp/server.ts` (~60 DataForSEO-backed tools across keywords, domain, backlinks, SERP, rank tracking, AI visibility, local SEO)                                                                                 | DataForSEO FAQ explicitly requires a separate written agreement for MCP endpoints exposing its data.           | `client_mcp_enabled = false` (returns `403` with clear message for non-admin orgs until enabled)        |
| **Raw / Bulk Data Exports**  | `src/serverFunctions/keywords.ts` (`exportSavedKeywords`), `src/server/features/ai-visibility/services/aiVisibilityExport.ts` (`/api/ai-visibility/download`), `src/routes/s/$token/raw.ts`, `src/routes/e/$token/data.ts` | Risk of being classified as raw dataset redistribution without transformation.                                 | `client_raw_exports_enabled = false`                                                                    |
| **HybridAPI Client Routing** | `src/server/lib/providers/router.ts` (all HybridAPI endpoints)                                                                                                                                                             | HybridAPI terms forbid reselling "our service" and do not explicitly confirm multi-tenant SaaS display rights. | `client_hybridapi_enabled = false` (admin orgs may test; client orgs stay on DataForSEO until answered) |

#### Draft Outreach Email #1 — DataForSEO

> **To**: `support@dataforseo.com` / Enterprise Sales
> **Subject**: Written Permission Inquiry — Multi-Tenant SEO SaaS + Hosted MCP Endpoints (`BitSEO`)
>
> Hello DataForSEO Team,
>
> We are building **BitSEO**, a commercial multi-tenant SEO SaaS platform (based on the MIT-licensed OpenSEO application) for freelancers, agencies, and businesses in Nigeria and internationally. Users sign in to their own web workspace to run keyword research, rank tracking, domain/backlink analysis, site audits, and reporting, powered on the backend by our platform DataForSEO account.
>
> We reviewed your Terms of Service and FAQ regarding data redistribution and MCP endpoints and want to ensure 100% compliance before launching those features to paying clients:
>
> 1. **SaaS Web Application**: Can you confirm that displaying transformed/aggregated DataForSEO metrics inside our paid multi-tenant SaaS UI (with CSV/report exports for a client's own project) is permitted under standard terms, or whether a specific addendum is required?
> 2. **Hosted MCP Endpoints**: Our platform includes an authenticated Model Context Protocol (`/mcp`) endpoint allowing paying workspace users to query their project SEO data from AI assistants. We have **disabled client access to `/mcp` and raw exports** until we receive written guidance/agreement from you. Could you share the requirements or enterprise agreement needed to enable MCP access for SaaS customers?
>
> Thank you,
> [Your Name] — Founder, BitSEO (`support@bitseo.example`)

#### Draft Outreach Email #2 — HybridAPI (formerly YepAPI)

> **To**: HybridAPI Support / Legal (`support@hybridapi.com` — verify address in dashboard)
> **Subject**: Commercial Multi-Tenant SaaS Usage Clarification — HybridAPI Terms (`BitSEO`)
>
> Hello HybridAPI Team,
>
> We are integrating **HybridAPI** alongside DataForSEO as a backend SEO data provider for **BitSEO**, a multi-tenant SaaS web application where paying clients run keyword research, SERP checks, domain overviews, and backlink analysis inside our product UI (billed through our own subscription plans, not reselling raw API keys or proxying your endpoints).
>
> Your Terms of Service restrict reselling "our service" and do not explicitly state whether displaying HybridAPI data inside a paid multi-tenant SaaS application is permitted. We are keeping **all client traffic disabled on HybridAPI** until we hear back from you.
>
> Could you confirm in writing:
>
> 1. Whether using our platform HybridAPI key to power a commercial multi-tenant SaaS web UI is permitted under your standard terms (and whether CSV exports of project tables are allowed)?
> 2. Whether any attribution, rate, or commercial/enterprise plan addendum is required?
>
> Thank you,
> [Your Name] — Founder, BitSEO (`support@bitseo.example`)

---

## C. Delivery Plan

### C.1 Database Migrations (Dual-Dialect: SQLite/D1 + Postgres)

Every migration ships in **both** `drizzle/sqlite/` and `drizzle/pg/` and must pass `v0.1.37`'s `scripts/check-db-schema.ts` parity check:

1. **PR 2 Migration (`provider_provenance`)**:
   - Add `provider TEXT NOT NULL DEFAULT 'dataforseo'` to `rank_tracking_configs`, `rank_snapshots`, `local_rank_trackers`, `ai_trackers`, `ai_runs`, `backlink_snapshots`, `keyword_metrics`, `audit_lighthouse_results`.
2. **PR 3 Migration (`provider_routing_and_compliance`)**:
   - New table `provider_routing_rules` (`id`, `scope` [`global`|`plan`|`organization`], `scope_id`, `feature`, `primary_provider`, `fallback_provider`, `updated_by`, `updated_at`, unique index on `(scope, scope_id, feature)`).
   - New table `platform_settings` (`key` PK, `value_json`, `updated_by`, `updated_at`) — stores compliance kill-switches (`client_mcp_enabled`, `client_raw_exports_enabled`, `client_hybridapi_enabled`) and platform spend caps.
3. **PR 4 Migration (`paystack_billing_and_ledger`)**:
   - New tables: `org_credit_wallets` (`organization_id` PK, `usage_credits`, `topup_credits`, `suspended`, `suspended_reason`, `daily_spend_cap_usd`, `updated_at`), `credit_holds` (`id` PK, `organization_id`, `pool`, `amount_credits`, `status`, `expires_at`, `created_at`), `credit_ledger_entries` (`id` PK, `organization_id`, `idempotency_key` UNIQUE, `kind`, `pool`, `delta_credits`, `raw_usd`, `provider`, `feature`, `metadata_json`, `created_at`), `billing_subscriptions` (`organization_id` PK, `provider`, `plan_id`, `status`, `paystack_customer_code`, `paystack_subscription_code`, `paystack_email_token`, `current_period_start`, `current_period_end`, `cancel_at_period_end`, `grace_until`, `updated_at`), `billing_invoices` (`id` PK, `organization_id`, `provider`, `external_ref` UNIQUE, `kind`, `amount_kobo`, `currency`, `status`, `credits_granted`, `paid_at`, `refunded_at`, `created_at`), `billing_webhook_events` (`id` PK, `provider`, `event_id` UNIQUE, `event_type`, `processed_at`).

### C.2 New Environment Variables & Secrets

- **HybridAPI**: `HYBRIDAPI_API_KEY` (secret), `HYBRIDAPI_BASE_URL` (optional, default `https://api.hybridapi.com`).
- **Paystack**: `PAYSTACK_SECRET_KEY` (secret), `PAYSTACK_PUBLIC_KEY` (public), `PAYSTACK_PLAN_STARTER`, `PAYSTACK_PLAN_PRO`, `PAYSTACK_PLAN_AGENCY`, `BILLING_PROVIDER` (`paystack` | `autumn`, default `paystack` for BitSEO hosted).
- **Platform Admin & Safety**: `PLATFORM_ADMIN_EMAILS` (comma-separated admin emails), `PLATFORM_DAILY_SPEND_CAP_USD` (default `50`), `PLATFORM_MONTHLY_SPEND_CAP_USD` (default `500`), `NGN_PER_USD_RATE` (default `1400`).

### C.3 Build Order & Effort Estimate (Early Paid Launch)

| PR                      | Branch                                   | Scope                                                                                                                                                                                                                                                                                     | Est. Effort                |
| ----------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **PR 1 (Done locally)** | `chore/sync-upstream-v0.1.37`            | Fast-forward sync `every-app/open-seo` `v0.1.37` (108 commits, 0 conflicts) + verify `pnpm test` & `pnpm ci:check`.                                                                                                                                                                       | 0.5 day _(already synced)_ |
| **PR 2**                | `feat/provider-interface-and-provenance` | Feature-level `SeoDataProvider` interface wrapping DataForSEO (zero behavior change, keeping `treg`), fix `parseTaskItems` zero-charge bug, fix 2 `member_projects` RBAC bypasses, add `provider` DB columns (SQLite + PG) + `provider` in R2 cache keys.                                 | 2–3 days                   |
| **PR 3**                | `feat/hybridapi-provider-and-routing`    | Port MIT YepAPI client & fake (`konnectbits/openseo`, keeping MIT notice) as HybridAPI, implement feature adapters, admin routing rules, per-provider estimation/settlement (incl. SERP depth), safe non-billed failover, compliance kill-switch (`OFF` by default), offline tests.       | 3–4 days                   |
| **PR 4**                | `feat/paystack-naira-billing`            | `BillingProvider` interface, DB credit wallet/holds/ledger (SQLite + PG), Paystack subscriptions + top-ups + HMAC-SHA512 idempotent webhooks + renewals/failures/cancellations/refunds, Naira plans & billing UI updates, offline webhook/replay tests.                                   | 3–4 days                   |
| **PR 5**                | `feat/admin-caps-branding-docs`          | Minimal `/admin` console (orgs, plans, credits, routing, compliance switches, suspend, spend caps), platform/org spend caps + signup abuse hardening, isolated `src/shared/brand.ts` BitSEO white-labeling + landing page + emails, `docs/legal/` (NDPA/Terms/Refunds) + outreach emails. | 2–3 days                   |

### C.4 Questions Before Phase 3 (Optional / Non-Blocking for PR 2)

1. **Final domain & company name**: Can we keep `bitseo.example` / `[YOUR REGISTERED COMPANY NAME]` placeholders in PR 5 until you register/confirm the final domain?
2. **Paystack Plan Codes**: When you're ready to deploy to staging/prod, you'll create the 3 NGN plans in Paystack Test/Live mode and drop the `PLN_*` codes into env vars (offline tests will use fakes).
3. **HybridAPI live pricing verification**: Before flipping `client_hybridapi_enabled = true`, please confirm HybridAPI's current prices in your HybridAPI dashboard (since Cloudflare WAF blocked automated fetching of `docs.hybridapi.com/openapi.json`).
