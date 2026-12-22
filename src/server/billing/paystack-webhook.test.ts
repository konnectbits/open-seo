import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));

import {
  BITSEO_NAIRA_PLANS,
  calculatePaystackFeeKobo,
  calculatePlanMarginNgn,
} from "@/shared/naira-plans";
import {
  processPaystackWebhookEvent,
  signPaystackPayload,
  verifyPaystackSignature,
} from "./paystack";
import type { PaystackBillingStore } from "./paystack-store";

function createInMemoryPaystackStore() {
  const seenEvents = new Set<string>();
  const wallets = new Map<
    string,
    { usageCredits: number; topupCredits: number }
  >();
  const subscriptions = new Map<
    string,
    {
      planId: string;
      status: string;
      cancelAtPeriodEnd: boolean;
      graceUntil: string | null;
      subscriptionCode?: string;
    }
  >();
  const invoices = new Map<
    string,
    {
      organizationId: string;
      kind: "subscription" | "topup";
      creditsGranted: number;
      status: string;
    }
  >();

  const store: PaystackBillingStore = {
    async recordWebhookEventIfNew(eventId) {
      if (seenEvents.has(eventId)) return false;
      seenEvents.add(eventId);
      return true;
    },
    async activateSubscription(input) {
      const existing = wallets.get(input.organizationId) ?? {
        usageCredits: 0,
        topupCredits: 0,
      };
      wallets.set(input.organizationId, {
        ...existing,
        usageCredits: input.monthlyCredits,
      });
      subscriptions.set(input.organizationId, {
        planId: input.planId,
        status: "active",
        cancelAtPeriodEnd: false,
        graceUntil: null,
      });
      invoices.set(input.externalRef, {
        organizationId: input.organizationId,
        kind: "subscription",
        creditsGranted: input.monthlyCredits,
        status: "paid",
      });
    },
    async grantTopUp(input) {
      const existing = wallets.get(input.organizationId) ?? {
        usageCredits: 0,
        topupCredits: 0,
      };
      wallets.set(input.organizationId, {
        ...existing,
        topupCredits: existing.topupCredits + input.credits,
      });
      invoices.set(input.externalRef, {
        organizationId: input.organizationId,
        kind: "topup",
        creditsGranted: input.credits,
        status: "paid",
      });
    },
    async attachSubscriptionCodes(input) {
      const sub = subscriptions.get(input.organizationId);
      if (sub) {
        sub.subscriptionCode = input.subscriptionCode;
      }
    },
    async markPaymentFailed(input) {
      const sub = subscriptions.get(input.organizationId);
      if (sub) {
        sub.status = "past_due";
        sub.graceUntil = input.graceUntilIso;
      }
    },
    async markSubscriptionCancelAtPeriodEnd(organizationId) {
      const sub = subscriptions.get(organizationId);
      if (sub) {
        sub.cancelAtPeriodEnd = true;
      }
    },
    async processRefund(input) {
      const inv = invoices.get(input.externalRef);
      if (!inv || inv.status === "refunded") return;
      inv.status = "refunded";
      const wallet = wallets.get(inv.organizationId);
      if (wallet) {
        if (inv.kind === "topup") {
          wallet.topupCredits = Math.max(
            0,
            wallet.topupCredits - inv.creditsGranted,
          );
        } else {
          wallet.usageCredits = Math.max(
            0,
            wallet.usageCredits - inv.creditsGranted,
          );
        }
      }
      if (inv.kind === "subscription") {
        const sub = subscriptions.get(inv.organizationId);
        if (sub) sub.status = "canceled";
      }
    },
  };

  return { store, wallets, subscriptions, invoices };
}

