import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import { getVerificationRules } from "@/features/settings/repository";
import { can } from "@/lib/auth/permissions";
import type { Role } from "@/lib/auth/roles";

/**
 * Admin dashboard figures (MASTER_PROMPT §23, PHASE_8_PLAN §4 item 1).
 * Every number is a live count from MongoDB at request time. Nothing is
 * estimated, sampled or filled in: an empty database shows zeros. Conversions
 * and revenue are not shown, because no affiliate network data exists.
 * "Verified" uses the same rule as the public pages (stored status "verified"
 * and a successful check within the staleness window).
 */

const DAY_MS = 86_400_000;
export const CLICK_WINDOW_DAYS = 90; // the click retention limit (D-023)
export const EXPIRING_WITHIN_DAYS = 7;

export type PendingItem = { kind: "coupon" | "deal" | "review"; id: string; title: string; storeName: string | null; createdAt: Date };
export type ExpiringItem = { kind: "coupon" | "deal"; id: string; title: string; storeName: string; storeSlug: string; expiresAt: Date };
export type ActivityItem = { id: string; actor: string; action: string; entity: string; entityId: string; createdAt: Date };

export type DashboardData = {
  generatedAt: Date;
  moderation: { pendingSubmissions: number; pendingReviews: number; oldest: PendingItem[] };
  content: null | {
    publishedStores: number;
    activeCoupons: number;
    verifiedCoupons: number;
    staleVerifications: number;
    expiredCoupons: number;
    activeDeals: number;
    registeredMembers: number;
    approvedReviews: number;
    outboundClicks: number;
    staleAfterDays: number;
    expiring: ExpiringItem[];
  };
  activity: null | ActivityItem[];
};

function text(v: unknown, max = 120): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

async function storeNames(db: Db, ids: ObjectId[]): Promise<Map<string, { name: string; slug: string }>> {
  if (!ids.length) return new Map();
  const rows = await col(db, "stores")
    .find({ _id: { $in: ids } }, { projection: { name: 1, slug: 1 } })
    .toArray();
  return new Map(rows.map((r) => [r._id.toHexString(), { name: r.name, slug: r.slug }]));
}

async function loadModeration(db: Db): Promise<DashboardData["moderation"]> {
  const [pendingSubmissions, pendingReviews, subs, reviews] = await Promise.all([
    col(db, "submissions").countDocuments({ status: "pending" }),
    col(db, "reviews").countDocuments({ status: "pending" }),
    col(db, "submissions")
      .find({ status: "pending" }, { projection: { type: 1, payload: 1, storeId: 1, createdAt: 1 } })
      .sort({ createdAt: 1 })
      .limit(5)
      .toArray(),
    col(db, "reviews")
      .find({ status: "pending" }, { projection: { title: 1, storeId: 1, createdAt: 1 } })
      .sort({ createdAt: 1 })
      .limit(5)
      .toArray(),
  ]);
  const ids = [...subs.map((s) => s.storeId), ...reviews.map((r) => r.storeId)].filter((v): v is ObjectId => v instanceof ObjectId);
  const names = await storeNames(db, ids);
  const items: PendingItem[] = [
    ...subs.map((s) => ({
      kind: (s.type === "deal" ? "deal" : "coupon") as PendingItem["kind"],
      id: s._id.toHexString(),
      title: text((s.payload as Record<string, unknown>).title) || (s.type === "deal" ? "Hot deal" : "Coupon"),
      storeName: s.storeId ? (names.get(s.storeId.toHexString())?.name ?? null) : null,
      createdAt: s.createdAt,
    })),
    ...reviews.map((r) => ({
      kind: "review" as const,
      id: r._id.toHexString(),
      title: text(r.title) || "Review",
      storeName: names.get(r.storeId.toHexString())?.name ?? null,
      createdAt: r.createdAt,
    })),
  ];
  items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return { pendingSubmissions, pendingReviews, oldest: items.slice(0, 5) };
}

