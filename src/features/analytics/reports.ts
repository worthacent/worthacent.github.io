import "server-only";
import type { Db, Filter, ObjectId } from "mongodb";
import type { CouponVerificationDoc } from "@/features/verification/model";
import { col } from "@/lib/db/collections";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import type { VerificationRules } from "@/features/verification/model";
import { isVerificationStale, successRate } from "@/features/verification/rules";
import { dayOf, dayStart, REPORT_TIME_ZONE, weekOf, addDays, daysBetween } from "./days";
import type { DailyMetric } from "./model";

/**
 * Administrative reports (Phase 9, D-082). Every figure is counted from the
 * database at request time, or read from `daily_statistics` rows that were
 * counted earlier. Nothing is estimated, sampled or filled in.
 *
 * Clicks are not purchases: no conversion, sale or revenue figure exists,
 * because no affiliate network data is connected (O-9). Community votes are
 * feedback and are reported apart from verification records.
 */

const DAY_MS = 86_400_000;
/** The aggregations stop instead of slowing the server (they are bounded by the retention period anyway). */
const MAX_TIME_MS = 15_000;
const TOP = 10;

export type Named = { id: string; name: string; href?: string; secondary?: string };
export type TopRow = Named & { clicks: number; affiliate: number };

export type ClickReport = {
  total: number;
  byType: { coupon_reveal: number; deal_out: number; store_visit: number };
  affiliate: number;
  direct: number;
  distinctDaily: number;
  withoutKey: number;
  daily: { day: string; coupon_reveal: number; deal_out: number; store_visit: number }[];
  topStores: TopRow[];
  topCoupons: TopRow[];
  topDeals: TopRow[];
  topAffiliateLinks: (TopRow & { network: string; active: boolean })[];
};

const dayExpr = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: REPORT_TIME_ZONE } };
const affExpr = { $cond: [{ $in: ["$destinationKind", ["offer_affiliate", "store_affiliate"]] }, 1, 0] };