describe("PR 4: Paystack Naira billing, plans, HMAC-SHA512 & webhook idempotency", () => {
  it("calculates Paystack NGN fees (with ₦2,500 waiver and ₦2,000 cap) and positive plan margins", () => {
    expect(calculatePaystackFeeKobo(200_000)).toBe(3_000); // ₦2,000 -> 1.5%, no ₦100 flat fee
    expect(calculatePaystackFeeKobo(2_000_000)).toBe(40_000); // ₦20,000 -> ₦400
    expect(calculatePaystackFeeKobo(16_500_000)).toBe(200_000); // ₦165,000 -> capped at ₦2,000

    for (const plan of [
      BITSEO_NAIRA_PLANS.starter,
      BITSEO_NAIRA_PLANS.pro,
      BITSEO_NAIRA_PLANS.agency,
    ]) {
      const base = calculatePlanMarginNgn(plan, 1_400);
      const stressed = calculatePlanMarginNgn(plan, 1_750);
      expect(base.grossMarginNgn).toBeGreaterThan(0);
      expect(stressed.grossMarginNgn).toBeGreaterThan(0);
    }
  });

  it("verifies HMAC-SHA512 x-paystack-signature and rejects tampered bodies", async () => {
    const secret = "sk_test_fake_paystack_secret";
    const body = JSON.stringify({ event: "charge.success", data: { id: 1 } });
    const sig = await signPaystackPayload(body, secret);

    expect(await verifyPaystackSignature(body, sig, secret)).toBe(true);
    expect(await verifyPaystackSignature(`${body} `, sig, secret)).toBe(false);
    expect(await verifyPaystackSignature(body, null, secret)).toBe(false);
  });

  it("handles replayed webhooks idempotently and covers renewals, top-ups, failures, cancellations & refunds", async () => {
    const { store, wallets, subscriptions, invoices } =
      createInMemoryPaystackStore();
    const now = new Date("2026-12-22T10:00:00.000Z");

    // 1. Subscription charge.success delivered TWICE -> credits granted once
    const subEvent = {
      event: "charge.success",
      data: {
        reference: "ref_sub_001",
        amount: 2_000_000,
        currency: "NGN",
        metadata: {
          organizationId: "org_ng_1",
          type: "subscription" as const,
          planId: "starter",
        },
      },
    };
    const first = await processPaystackWebhookEvent(subEvent, store, now);
    const replay = await processPaystackWebhookEvent(subEvent, store, now);
    expect(first.duplicate).toBe(false);
    expect(replay.duplicate).toBe(true);
    expect(wallets.get("org_ng_1")?.usageCredits).toBe(10_000);
    expect(subscriptions.get("org_ng_1")?.status).toBe("active");

    // 2. Top-up charge.success replayed -> topup_credits added exactly once
    const topupEvent = {
      event: "charge.success",
      data: {
        reference: "ref_topup_001",
        amount: 1_500_000,
        currency: "NGN",
        metadata: {
          organizationId: "org_ng_1",
          type: "topup" as const,
          credits: 7_500,
        },
      },
    };
    await processPaystackWebhookEvent(topupEvent, store, now);
    await processPaystackWebhookEvent(topupEvent, store, now);
    expect(wallets.get("org_ng_1")?.topupCredits).toBe(7_500);

    // 3. Failed renewal -> past_due with 3-day grace window
    await processPaystackWebhookEvent(
      {
        event: "invoice.payment_failed",
        data: {
          id: "inv_fail_1",
          metadata: { organizationId: "org_ng_1" },
        },
      },
      store,
      now,
    );
    expect(subscriptions.get("org_ng_1")?.status).toBe("past_due");
    expect(subscriptions.get("org_ng_1")?.graceUntil).toBe(
      "2026-12-25T10:00:00.000Z",
    );

    // 4. Cancellation -> cancelAtPeriodEnd = true
    await processPaystackWebhookEvent(
      {
        event: "subscription.disable",
        data: {
          subscription_code: "SUB_123",
          metadata: { organizationId: "org_ng_1" },
        },
      },
      store,
      now,
    );
    expect(subscriptions.get("org_ng_1")?.cancelAtPeriodEnd).toBe(true);

    // 5. Refund -> marks invoice refunded and revokes topup credits
    await processPaystackWebhookEvent(
      {
        event: "refund.processed",
        data: { transaction_reference: "ref_topup_001" },
      },
      store,
      now,
    );
    expect(invoices.get("ref_topup_001")?.status).toBe("refunded");
    expect(wallets.get("org_ng_1")?.topupCredits).toBe(0);
  });
});
