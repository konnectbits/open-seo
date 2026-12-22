import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  billingInvoices,
  billingSubscriptions,
  billingWebhookEvents,
  creditLedgerEntries,
  orgCreditWallets,
} from "@/db/schema";

export interface PaystackBillingStore {
  recordWebhookEventIfNew(eventId: string, eventType: string): Promise<boolean>;
  activateSubscription(input: {
    organizationId: string;
    planId: string;
    monthlyCredits: number;
    externalRef: string;
    amountKobo: number;
    customerCode?: string;
    periodEndIso: string;
    idempotencyKey: string;
  }): Promise<void>;
  grantTopUp(input: {
    organizationId: string;
    credits: number;
    externalRef: string;
    amountKobo: number;
    idempotencyKey: string;
  }): Promise<void>;
  attachSubscriptionCodes(input: {
    organizationId: string;
    subscriptionCode: string;
    emailToken?: string;
    customerCode?: string;
  }): Promise<void>;
  markPaymentFailed(input: {
    organizationId: string;
    graceUntilIso: string;
  }): Promise<void>;
  markSubscriptionCancelAtPeriodEnd(organizationId: string): Promise<void>;
  processRefund(input: {
    externalRef: string;
    idempotencyKey: string;
  }): Promise<void>;
}

export function createDbPaystackBillingStore(): PaystackBillingStore {
  return {
    async recordWebhookEventIfNew(eventId, eventType) {
      const existing = await db
        .select({ id: billingWebhookEvents.id })
        .from(billingWebhookEvents)
        .where(eq(billingWebhookEvents.eventId, eventId))
        .limit(1);
      if (existing.length > 0) return false;
      await db.insert(billingWebhookEvents).values({
        id: crypto.randomUUID(),
        provider: "paystack",
        eventId,
        eventType,
        processedAt: new Date().toISOString(),
      });
      return true;
    },

    async activateSubscription(input) {
      const nowIso = new Date().toISOString();
      await db
        .insert(orgCreditWallets)
        .values({
          organizationId: input.organizationId,
          usageCredits: input.monthlyCredits,
          topupCredits: 0,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: orgCreditWallets.organizationId,
          set: { usageCredits: input.monthlyCredits, updatedAt: nowIso },
        });

      await db
        .insert(billingSubscriptions)
        .values({
          organizationId: input.organizationId,
          provider: "paystack",
          planId: input.planId,
          status: "active",
          paystackCustomerCode: input.customerCode ?? null,
          currentPeriodStart: nowIso,
          currentPeriodEnd: input.periodEndIso,
          cancelAtPeriodEnd: false,
          graceUntil: null,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: billingSubscriptions.organizationId,
          set: {
            planId: input.planId,
            status: "active",
            paystackCustomerCode: input.customerCode ?? null,
            currentPeriodStart: nowIso,
            currentPeriodEnd: input.periodEndIso,
            cancelAtPeriodEnd: false,
            graceUntil: null,
            updatedAt: nowIso,
          },
        });

      await db
        .insert(billingInvoices)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          provider: "paystack",
          externalRef: input.externalRef,
          kind: "subscription",
          amountKobo: input.amountKobo,
          currency: "NGN",
          status: "paid",
          creditsGranted: input.monthlyCredits,
          paidAt: nowIso,
          createdAt: nowIso,
        })
        .onConflictDoNothing();

      await db
        .insert(creditLedgerEntries)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          idempotencyKey: input.idempotencyKey,
          kind: "subscription_grant",
          pool: "usage_credits",
          deltaCredits: input.monthlyCredits,
          createdAt: nowIso,
        })
        .onConflictDoNothing();
    },

    async grantTopUp(input) {
      const nowIso = new Date().toISOString();
      await db
        .insert(orgCreditWallets)
        .values({
          organizationId: input.organizationId,
          usageCredits: 0,
          topupCredits: input.credits,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: orgCreditWallets.organizationId,
          set: {
            topupCredits: sql`${orgCreditWallets.topupCredits} + ${input.credits}`,
            updatedAt: nowIso,
          },
        });

      await db
        .insert(billingInvoices)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          provider: "paystack",
          externalRef: input.externalRef,
          kind: "topup",
          amountKobo: input.amountKobo,
          currency: "NGN",
          status: "paid",
          creditsGranted: input.credits,
          paidAt: nowIso,
          createdAt: nowIso,
        })
        .onConflictDoNothing();

      await db
        .insert(creditLedgerEntries)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          idempotencyKey: input.idempotencyKey,
          kind: "topup_grant",
          pool: "topup_credits",
          deltaCredits: input.credits,
          createdAt: nowIso,
        })
        .onConflictDoNothing();
    },

    async attachSubscriptionCodes(input) {
      await db
        .update(billingSubscriptions)
        .set({
          paystackSubscriptionCode: input.subscriptionCode,
          paystackEmailToken: input.emailToken ?? null,
          paystackCustomerCode: input.customerCode ?? null,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(billingSubscriptions.organizationId, input.organizationId));
    },

    async markPaymentFailed(input) {
      await db
        .update(billingSubscriptions)
        .set({
          status: "past_due",
          graceUntil: input.graceUntilIso,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(billingSubscriptions.organizationId, input.organizationId));
    },

    async markSubscriptionCancelAtPeriodEnd(organizationId) {
      await db
        .update(billingSubscriptions)
        .set({
          cancelAtPeriodEnd: true,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(billingSubscriptions.organizationId, organizationId));
    },

    async processRefund(input) {
      const [invoice] = await db
        .select()
        .from(billingInvoices)
        .where(eq(billingInvoices.externalRef, input.externalRef))
        .limit(1);
      if (!invoice || invoice.status === "refunded") return;

      const nowIso = new Date().toISOString();
      await db
        .update(billingInvoices)
        .set({ status: "refunded", refundedAt: nowIso })
        .where(eq(billingInvoices.id, invoice.id));

      const pool = invoice.kind === "topup" ? "topup_credits" : "usage_credits";
      if (invoice.creditsGranted > 0) {
        await db
          .update(orgCreditWallets)
          .set(
            pool === "topup_credits"
              ? {
                  topupCredits: sql`MAX(0, ${orgCreditWallets.topupCredits} - ${invoice.creditsGranted})`,
                  updatedAt: nowIso,
                }
              : {
                  usageCredits: sql`MAX(0, ${orgCreditWallets.usageCredits} - ${invoice.creditsGranted})`,
                  updatedAt: nowIso,
                },
          )
          .where(eq(orgCreditWallets.organizationId, invoice.organizationId));

        await db
          .insert(creditLedgerEntries)
          .values({
            id: crypto.randomUUID(),
            organizationId: invoice.organizationId,
            idempotencyKey: input.idempotencyKey,
            kind: "refund_revoke",
            pool,
            deltaCredits: -invoice.creditsGranted,
            createdAt: nowIso,
          })
          .onConflictDoNothing();
      }

      if (invoice.kind === "subscription") {
        await db
          .update(billingSubscriptions)
          .set({ status: "canceled", updatedAt: nowIso })
          .where(
            eq(billingSubscriptions.organizationId, invoice.organizationId),
          );
      }
    },
  };
}