export async function clickReport(db: Db, window: { since: Date; days: string[] }): Promise<ClickReport> {
  const match = { createdAt: { $gte: window.since } };
  const opts = { hint: "retention_ttl", maxTimeMS: MAX_TIME_MS };
  const clicks = col(db, "click_events");
  const top = (field: "storeId" | "couponId" | "dealId" | "affiliateLinkId") =>
    clicks
      .aggregate<{ _id: ObjectId; n: number; aff: number }>(
        [
          { $match: { ...match, [field]: { $type: "objectId" } } },
          { $group: { _id: `$${field}`, n: { $sum: 1 }, aff: { $sum: affExpr } } },
          { $sort: { n: -1, _id: 1 } },
          { $limit: TOP },
        ],
        opts,
      )
      .toArray();

  const [daily, kinds, distinct, stores, coupons, deals, links] = await Promise.all([
    clicks.aggregate<{ _id: { d: string; t: keyof ClickReport["byType"] }; n: number }>([{ $match: match }, { $group: { _id: { d: dayExpr, t: "$type" }, n: { $sum: 1 } } }], opts).toArray(),
    clicks
      .aggregate<{ _id: null; aff: number; noKey: number }>(
        [{ $match: match }, { $group: { _id: null, aff: { $sum: affExpr }, noKey: { $sum: { $cond: [{ $eq: [{ $type: "$dedupeKey" }, "string"] }, 0, 1] } } } }],
        opts,
      )
      .toArray(),
    clicks
      .aggregate<{ n: number }>(
        [{ $match: { ...match, dedupeKey: { $type: "string" } } }, { $group: { _id: { d: dayExpr, k: "$dedupeKey" } } }, { $count: "n" }],
        opts,
      )
      .toArray(),
    top("storeId"),
    top("couponId"),
    top("dealId"),
    top("affiliateLinkId"),
  ]);

  const byDay = new Map(window.days.map((d) => [d, { day: d, coupon_reveal: 0, deal_out: 0, store_visit: 0 }]));
  const byType = { coupon_reveal: 0, deal_out: 0, store_visit: 0 };
  for (const r of daily) {
    byType[r._id.t] += r.n;
    const row = byDay.get(r._id.d);
    if (row) row[r._id.t] += r.n;
  }
  const total = byType.coupon_reveal + byType.deal_out + byType.store_visit;
  const affiliate = kinds[0]?.aff ?? 0;

  const [storeNames, couponNames, dealNames, linkRows] = await Promise.all([
    col(db, "stores").find({ _id: { $in: stores.map((r) => r._id) } }, { projection: { name: 1, publicId: 1 } }).toArray(),
    col(db, "coupons").find({ _id: { $in: coupons.map((r) => r._id) } }, { projection: { title: 1, offerId: 1, storeId: 1 } }).toArray(),
    col(db, "deals").find({ _id: { $in: deals.map((r) => r._id) } }, { projection: { title: 1, publicId: 1, storeId: 1 } }).toArray(),
    col(db, "affiliate_links").find({ _id: { $in: links.map((r) => r._id) } }, { projection: { network: 1, active: 1, storeId: 1, url: 1 } }).toArray(),
  ]);
  const owners = await col(db, "stores")
    .find({ _id: { $in: [...couponNames, ...dealNames, ...linkRows].map((r) => r.storeId) } }, { projection: { name: 1 } })
    .toArray();
  const ownerName = new Map(owners.map((s) => [s._id.toHexString(), s.name]));
  const by = <T extends { _id: ObjectId }>(rows: T[]) => new Map(rows.map((r) => [r._id.toHexString(), r]));
  const sMap = by(storeNames);
  const cMap = by(couponNames);
  const dMap = by(dealNames);
  const lMap = by(linkRows);

  return {
    total,
    byType,
    affiliate,
    direct: total - affiliate,
    distinctDaily: distinct[0]?.n ?? 0,
    withoutKey: kinds[0]?.noKey ?? 0,
    daily: [...byDay.values()],
    topStores: stores.map((r) => {
      const s = sMap.get(r._id.toHexString());
      return { id: r._id.toHexString(), name: s?.name ?? "Deleted store", ...(s ? { href: `/admin/stores/${s.publicId}/` } : {}), clicks: r.n, affiliate: r.aff };
    }),
    topCoupons: coupons.map((r) => {
      const c = cMap.get(r._id.toHexString());
      return {
        id: r._id.toHexString(),
        name: c?.title ?? "Deleted coupon",
        ...(c ? { href: `/admin/coupons/${c.offerId}/`, secondary: ownerName.get(c.storeId.toHexString()) } : {}),
        clicks: r.n,
        affiliate: r.aff,
      };
    }),
    topDeals: deals.map((r) => {
      const d = dMap.get(r._id.toHexString());
      return {
        id: r._id.toHexString(),
        name: d?.title ?? "Deleted deal",
        ...(d ? { href: `/admin/deals/${d.publicId}/`, secondary: ownerName.get(d.storeId.toHexString()) } : {}),
        clicks: r.n,
        affiliate: r.aff,
      };
    }),
    topAffiliateLinks: links.map((r) => {
      const l = lMap.get(r._id.toHexString());
      return {
        id: r._id.toHexString(),
        name: l ? (ownerName.get(l.storeId.toHexString()) ?? "Deleted store") : "Deleted link",
        ...(l ? { href: `/admin/affiliate-links/${l._id.toHexString()}/`, secondary: l.network } : {}),
        network: l?.network ?? "",
        active: l?.active ?? false,
        clicks: r.n,
        affiliate: r.aff,
      };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Verification and feedback                                           */
/* ------------------------------------------------------------------ */

export type WeekRow = { week: string; success: number; failure: number; admin: number; merchant: number; community: number };

export type VerificationReport = {
  weeks: WeekRow[];
  totalRecords: number;
  live: { total: number; verified: number; stale: number; failed: number; unverified: number; withRate: number };
  feedback: { worked: number; failed: number; flagged: number; coupons: number };
};

const TRUSTED: Filter<CouponVerificationDoc> = { $or: [{ source: { $in: ["admin", "merchant"] } }, { source: "community_checkout", evidenceStatus: "accepted" }] };

/** Weekly trusted verification records for the last `weeks` weeks (Monday to Sunday), and the state of every live coupon. */
export async function verificationReport(db: Db, rules: VerificationRules, opts: { weeks: number; feedbackSince: Date; now: Date }): Promise<VerificationReport> {
  const { now } = opts;
  const thisWeek = weekOf(dayOf(now));
  const firstWeek = addDays(thisWeek, -7 * (opts.weeks - 1));
  const since = dayStart(firstWeek);
  const weekExpr = {
    $dateToString: { format: "%Y-%m-%d", date: { $dateTrunc: { date: "$verifiedAt", unit: "week", startOfWeek: "monday", timezone: REPORT_TIME_ZONE } }, timezone: REPORT_TIME_ZONE },
  };
  const [weekly, totalRecords, live, feedback] = await Promise.all([
    col(db, "coupon_verifications")
      .aggregate<{ _id: string; success: number; failure: number; admin: number; merchant: number; community: number }>(
        [
          { $match: { verifiedAt: { $gte: since, $lte: now }, ...TRUSTED } },
          {
            $group: {
              _id: weekExpr,
              success: { $sum: { $cond: [{ $eq: ["$result", "success"] }, 1, 0] } },
              failure: { $sum: { $cond: [{ $eq: ["$result", "failure"] }, 1, 0] } },
              admin: { $sum: { $cond: [{ $eq: ["$source", "admin"] }, 1, 0] } },
              merchant: { $sum: { $cond: [{ $eq: ["$source", "merchant"] }, 1, 0] } },
              community: { $sum: { $cond: [{ $eq: ["$source", "community_checkout"] }, 1, 0] } },
            },
          },
        ],
        { hint: "live_feed", maxTimeMS: MAX_TIME_MS },
      )
      .toArray(),
    col(db, "coupon_verifications").countDocuments(TRUSTED),
    col(db, "coupons")
      .find(activeCouponFilter(now), { projection: { verification: 1 } })
      .limit(50_000)
      .toArray(),
    col(db, "coupon_votes")
      .aggregate<{ _id: null; worked: number; failed: number; flagged: number; coupons: number }>(
        [
          { $match: { updatedAt: { $gte: opts.feedbackSince } } },
          {
            $group: {
              _id: null,
              worked: { $sum: { $cond: [{ $and: [{ $eq: ["$vote", "worked"] }, { $eq: ["$flagged", false] }] }, 1, 0] } },
              failed: { $sum: { $cond: [{ $and: [{ $eq: ["$vote", "failed"] }, { $eq: ["$flagged", false] }] }, 1, 0] } },
              flagged: { $sum: { $cond: ["$flagged", 1, 0] } },
              coupons: { $addToSet: "$couponId" },
            },
          },
          { $project: { worked: 1, failed: 1, flagged: 1, coupons: { $size: "$coupons" } } },
        ],
        { maxTimeMS: MAX_TIME_MS },
      )
      .toArray(),
  ]);

  const map = new Map(weekly.map((w) => [w._id, w]));
  const weeks: WeekRow[] = [];
  for (let w = firstWeek; w <= thisWeek; w = addDays(w, 7)) {
    const r = map.get(w);
    weeks.push({ week: w, success: r?.success ?? 0, failure: r?.failure ?? 0, admin: r?.admin ?? 0, merchant: r?.merchant ?? 0, community: r?.community ?? 0 });
  }

  const counts = { total: live.length, verified: 0, stale: 0, failed: 0, unverified: 0, withRate: 0 };
  for (const c of live) {
    const v = c.verification;
    if (v.status === "failed") counts.failed++;
    else if (v.status === "verified") {
      if (isVerificationStale(v.lastSuccessAt, now, rules)) counts.stale++;
      else counts.verified++;
    } else counts.unverified++;
    if (successRate(v.successCount, v.failureCount, rules)) counts.withRate++;
  }
  const f = feedback[0];
  return { weeks, totalRecords, live: counts, feedback: { worked: f?.worked ?? 0, failed: f?.failed ?? 0, flagged: f?.flagged ?? 0, coupons: f?.coupons ?? 0 } };
}

/* ------------------------------------------------------------------ */
/* Expiry and discounts                                                */
/* ------------------------------------------------------------------ */

export type ExpiryRow = { kind: "coupon" | "deal"; id: string; title: string; storeName: string; expiresAt: Date; href: string };

export type CatalogReport = {
  expiringSoon: ExpiryRow[];
  expiringSoonTotal: number;
  recentlyExpired: ExpiryRow[];
  recentlyExpiredTotal: number;
  liveDeals: number;
  discounts: {
    percentSample: number;
    averagePercent: number | null;
    medianPercent: number | null;
    bestPercent: number | null;
    amountSample: number;
    noDiscountValue: number;
  };
  monthly: { month: string; added: number; percentSample: number; averagePercent: number | null }[];
};

export const EXPIRY_WINDOW_DAYS = 30;
const LIST = 25;

/** Live offers ending in the next 30 days, offers that ended in the last 30, and observed discounts. */
export async function catalogReport(db: Db, now: Date): Promise<CatalogReport> {
  const soon = new Date(now.getTime() + EXPIRY_WINDOW_DAYS * DAY_MS);
  const ago = new Date(now.getTime() - EXPIRY_WINDOW_DAYS * DAY_MS);
  const coupons = col(db, "coupons");
  const deals = col(db, "deals");
  const soonC = { ...activeCouponFilter(now), expiresAt: { $gt: now, $lte: soon } };
  const soonD = { ...activeDealFilter(now), expiresAt: { $gt: now, $lte: soon } };
  const pastC = { status: "published" as const, expiresAt: { $gt: ago, $lte: now } };
  const pastD = { status: "published" as const, expiresAt: { $gt: ago, $lte: now } };
  const firstMonth = monthOf(addDays(dayOf(now), -330));

  const [cs, ds, csN, dsN, cp, dp, cpN, dpN, liveDeals, liveDiscounts, monthly] = await Promise.all([
    coupons.find(soonC, { projection: { title: 1, offerId: 1, storeId: 1, expiresAt: 1 }, sort: { expiresAt: 1 }, limit: LIST }).toArray(),
    deals.find(soonD, { projection: { title: 1, publicId: 1, storeId: 1, expiresAt: 1 }, sort: { expiresAt: 1 }, limit: LIST }).toArray(),
    coupons.countDocuments(soonC),
    deals.countDocuments(soonD),
    coupons.find(pastC, { projection: { title: 1, offerId: 1, storeId: 1, expiresAt: 1 }, sort: { expiresAt: -1 }, limit: LIST }).toArray(),
    deals.find(pastD, { projection: { title: 1, publicId: 1, storeId: 1, expiresAt: 1 }, sort: { expiresAt: -1 }, limit: LIST }).toArray(),
    coupons.countDocuments(pastC),
    deals.countDocuments(pastD),
    deals.countDocuments(activeDealFilter(now)),
    coupons.find(activeCouponFilter(now), { projection: { discount: 1 } }).limit(50_000).toArray(),
    coupons
      .aggregate<{ _id: string; added: number; pct: number[] }>(
        [
          { $match: { status: "published", createdAt: { $gte: dayStart(`${firstMonth}-01`) } } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: REPORT_TIME_ZONE } },
              added: { $sum: 1 },
              pct: { $push: { $cond: [{ $eq: ["$discount.unit", "percent"] }, "$discount.value", "$$REMOVE"] } },
            },
          },
        ],
        { maxTimeMS: MAX_TIME_MS },
      )
      .toArray(),
  ]);

  const storeIds = [...cs, ...ds, ...cp, ...dp].map((r) => r.storeId);
  const names = new Map((await col(db, "stores").find({ _id: { $in: storeIds } }, { projection: { name: 1 } }).toArray()).map((s) => [s._id.toHexString(), s.name]));
  const rowC = (c: (typeof cs)[number]): ExpiryRow => ({ kind: "coupon", id: c.offerId, title: c.title, storeName: names.get(c.storeId.toHexString()) ?? "Unknown store", expiresAt: c.expiresAt!, href: `/admin/coupons/${c.offerId}/` });
  const rowD = (d: (typeof ds)[number]): ExpiryRow => ({ kind: "deal", id: d.publicId, title: d.title, storeName: names.get(d.storeId.toHexString()) ?? "Unknown store", expiresAt: d.expiresAt!, href: `/admin/deals/${d.publicId}/` });

  const pct = liveDiscounts.flatMap((c) => (c.discount?.unit === "percent" ? [c.discount.value] : [])).sort((a, b) => a - b);
  const amounts = liveDiscounts.filter((c) => c.discount?.unit === "amount").length;
  const mm = new Map(monthly.map((m) => [m._id, m]));
  const months: CatalogReport["monthly"] = [];
  for (let m = firstMonth; m <= monthOf(dayOf(now)); m = nextMonth(m)) {
    const r = mm.get(m);
    months.push({ month: m, added: r?.added ?? 0, percentSample: r?.pct.length ?? 0, averagePercent: r?.pct.length ? round1(avg(r.pct)) : null });
  }

  return {
    expiringSoon: [...cs.map(rowC), ...ds.map(rowD)].sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime()).slice(0, LIST),
    expiringSoonTotal: csN + dsN,
    recentlyExpired: [...cp.map(rowC), ...dp.map(rowD)].sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime()).slice(0, LIST),
    recentlyExpiredTotal: cpN + dpN,
    liveDeals,
    discounts: {
      percentSample: pct.length,
      averagePercent: pct.length ? round1(avg(pct)) : null,
      medianPercent: pct.length ? median(pct) : null,
      bestPercent: pct.length ? pct.at(-1)! : null,
      amountSample: amounts,
      noDiscountValue: liveDiscounts.length - pct.length - amounts,
    },
    monthly: months,
  };
}

