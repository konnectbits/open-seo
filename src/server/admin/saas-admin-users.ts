import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  billingSubscriptions,
  creditLedgerEntries,
  member,
  organization,
  orgCreditWallets,
  user,
} from "@/db/schema";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import {
  findCatalogPlan,
  getLiveNairaCatalog,
} from "@/server/billing/plan-catalog";
import { isPlatformAdminEmail } from "@/server/lib/compliance";

export const ADMIN_ME_PATH = "/api/admin/me";

export interface AdminUserOrgMembership {
  organizationId: string;
  organizationName: string;
  role: string;
  planId: string;
}

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  organizations: AdminUserOrgMembership[];
}

export async function handleAdminMeRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }
  try {
    const auth = await resolveUserContextFromHeaders(request.headers);
    const isAdmin = await isPlatformAdminEmail(auth.userEmail);
    return Response.json({ isAdmin });
  } catch {
    return Response.json({ isAdmin: false });
  }
}

export async function listAdminUsers(): Promise<AdminUserRecord[]> {
  const [users, memberships, orgs, subs] = await Promise.all([
    db.select().from(user).orderBy(desc(user.createdAt)).limit(200),
    db.select().from(member).limit(500),
    db.select().from(organization).limit(500),
    db.select().from(billingSubscriptions).limit(500),
  ]);

  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const subByOrg = new Map(subs.map((s) => [s.organizationId, s]));
  const membershipsByUser = new Map<string, AdminUserOrgMembership[]>();

  for (const m of memberships) {
    const org = orgById.get(m.organizationId);
    const sub = subByOrg.get(m.organizationId);
    const planId = sub?.status === "active" ? sub.planId : "free";
    const list = membershipsByUser.get(m.userId) ?? [];
    list.push({
      organizationId: m.organizationId,
      organizationName: org?.name ?? m.organizationId,
      role: m.role,
      planId,
    });
    membershipsByUser.set(m.userId, list);
  }

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    createdAt:
      u.createdAt instanceof Date
        ? u.createdAt.toISOString()
        : String(u.createdAt),
    organizations: membershipsByUser.get(u.id) ?? [],
  }));
}

export async function verifyAdminUserEmail(userId: string): Promise<void> {
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
}

export async function assignOrgPlanByAdmin(
  organizationId: string,
  planId: string,
  adminEmail: string,
): Promise<void> {
  const catalog = await getLiveNairaCatalog();
  const plan = findCatalogPlan(catalog, planId);
  if (!plan) {
    throw new Error(`Unknown plan "${planId}"`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const periodEndIso = new Date(now.getTime() + 30 * 86_400_000).toISOString();
  const status = plan.priceNgn > 0 ? "active" : "free";

  await db
    .insert(billingSubscriptions)
    .values({
      organizationId,
      provider: "paystack",
      planId: plan.id,
      status,
      currentPeriodEnd: periodEndIso,
      cancelAtPeriodEnd: false,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: billingSubscriptions.organizationId,
      set: {
        planId: plan.id,
        status,
        currentPeriodEnd: periodEndIso,
        cancelAtPeriodEnd: false,
        updatedAt: nowIso,
      },
    });

  await db
    .insert(orgCreditWallets)
    .values({
      organizationId,
      usageCredits: plan.monthlyCredits,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: orgCreditWallets.organizationId,
      set: {
        usageCredits: plan.monthlyCredits,
        updatedAt: nowIso,
      },
    });

  await db.insert(creditLedgerEntries).values({
    id: crypto.randomUUID(),
    organizationId,
    idempotencyKey: `admin:plan:${crypto.randomUUID()}`,
    kind: "admin_adjustment",
    pool: "usage_credits",
    deltaCredits: plan.monthlyCredits,
    metadataJson: JSON.stringify({
      action: "assign_org_plan",
      planId: plan.id,
      adminEmail,
    }),
    createdAt: nowIso,
  });
}
