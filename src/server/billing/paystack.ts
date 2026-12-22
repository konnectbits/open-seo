import { z } from "zod";
import { getPlatformSecretValue } from "@/server/lib/platform-secrets";
import { findCatalogPlan, getLiveNairaCatalog } from "./plan-catalog";
import {
  createDbPaystackBillingStore,
  type PaystackBillingStore,
} from "./paystack-store";

export const PAYSTACK_WEBHOOK_PATH = "/api/billing/paystack/webhook";

const GRACE_PERIOD_DAYS = 3;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signPaystackPayload(
  rawBody: string,
  secretKey: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secretKey),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretKey: string,
): Promise<boolean> {
  if (!signatureHeader || !secretKey) return false;
  const expected = await signPaystackPayload(rawBody, secretKey);
  return timingSafeEqualStr(signatureHeader.trim().toLowerCase(), expected);
}

const paystackWebhookEventSchema = z.object({
  event: z.string().min(1),
  data: z
    .object({
      id: z.union([z.string(), z.number()]).optional(),
      reference: z.string().optional(),
      amount: z.number().optional(),
      currency: z.string().optional(),
      subscription_code: z.string().optional(),
      email_token: z.string().optional(),
      next_payment_date: z.string().optional(),
      customer: z
        .object({
          customer_code: z.string().optional(),
          email: z.string().optional(),
        })
        .optional(),
      plan: z
        .object({
          plan_code: z.string().optional(),
          name: z.string().optional(),
        })
        .optional(),
      metadata: z
        .object({
          organizationId: z.string().optional(),
          type: z.enum(["subscription", "topup"]).optional(),
          planId: z.string().optional(),
          credits: z.number().optional(),
        })
        .optional(),
      transaction_reference: z.string().optional(),
    })
    .optional(),
});

export type PaystackWebhookEvent = z.infer<typeof paystackWebhookEventSchema>;

async function handleChargeSuccess(
  data: NonNullable<PaystackWebhookEvent["data"]>,
  eventId: string,
  store: PaystackBillingStore,
  now: Date,
): Promise<void> {
  const orgId = data.metadata?.organizationId;
  if (!orgId) return;
  const currency = (data.currency ?? "").trim().toUpperCase();
  if (currency !== "NGN") return;
  const amountKobo =
    typeof data.amount === "number" && Number.isFinite(data.amount)
      ? Math.floor(data.amount)
      : 0;
  if (amountKobo <= 0) return;

  const externalRef = data.reference ?? eventId;
  const catalog = await getLiveNairaCatalog();
  if (data.metadata?.type === "topup") {
    const matchedPack = catalog.topups.find(
      (pack) => pack.priceNgn * 100 === amountKobo,
    );
    const credits = matchedPack?.credits ?? 0;
    if (credits > 0) {
      await store.grantTopUp({
        organizationId: orgId,
        credits,
        externalRef,
        amountKobo,
        idempotencyKey: `paystack:${eventId}`,
      });
    }
    return;
  }

  const plan = findCatalogPlan(catalog, data.metadata?.planId ?? "starter");
  if (!plan) return;
  const planPriceKobo = plan.priceNgn * 100;
  if (planPriceKobo <= 0 || amountKobo < planPriceKobo) return;

  const periodEnd = new Date(now.getTime() + 30 * 86_400_000);
  await store.activateSubscription({
    organizationId: orgId,
    planId: plan.id,
    monthlyCredits: plan.monthlyCredits,
    externalRef,
    amountKobo,
    customerCode: data.customer?.customer_code,
    periodEndIso: data.next_payment_date ?? periodEnd.toISOString(),
    idempotencyKey: `paystack:${eventId}`,
  });
}

export async function processPaystackWebhookEvent(
  payload: PaystackWebhookEvent,
  store: PaystackBillingStore,
  now = new Date(),
): Promise<{ ok: true; duplicate: boolean; event: string }> {
  const data = payload.data ?? {};
  const keyPart =
    data.reference ??
    data.transaction_reference ??
    data.subscription_code ??
    (data.id !== undefined ? String(data.id) : "unknown");
  const eventId = `${payload.event}:${keyPart}`;

  const isNew = await store.recordWebhookEventIfNew(eventId, payload.event);
  if (!isNew) {
    return { ok: true, duplicate: true, event: payload.event };
  }

  const orgId = data.metadata?.organizationId;
  switch (payload.event) {
    case "charge.success": {
      await handleChargeSuccess(data, eventId, store, now);
      break;
    }

    case "subscription.create": {
      if (orgId && data.subscription_code) {
        await store.attachSubscriptionCodes({
          organizationId: orgId,
          subscriptionCode: data.subscription_code,
          emailToken: data.email_token,
          customerCode: data.customer?.customer_code,
        });
      }
      break;
    }

    case "invoice.payment_failed": {
      if (orgId) {
        const graceUntil = new Date(
          now.getTime() + GRACE_PERIOD_DAYS * 86_400_000,
        );
        await store.markPaymentFailed({
          organizationId: orgId,
          graceUntilIso: graceUntil.toISOString(),
        });
      }
      break;
    }

    case "subscription.disable":
    case "subscription.not_renew": {
      if (orgId) {
        await store.markSubscriptionCancelAtPeriodEnd(orgId);
      }
      break;
    }

    case "refund.processed": {
      const ref = data.transaction_reference ?? data.reference;
      if (ref) {
        await store.processRefund({
          externalRef: ref,
          idempotencyKey: `paystack:${eventId}`,
        });
      }
      break;
    }
  }

  return { ok: true, duplicate: false, event: payload.event };
}

export async function handlePaystackWebhook(
  request: Request,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  const secretKey = await getPlatformSecretValue("PAYSTACK_SECRET_KEY");
  if (!secretKey) {
    return new Response("Paystack webhook not configured", { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  const valid = await verifyPaystackSignature(rawBody, signature, secretKey);
  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const parsed = paystackWebhookEventSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return new Response("Invalid payload", { status: 400 });
  }

  const result = await processPaystackWebhookEvent(
    parsed.data,
    createDbPaystackBillingStore(),
  );
  return Response.json(result, { status: 200 });
}