/* ------------------------------------------------------------------ */
/* Long-term history (daily_statistics)                                */
/* ------------------------------------------------------------------ */

export type HistoryReport = {
  available: boolean;
  months: { month: string; clicks: number; affiliate: number; countedDays: number; avgLiveCoupons: number | null; avgVerifiedCoupons: number | null; snapshotDays: number }[];
  firstDay: string | null;
  lastComputedAt: Date | null;
};

/** Monthly totals from the stored daily rows. Months with no stored row are left out, not shown as zero. */
export async function historyReport(db: Db, ready: boolean): Promise<HistoryReport> {
  if (!ready) return { available: false, months: [], firstDay: null, lastComputedAt: null };
  const metrics: DailyMetric[] = ["clicks.coupon_reveal", "clicks.deal_out", "clicks.store_visit", "clicks.affiliate", "coupons.live", "coupons.verified"];
  const rows = await col(db, "daily_statistics")
    .aggregate<{ _id: { m: string; metric: DailyMetric }; sum: number; days: number }>(
      [
        { $match: { metric: { $in: metrics }, storeId: { $exists: false } } },
        { $group: { _id: { m: { $substrBytes: ["$day", 0, 7] }, metric: "$metric" }, sum: { $sum: "$value" }, days: { $sum: 1 } } },
        { $sort: { "_id.m": 1 } },
      ],
      { maxTimeMS: MAX_TIME_MS },
    )
    .toArray();
  const [first, last] = await Promise.all([
    col(db, "daily_statistics").find({ storeId: { $exists: false } }, { projection: { day: 1 }, sort: { day: 1 }, limit: 1 }).toArray(),
    col(db, "daily_statistics").find({}, { projection: { computedAt: 1 }, sort: { computedAt: -1 }, limit: 1 }).toArray(),
  ]);
  const months = new Map<string, HistoryReport["months"][number]>();
  const get = (m: string) => {
    let e = months.get(m);
    if (!e) months.set(m, (e = { month: m, clicks: 0, affiliate: 0, countedDays: 0, avgLiveCoupons: null, avgVerifiedCoupons: null, snapshotDays: 0 }));
    return e;
  };
  for (const r of rows) {
    const e = get(r._id.m);
    if (r._id.metric === "clicks.affiliate") e.affiliate = r.sum;
    else if (r._id.metric === "coupons.live") {
      e.avgLiveCoupons = round1(r.sum / r.days);
      e.snapshotDays = r.days;
    } else if (r._id.metric === "coupons.verified") e.avgVerifiedCoupons = round1(r.sum / r.days);
    else {
      e.clicks += r.sum;
      if (r._id.metric === "clicks.coupon_reveal") e.countedDays = r.days;
    }
  }
  return { available: true, months: [...months.values()], firstDay: first[0]?.day ?? null, lastComputedAt: last[0]?.computedAt ?? null };
}

/* helpers */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}
export function nextMonth(m: string): string {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}
export const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const round1 = (n: number) => Math.round(n * 10) / 10;
export function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : round1((sorted[mid - 1]! + sorted[mid]!) / 2);
}
export { daysBetween };