async function loadContent(db: Db, now: Date): Promise<NonNullable<DashboardData["content"]>> {
  const rules = await getVerificationRules(db);
  const freshSince = new Date(now.getTime() - rules.staleAfterDays * DAY_MS);
  const soon = new Date(now.getTime() + EXPIRING_WITHIN_DAYS * DAY_MS);
  const active = activeCouponFilter(now);
  const [
    publishedStores,
    activeCoupons,
    verifiedCoupons,
    staleVerifications,
    expiredCoupons,
    activeDeals,
    registeredMembers,
    approvedReviews,
    outboundClicks,
    expiringCoupons,
    expiringDeals,
  ] = await Promise.all([
    col(db, "stores").countDocuments({ status: "published" }),
    col(db, "coupons").countDocuments(active),
    col(db, "coupons").countDocuments({ ...active, "verification.status": "verified", "verification.lastSuccessAt": { $gte: freshSince } }),
    // Verified once, but not within the window: these need re-checking.
    col(db, "coupons").countDocuments({
      ...active,
      "verification.status": "verified",
      $or: [{ "verification.lastSuccessAt": { $lt: freshSince } }, { "verification.lastSuccessAt": { $exists: false } }],
    }),
    col(db, "coupons").countDocuments({ status: "published", expiresAt: { $lte: now } }),
    col(db, "deals").countDocuments(activeDealFilter(now)),
    col(db, "users").countDocuments({ emailVerified: true }),
    col(db, "reviews").countDocuments({ status: "approved" }),
    col(db, "click_events").countDocuments({ createdAt: { $gte: new Date(now.getTime() - CLICK_WINDOW_DAYS * DAY_MS) } }),
    col(db, "coupons")
      .find({ ...active, expiresAt: { $gt: now, $lte: soon } }, { projection: { title: 1, storeId: 1, expiresAt: 1 } })
      .sort({ expiresAt: 1 })
      .limit(5)
      .toArray(),
    col(db, "deals")
      .find({ ...activeDealFilter(now), expiresAt: { $gt: now, $lte: soon } }, { projection: { title: 1, storeId: 1, expiresAt: 1 } })
      .sort({ expiresAt: 1 })
      .limit(5)
      .toArray(),
  ]);
  const names = await storeNames(db, [...expiringCoupons, ...expiringDeals].map((r) => r.storeId));
  const expiring: ExpiringItem[] = [
    ...expiringCoupons.map((c) => ({ kind: "coupon" as const, id: c._id.toHexString(), title: c.title, storeId: c.storeId, expiresAt: c.expiresAt! })),
    ...expiringDeals.map((d) => ({ kind: "deal" as const, id: d._id.toHexString(), title: d.title, storeId: d.storeId, expiresAt: d.expiresAt! })),
  ]
    .flatMap(({ storeId, ...rest }) => {
      const store = names.get(storeId.toHexString());
      return store ? [{ ...rest, storeName: store.name, storeSlug: store.slug }] : [];
    })
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
    .slice(0, 5);
  return {
    publishedStores,
    activeCoupons,
    verifiedCoupons,
    staleVerifications,
    expiredCoupons,
    activeDeals,
    registeredMembers,
    approvedReviews,
    outboundClicks,
    staleAfterDays: rules.staleAfterDays,
    expiring,
  };
}

/** Recent staff actions. Only names and action keys: before/after values are not shown here. */
async function loadActivity(db: Db): Promise<ActivityItem[]> {
  const rows = await col(db, "audit_logs")
    .find({}, { projection: { actorId: 1, action: 1, entity: 1, entityId: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .limit(10)
    .toArray();
  const actorIds = rows.map((r) => r.actorId).filter((v): v is ObjectId => v instanceof ObjectId);
  const users = actorIds.length
    ? await col(db, "users").find({ _id: { $in: actorIds } }, { projection: { name: 1 } }).toArray()
    : [];
  const names = new Map(users.map((u) => [u._id.toHexString(), u.name]));
  return rows.map((r) => ({
    id: r._id.toHexString(),
    actor:
      r.actorId instanceof ObjectId
        ? (names.get(r.actorId.toHexString()) ?? "Deleted account")
        : String(r.actorId).startsWith("system:")
          ? "Command line"
          : "System",
    action: r.action,
    entity: r.entity,
    entityId: r.entityId,
    createdAt: r.createdAt,
  }));
}

/** Figures for one viewer: sections they may not see are null and never queried. */
export async function loadDashboard(db: Db, role: Role, now = new Date()): Promise<DashboardData> {
  const [moderation, content, activity] = await Promise.all([
    loadModeration(db),
    can(role, "dashboard.view_content") ? loadContent(db, now) : Promise.resolve(null),
    can(role, "audit.view_all") ? loadActivity(db) : Promise.resolve(null),
  ]);
  return { generatedAt: now, moderation, content, activity };
}
