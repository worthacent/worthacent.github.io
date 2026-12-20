import "server-only";
import type { Db, Document, Filter, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDisplayableImageSrc } from "@/config/images";
import { listPublicArticles } from "@/features/content/public";
import { publishedBanner, withLibraryDealImages, withLibraryLogos } from "@/features/media/public";
import { activeCouponFilter } from "@/features/coupons/repository";
import type { CouponDoc } from "@/features/coupons/model";
import { activeDealFilter } from "@/features/deals/repository";
import type { DealDoc } from "@/features/deals/model";
import type { StoreDoc } from "@/features/stores/model";
import type { CouponVerificationDoc } from "@/features/verification/model";
import { displayVerificationState } from "@/features/verification/rules";
import type { VerificationRules } from "@/features/verification/model";
import { getVerificationRules } from "@/features/settings/repository";
import { getHomepageSettings, type HomepageSettings } from "./settings";
import { offerShortLabel, truncateAtWord } from "./labels";
import { rankOffers, type RankCandidate, type RankingConfig } from "./ranking";
import type {
  HomeBannerData,
  ActivityEvent,
  ActivityKind,
  CategoryTabData,
  CouponCardData,
  DealCardData,
  GuideCardData,
  HomeData,
  ReviewCardData,
  StatTile,
  StoreCardData,
  StoreSummary,
} from "./types";

/**
 * Homepage queries (Phase 3). Rules for every query:
 * - Published records only; stores must be published too.
 * - Hard limits on every read; indexed filters (see lib/db/indexes.ts).
 * - Coupon CODES are never read: `code` and `codeNormalized` are projected out
 *   and only a `hasCode` flag is derived inside the database.
 * - Nothing is estimated or padded. Empty results stay empty.
 * - Numbers shown are computed live from source records, because "active"
 *   and "verified" change with time even when nothing is written.
 */

const DAY_MS = 86_400_000;

export type HomeQueryContext = Ctx;
type Ctx = {
  db: Db;
  now: Date;
  settings: HomepageSettings;
  rules: VerificationRules;
  freshSince: Date;
  ranking: RankingConfig;
  /**
   * Per-render memos (one homepage render = one Ctx). Sections that run in
   * parallel ask for overlapping stores; each store is read once.
   */
  memo: { aggregates: Map<string, Promise<StoreAggregate | undefined>>; stores: Map<string, Promise<StoreRow | undefined>> };
};

/** Creates the query context for one render. */
export function createHomeContext(db: Db, now: Date, settings: HomepageSettings, rules: VerificationRules): Ctx {
  return {
    db,
    now,
    settings,
    rules,
    freshSince: new Date(now.getTime() - rules.staleAfterDays * DAY_MS),
    ranking: { groupOrder: settings.ranking.groupOrder, weights: settings.ranking.weights, staleAfterDays: rules.staleAfterDays },
    memo: { aggregates: new Map(), stores: new Map() },
  };
}

/**
 * Memoized batch loader: ids not requested yet in this render are fetched in
 * ONE query; ids already requested (even by a parallel section) reuse it.
 */
async function memoBatch<T>(memo: Map<string, Promise<T | undefined>>, ids: ObjectId[], fetch: (ids: ObjectId[]) => Promise<Map<string, T>>): Promise<Map<string, T>> {
  const missing = [...new Map(ids.map((id) => [id.toHexString(), id])).entries()].filter(([k]) => !memo.has(k));
  if (missing.length) {
    const batch = fetch(missing.map(([, id]) => id));
    for (const [k] of missing) memo.set(k, batch.then((m) => m.get(k)));
  }
  const out = new Map<string, T>();
  await Promise.all(
    ids.map(async (id) => {
      const v = await memo.get(id.toHexString());
      if (v !== undefined) out.set(id.toHexString(), v);
    }),
  );
  return out;
}

/** Coupon fields used on the homepage. Never includes the code. */
type CouponRow = Pick<
  CouponDoc,
  | "_id"
  | "offerId"
  | "storeId"
  | "offerType"
  | "title"
  | "discount"
  | "minSpend"
  | "eligibility"
  | "appliesTo"
  | "expiresAt"
  | "verification"
  | "featured"
  | "staffPick"
  | "source"
  | "createdAt"
> & { hasCode: boolean };

const COUPON_ROW_STAGES: Document[] = [
  { $addFields: { hasCode: { $eq: [{ $type: "$codeNormalized" }, "string"] } } },
  {
    $project: {
      offerId: 1,
      storeId: 1,
      offerType: 1,
      title: 1,
      discount: 1,
      minSpend: 1,
      eligibility: 1,
      appliesTo: 1,
      expiresAt: 1,
      verification: 1,
      featured: 1,
      staffPick: 1,
      source: 1,
      createdAt: 1,
      hasCode: 1,
    },
  },
];

async function couponRows(db: Db, match: Filter<CouponDoc>, sort: Document | null, limit: number, hint?: string): Promise<CouponRow[]> {
  const pipeline: Document[] = [{ $match: match }, ...(sort ? [{ $sort: sort }] : []), { $limit: limit }, ...COUPON_ROW_STAGES];
  return col(db, "coupons").aggregate<CouponRow>(pipeline, hint ? { hint } : {}).toArray();
}

const STORE_SUMMARY_PROJECTION = { name: 1, slug: 1, domain: 1, logoUrl: 1, logoMediaId: 1, featuredOnHome: 1, featuredOrder: 1 } as const;
type StoreRow = Pick<StoreDoc, "_id" | "name" | "slug" | "domain" | "logoUrl" | "logoMediaId" | "featuredOnHome" | "featuredOrder">;

function toSummary(s: StoreRow): StoreSummary {
  return {
    id: s._id.toHexString(),
    name: s.name,
    slug: s.slug,
    ...(s.domain ? { domain: s.domain } : {}),
    ...(isDisplayableImageSrc(s.logoUrl) ? { logoUrl: s.logoUrl } : {}),
  };
}

/** Published stores by id (memoized per render). Unpublished or missing stores are simply absent. */
async function publishedStores(ctx: Ctx, ids: ObjectId[]): Promise<Map<string, StoreRow>> {
  if (!ids.length) return new Map();
  return memoBatch(ctx.memo.stores, ids, async (unique) => {
    const rows = await withLibraryLogos(
      ctx.db,
      await col(ctx.db, "stores")
        .find<StoreRow>({ _id: { $in: unique }, status: "published" }, { projection: STORE_SUMMARY_PROJECTION })
        .limit(unique.length)
        .toArray(),
    );
    return new Map(rows.map((r) => [r._id.toHexString(), r]));
  });
}

function toRankCandidate(c: CouponRow): RankCandidate {
  return {
    key: c.offerId,
    storeKey: c.storeId.toHexString(),
    offerType: c.offerType,
    ...(c.discount ? { discount: c.discount } : {}),
    hasMinSpend: Boolean(c.minSpend && c.minSpend.amountMinor > 0),
    appliesTo: c.appliesTo,
    hasEligibility: Boolean(c.eligibility),
    ...(c.verification.lastSuccessAt ? { lastSuccessAt: c.verification.lastSuccessAt.getTime() } : {}),
    featured: c.featured,
  };
}

function isFreshVerified(c: CouponRow, ctx: Ctx): boolean {
  return displayVerificationState(c.verification, c.expiresAt, ctx.now, ctx.rules) === "verified";
}

type StoreAggregate = { active: number; verified: number; lastVerifiedAt?: Date; bestOfferLabel?: string };

/** Most recent currently verified coupons per store considered for its "best offer" label. */
const BEST_OFFER_CANDIDATES_PER_STORE = 25;

/**
 * Live counts and best verified offer for a set of stores, from their ACTIVE
 * coupons (D-052, owner review §9). One aggregation per render for all stores:
 * - counts are computed INSIDE the database ($group), so the result is one
 *   small document per store however many coupons it has;
 * - the `store_active` index is hinted, because the planner otherwise picks an
 *   OR plan over the start/expiry conditions (measured: 16,744 documents
 *   examined for 835 returned);
 * - only the most recent verified coupons of each store are returned for
 *   ranking ($topN), never every coupon.
 * "Verified" here is the same rule as displayVerificationState(): stored status
 * "verified" and last success within the staleness window (expired coupons are
 * excluded by the active filter).
 */
async function liveStoreAggregates(ctx: Ctx, storeIds: ObjectId[]): Promise<Map<string, StoreAggregate>> {
  if (!storeIds.length) return new Map();
  return memoBatch(ctx.memo.aggregates, storeIds, async (ids) => {
    const fresh = { $and: [{ $eq: ["$verification.status", "verified"] }, { $gte: ["$verification.lastSuccessAt", ctx.freshSince] }] };
    const rows = await col(ctx.db, "coupons")
      .aggregate<{ _id: ObjectId; active: number; verified: number; lastVerifiedAt: Date | null; top: (CouponRow & { fresh: boolean })[] }>(
        [
          { $match: { storeId: { $in: ids }, ...activeCouponFilter(ctx.now) } },
          { $addFields: { fresh, hasCode: { $eq: [{ $type: "$codeNormalized" }, "string"] } } },
          {
            $group: {
              _id: "$storeId",
              active: { $sum: 1 },
              verified: { $sum: { $cond: ["$fresh", 1, 0] } },
              lastVerifiedAt: { $max: "$verification.lastSuccessAt" },
              top: {
                $topN: {
                  n: BEST_OFFER_CANDIDATES_PER_STORE,
                  sortBy: { fresh: -1, "verification.lastSuccessAt": -1, _id: 1 },
                  output: {
                    _id: "$_id",
                    offerId: "$offerId",
                    storeId: "$storeId",
                    offerType: "$offerType",
                    title: "$title",
                    discount: "$discount",
                    minSpend: "$minSpend",
                    eligibility: "$eligibility",
                    appliesTo: "$appliesTo",
                    expiresAt: "$expiresAt",
                    verification: "$verification",
                    featured: "$featured",
                    staffPick: "$staffPick",
                    source: "$source",
                    createdAt: "$createdAt",
                    hasCode: "$hasCode",
                    fresh: "$fresh",
                  },
                },
              },
            },
          },
        ],
        { hint: "store_active" },
      )
      .toArray();
    const out = new Map<string, StoreAggregate>();
    for (const r of rows) {
      const verified = r.top.filter((c) => c.fresh && isFreshVerified(c, ctx));
      const [best] = rankOffers(verified.map(toRankCandidate), [], ctx.ranking, { limit: 1, now: ctx.now.getTime(), onePerStore: true });
      const bestRow = best ? verified.find((c) => c.offerId === best.key) : undefined;
      out.set(r._id.toHexString(), {
        active: r.active,
        verified: r.verified,
        ...(r.lastVerifiedAt ? { lastVerifiedAt: r.lastVerifiedAt } : {}),
        ...(bestRow ? { bestOfferLabel: offerShortLabel(bestRow.offerType, bestRow.discount) } : {}),
      });
    }
    return out;
  });
}

function toStoreCard(s: StoreRow, agg: StoreAggregate): StoreCardData {
  return {
    ...toSummary(s),
    activeCoupons: agg.active,
    verifiedCoupons: agg.verified,
    ...(agg.bestOfferLabel ? { bestOfferLabel: agg.bestOfferLabel } : {}),
    ...(agg.lastVerifiedAt ? { lastVerifiedAt: agg.lastVerifiedAt.toISOString() } : {}),
    featured: s.featuredOnHome,
  };
}

/* ------------------------------------------------------------------ */
/* Section 2: hero chips, Section 4: popular stores, feed sidebar      */
/* ------------------------------------------------------------------ */

export async function loadStoreSections(ctx: Ctx): Promise<{ chips: StoreSummary[]; popularStores: StoreCardData[]; featuredMerchants: StoreCardData[] }> {
  const stores = col(ctx.db, "stores");
  const [featured, top] = await Promise.all([
    stores
      .find<StoreRow>({ status: "published", featuredOnHome: true }, { projection: STORE_SUMMARY_PROJECTION })
      .sort({ featuredOrder: 1, name: 1 })
      .limit(30)
      .toArray(),
    stores
      .find<StoreRow>({ status: "published" }, { projection: STORE_SUMMARY_PROJECTION })
      .sort({ "stats.verifiedCoupons": -1, "stats.lastVerifiedAt": -1 })
      .limit(60)
      .toArray(),
  ]);
  const candidates = await withLibraryLogos(ctx.db, [...new Map([...featured, ...top].map((s) => [s._id.toHexString(), s])).values()]);
  const aggs = await liveStoreAggregates(ctx, candidates.map((s) => s._id));
  const cards = candidates
    .map((s) => ({ s, agg: aggs.get(s._id.toHexString()) }))
    .filter((x): x is { s: StoreRow; agg: StoreAggregate } => !!x.agg && x.agg.active > 0);

  const order = (a: (typeof cards)[number], b: (typeof cards)[number]) =>
    Number(b.s.featuredOnHome) - Number(a.s.featuredOnHome) ||
    (a.s.featuredOnHome ? (a.s.featuredOrder ?? 10_000) - (b.s.featuredOrder ?? 10_000) : 0) ||
    b.agg.verified - a.agg.verified ||
    (b.agg.lastVerifiedAt?.getTime() ?? 0) - (a.agg.lastVerifiedAt?.getTime() ?? 0) ||
    b.agg.active - a.agg.active ||
    a.s.name.localeCompare(b.s.name);
  cards.sort(order);

  const { limits } = ctx.settings;
  return {
    chips: cards.slice(0, limits.heroChips).map((c) => toSummary(c.s)),
    // "Popular VERIFIED stores": at least one currently verified coupon.
    popularStores: cards.filter((c) => c.agg.verified > 0).slice(0, limits.popularStores).map((c) => toStoreCard(c.s, c.agg)),
    featuredMerchants: cards.filter((c) => c.s.featuredOnHome).slice(0, limits.featuredMerchants).map((c) => toStoreCard(c.s, c.agg)),
  };
}

/* ------------------------------------------------------------------ */
/* Section 2: recent activity (P3-4)                                    */
/* ------------------------------------------------------------------ */

const TRUSTED_VERIFICATION: Filter<CouponVerificationDoc> = {
  $or: [{ source: { $in: ["admin", "merchant"] } }, { source: "community_checkout", evidenceStatus: "accepted" }],
};

function verificationKind(v: Pick<CouponVerificationDoc, "source" | "result">): ActivityKind {
  const ok = v.result === "success";
  if (v.source === "admin") return ok ? "team_check_worked" : "team_check_failed";
  if (v.source === "merchant") return ok ? "merchant_confirmed" : "merchant_reported_failed";
  return ok ? "shopper_report_worked" : "shopper_report_failed";
}

export async function loadActivity(ctx: Ctx): Promise<ActivityEvent[]> {
  const { db, now } = ctx;
  const since = new Date(now.getTime() - ctx.settings.activityWindowDays * DAY_MS);
  const [verifications, newCoupons, votes] = await Promise.all([
    col(db, "coupon_verifications")
      .find({ verifiedAt: { $gte: since, $lte: now }, ...TRUSTED_VERIFICATION }, { projection: { couponId: 1, source: 1, result: 1, verifiedAt: 1 } })
      .sort({ verifiedAt: -1 })
      .limit(40)
      .toArray(),
    couponRows(db, { ...activeCouponFilter(now), createdAt: { $gte: since, $lte: now } }, { status: 1, createdAt: -1 }, 40),
    col(db, "coupon_votes")
      .find({ flagged: false, updatedAt: { $gte: since, $lte: now } }, { projection: { couponId: 1, vote: 1, updatedAt: 1 } })
      .sort({ flagged: 1, updatedAt: -1 })
      .limit(40)
      .toArray(),
  ]);

  const couponIds = [...verifications.map((v) => v.couponId), ...votes.map((v) => v.couponId)];
  const referenced = couponIds.length ? await couponRows(db, { _id: { $in: couponIds }, status: "published" }, null, couponIds.length) : [];
  const coupons = new Map([...referenced, ...newCoupons].map((c) => [c._id.toHexString(), c]));
  const stores = await publishedStores(ctx, [...coupons.values()].map((c) => c.storeId));

  const events: ActivityEvent[] = [];
  const push = (id: string, kind: ActivityKind, at: Date, couponId: ObjectId) => {
    const c = coupons.get(couponId.toHexString());
    const s = c ? stores.get(c.storeId.toHexString()) : undefined;
    if (!c || !s) return; // Unpublished coupon or store: not shown.
    events.push({ id, kind, at: at.toISOString(), store: toSummary(s), offerTitle: c.title, hasCode: c.hasCode });
  };
  for (const v of verifications) push(`v-${v._id.toHexString()}`, verificationKind(v), v.verifiedAt, v.couponId);
  for (const c of newCoupons) push(`c-${c._id.toHexString()}`, c.source === "submission" ? "submission_approved" : "offer_added", c.createdAt, c._id);
  for (const v of votes) push(`f-${v._id.toHexString()}`, v.vote === "worked" ? "feedback_worked" : "feedback_failed", v.updatedAt, v.couponId);

  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id)).slice(0, ctx.settings.limits.activity);
}

/* ------------------------------------------------------------------ */
/* Section 3: statistics (exact counts only)                            */
/* ------------------------------------------------------------------ */

export async function loadStats(ctx: Ctx): Promise<StatTile[]> {
  const { db, now } = ctx;
  // Group by store FIRST, then check each store's status once ($lookup per store,
  // not per coupon: measured 15,529 lookups before, one per store with coupons now).
  const [coupons] = await col(db, "coupons")
    .aggregate<{ active: number; verified: number; stores: number }>([
      { $match: activeCouponFilter(now) },
      {
        $group: {
          _id: "$storeId",
          active: { $sum: 1 },
          verified: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$verification.status", "verified"] }, { $gte: ["$verification.lastSuccessAt", ctx.freshSince] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: "stores",
          localField: "_id",
          foreignField: "_id",
          as: "store",
          pipeline: [{ $match: { status: "published" } }, { $project: { _id: 1 } }],
        },
      },
      { $match: { "store.0": { $exists: true } } },
      { $group: { _id: null, active: { $sum: "$active" }, verified: { $sum: "$verified" }, stores: { $sum: 1 } } },
    ])
    .toArray();
  const checksSince = new Date(now.getTime() - 30 * DAY_MS);
  const [checks, contributions] = await Promise.all([
    col(db, "coupon_verifications").countDocuments({ verifiedAt: { $gte: checksSince, $lte: now }, ...TRUSTED_VERIFICATION }),
    col(db, "submissions").countDocuments({ status: "approved" }),
  ]);
  const days = ctx.rules.staleAfterDays;
  return [
    { key: "storesWithCodes", label: "Stores with active coupons", value: coupons?.stores ?? 0 },
    { key: "activeCoupons", label: "Active coupons", value: coupons?.active ?? 0 },
    { key: "verifiedCoupons", label: `Coupons verified (last ${days} days)`, value: coupons?.verified ?? 0 },
    { key: "checks30d", label: "Verification checks (last 30 days)", value: checks },
    { key: "contributions", label: "Approved shopper submissions", value: contributions },
  ];
}

/* ------------------------------------------------------------------ */
/* Section 5: today's best coupons                                      */
/* ------------------------------------------------------------------ */

export async function loadBestCoupons(ctx: Ctx): Promise<CouponCardData[]> {
  const { db, now, settings } = ctx;
  const pinnedIds = settings.ranking.pinnedOfferIds;
  const [candidates, pinnedRows] = await Promise.all([
    couponRows(
      db,
      { ...activeCouponFilter(now), "verification.status": "verified", "verification.lastSuccessAt": { $gte: ctx.freshSince } },
      { featured: -1, "verification.lastSuccessAt": -1 },
      60,
      "best_candidates",
    ),
    pinnedIds.length ? couponRows(db, { offerId: { $in: pinnedIds }, ...activeCouponFilter(now) }, null, pinnedIds.length) : Promise.resolve([]),
  ]);
  const stores = await publishedStores(ctx, [...candidates, ...pinnedRows].map((c) => c.storeId));
  const onPublished = (c: CouponRow) => stores.has(c.storeId.toHexString());
  const verified = candidates.filter(onPublished).filter((c) => isFreshVerified(c, ctx));
  const pinned = pinnedIds
    .map((id) => pinnedRows.find((c) => c.offerId === id))
    .filter((c): c is CouponRow => !!c && onPublished(c));
  const ranked = rankOffers(verified.map(toRankCandidate), pinned.map(toRankCandidate), ctx.ranking, {
    limit: settings.limits.bestCoupons,
    now: now.getTime(),
  });
  const byOffer = new Map([...verified, ...pinned].map((c) => [c.offerId, c]));
  const pinnedSet = new Set(pinned.map((p) => p.offerId));
  return ranked.map((r) => {
    const c = byOffer.get(r.key)!;
    return toCouponCard(c, stores.get(c.storeId.toHexString())!, ctx, pinnedSet.has(c.offerId));
  });
}

function toCouponCard(c: CouponRow, store: StoreRow, ctx: Ctx, pinned: boolean): CouponCardData {
  return {
    offerId: c.offerId,
    store: toSummary(store),
    offerType: c.offerType,
    ...(c.discount ? { discount: c.discount } : {}),
    title: c.title,
    hasCode: c.hasCode,
    verification: displayVerificationState(c.verification, c.expiresAt, ctx.now, ctx.rules),
    ...(c.verification.lastSuccessAt ? { lastSuccessAt: c.verification.lastSuccessAt.toISOString() } : {}),
    ...(c.minSpend ? { minSpend: c.minSpend } : {}),
    appliesTo: c.appliesTo,
    ...(c.eligibility ? { eligibility: c.eligibility } : {}),
    ...(c.expiresAt ? { expiresAt: c.expiresAt.toISOString() } : {}),
    pinned,
    staffPick: c.staffPick,
  };
}

/* ------------------------------------------------------------------ */
/* Shared with the directories and search (Phase 5)                     */
/* ------------------------------------------------------------------ */

/** Store fields a store card needs (no counters: those are computed live). */
export const STORE_CARD_PROJECTION = STORE_SUMMARY_PROJECTION;
export type StoreCardRow = StoreRow;

/** Store cards with LIVE counts and best verified offer, in the order given. A store without active coupons shows zeros. */
export async function loadStoreCards(ctx: Ctx, raw: StoreCardRow[]): Promise<StoreCardData[]> {
  const [rows, aggs] = await Promise.all([withLibraryLogos(ctx.db, raw), liveStoreAggregates(ctx, raw.map((r) => r._id))]);
  return rows.map((r) => toStoreCard(r, aggs.get(r._id.toHexString()) ?? { active: 0, verified: 0 }));
}

/**
 * Currently verified coupons (fresh success within the staleness window) of the
 * given stores, ranked with the homepage rules, at most one per store first.
 * Codes are never read. Used by category pages and search results.
 */
export async function loadVerifiedCouponsForStores(ctx: Ctx, storeIds: ObjectId[], limit: number): Promise<CouponCardData[]> {
  if (!storeIds.length || limit <= 0) return [];
  const rows = await couponRows(
    ctx.db,
    {
      storeId: { $in: storeIds.slice(0, 200) },
      ...activeCouponFilter(ctx.now),
      "verification.status": "verified",
      "verification.lastSuccessAt": { $gte: ctx.freshSince },
    },
    { "verification.lastSuccessAt": -1, _id: 1 },
    100,
    "store_active",
  );
  const stores = await publishedStores(ctx, rows.map((c) => c.storeId));
  const verified = rows.filter((c) => stores.has(c.storeId.toHexString()) && isFreshVerified(c, ctx));
  const ranked = rankOffers(verified.map(toRankCandidate), [], ctx.ranking, { limit: Math.min(limit, 24), now: ctx.now.getTime() });
  const byOffer = new Map(verified.map((c) => [c.offerId, c]));
  return ranked.map((r) => {
    const c = byOffer.get(r.key)!;
    return toCouponCard(c, stores.get(c.storeId.toHexString())!, ctx, false);
  });
}

/* ------------------------------------------------------------------ */
/* Section 6: stores by category                                        */
/* ------------------------------------------------------------------ */

const CATEGORY_STORE_PROJECTION = { ...STORE_SUMMARY_PROJECTION, description: 1 } as const;
type CategoryStoreRow = StoreRow & Pick<StoreDoc, "description">;

/** A published store with no live offer: what it is, not how it performs (D-058). */
function toProfileCard(s: CategoryStoreRow): StoreCardData {
  return { ...toSummary(s), activeCoupons: 0, verifiedCoupons: 0, featured: s.featuredOnHome, profile: { description: s.description!.trim() } };
}

export async function loadCategories(ctx: Ctx): Promise<CategoryTabData[]> {
  const { db, settings } = ctx;
  const tops = await col(db, "categories")
    .find({ status: "published", parentId: { $exists: false } }, { projection: { name: 1, slug: 1, icon: 1, order: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(settings.limits.categoryTabs * 2)
    .toArray();
  if (!tops.length) return [];
  const children = await col(db, "categories")
    .find({ status: "published", parentId: { $in: tops.map((t) => t._id) } }, { projection: { parentId: 1 } })
    .limit(1_000)
    .toArray();
  const perCategory = await Promise.all(
    tops.map((t) => {
      const ids = [t._id, ...children.filter((c) => c.parentId?.equals(t._id)).map((c) => c._id)];
      return col(db, "stores")
        // Every published store in the category (D-058): stores with offers first, then the rest by name.
        .find<CategoryStoreRow>({ status: "published", categoryIds: { $in: ids } }, { projection: CATEGORY_STORE_PROJECTION, hint: "category_listing" })
        .sort({ "stats.activeCoupons": -1, name: 1 })
        .limit(settings.limits.categoryStores * 2)
        .toArray()
        .then((rows) => withLibraryLogos(db, rows));
    }),
  );
  const aggs = await liveStoreAggregates(ctx, perCategory.flat().map((s) => s._id));
  const tabs: CategoryTabData[] = [];
  tops.forEach((t, i) => {
    const rows = perCategory[i].map((s) => ({ s, agg: aggs.get(s._id.toHexString()) }));
    // Stores with live offers: offer figures, as before.
    const withOffers = rows
      .filter((x): x is { s: CategoryStoreRow; agg: StoreAggregate } => !!x.agg && x.agg.active > 0)
      .sort((a, b) => b.agg.active - a.agg.active || b.agg.verified - a.agg.verified || a.s.name.localeCompare(b.s.name))
      .map((x) => toStoreCard(x.s, x.agg));
    // Published stores without a live offer: their factual profile (website and
    // description), never counts or verification. A store with neither is left out.
    const profiles = rows
      .filter((x) => !(x.agg && x.agg.active > 0) && x.s.description?.trim())
      .sort((a, b) => a.s.name.localeCompare(b.s.name, "en", { sensitivity: "base" }))
      .map((x) => toProfileCard(x.s));
    const stores = [...withOffers, ...profiles].slice(0, settings.limits.categoryStores);
    if (stores.length >= settings.thresholds.categoryStores) {
      tabs.push({ id: t._id.toHexString(), name: t.name, slug: t.slug, ...(t.icon ? { icon: t.icon } : {}), stores });
    }
  });
  return tabs.slice(0, settings.limits.categoryTabs);
}

/* ------------------------------------------------------------------ */
/* Sections 7 and 8: deals                                              */
/* ------------------------------------------------------------------ */

type DealRow = Pick<DealDoc, "_id" | "publicId" | "slug" | "storeId" | "title" | "productName" | "images" | "price" | "discountPercent" | "labels" | "createdAt" | "expiresAt">;
const DEAL_PROJECTION = { publicId: 1, slug: 1, storeId: 1, title: 1, productName: 1, images: 1, price: 1, discountPercent: 1, labels: 1, createdAt: 1, expiresAt: 1 } as const;

/** A stable small number from an id, for the original placeholder visual. */
function seedFrom(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function approvedImage(d: DealRow): { src: string; alt: string } | undefined {
  const img = d.images.find((i) => isDisplayableImageSrc(i.url));
  return img?.url ? { src: img.url, alt: img.alt } : undefined;
}

function toDealCard(d: DealRow, store: StoreRow): DealCardData {
  const img = approvedImage(d);
  return {
    id: d.publicId,
    slug: d.slug,
    title: d.title,
    productName: d.productName,
    store: toSummary(store),
    image: img ? { kind: "url", ...img } : { kind: "placeholder", seed: seedFrom(d.publicId) },
    currency: d.price?.currency ?? "USD",
    ...(d.price?.saleMinor !== undefined ? { saleMinor: d.price.saleMinor } : {}),
    ...(d.price?.originalMinor !== undefined ? { originalMinor: d.price.originalMinor } : {}),
    ...(d.discountPercent !== undefined ? { discountPercent: d.discountPercent } : {}),
    labels: d.labels,
    publishedAt: d.createdAt.toISOString(),
    ...(d.expiresAt ? { expiresAt: d.expiresAt.toISOString() } : {}),
  };
}

export async function loadDeals(ctx: Ctx): Promise<{ hottestPicks: DealCardData[]; latestDeals: DealCardData[]; trendingDeals: DealCardData[] }> {
  const { db, now, settings } = ctx;
  const deals = col(db, "deals");
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const [featured, latest, clicks] = await Promise.all([
    deals.find<DealRow>({ ...activeDealFilter(now), featured: true }, { projection: DEAL_PROJECTION }).sort({ createdAt: -1 }).limit(40).toArray().then((r) => withLibraryDealImages(db, r)),
    deals.find<DealRow>(activeDealFilter(now), { projection: DEAL_PROJECTION }).sort({ createdAt: -1 }).limit(settings.limits.latestDeals).toArray().then((r) => withLibraryDealImages(db, r)),
    // Trending = most deal-out CLICKS in 7 days (clicks, not uses). Click-out ships in Phase 4/6.
    col(db, "click_events")
      .aggregate<{ _id: ObjectId; clicks: number }>([
        { $match: { type: "deal_out", dealId: { $type: "objectId" }, createdAt: { $gte: weekAgo, $lte: now } } },
        { $group: { _id: "$dealId", clicks: { $sum: 1 } } },
        { $sort: { clicks: -1, _id: 1 } },
        { $limit: 20 },
      ])
      .toArray(),
  ]);
  const trendingRows = clicks.length
    ? await withLibraryDealImages(db, await deals.find<DealRow>({ _id: { $in: clicks.map((c) => c._id) }, ...activeDealFilter(now) }, { projection: DEAL_PROJECTION }).limit(20).toArray())
    : [];
  const stores = await publishedStores(ctx, [...featured, ...latest, ...trendingRows].map((d) => d.storeId));
  const withStore = (d: DealRow) => stores.get(d.storeId.toHexString());

  // Hottest picks REQUIRE an image on an approved host (P3-6).
  const hottestPicks = featured
    .filter((d) => withStore(d) && approvedImage(d))
    .slice(0, settings.limits.hottestPicks)
    .map((d) => toDealCard(d, withStore(d)!));
  const latestDeals = latest.filter(withStore).map((d) => toDealCard(d, withStore(d)!));
  // Shown only when at least 5 deals have clicks, so one click cannot make a "trend".
  const trendingDeals =
    clicks.length >= 5
      ? clicks
          .map((c) => ({ c, d: trendingRows.find((r) => r._id.equals(c._id)) }))
          .filter((x): x is { c: (typeof clicks)[number]; d: DealRow } => !!x.d && !!withStore(x.d))
          .slice(0, 5)
          .map((x) => ({ ...toDealCard(x.d, withStore(x.d)!), clicks7d: x.c.clicks }))
      : [];
  return { hottestPicks, latestDeals, trendingDeals };
}

/** Deal fields a deal card needs (shared with the deal pages, Phase 6). */
export const DEAL_CARD_PROJECTION = DEAL_PROJECTION;
export type DealCardRow = DealRow;

/** Deal cards for rows whose store is published, in the order given (rows of unpublished stores are dropped). */
export async function loadDealCards(ctx: Ctx, raw: DealCardRow[]): Promise<DealCardData[]> {
  const [rows, stores] = await Promise.all([withLibraryDealImages(ctx.db, raw), publishedStores(ctx, raw.map((d) => d.storeId))]);
  return rows.flatMap((d) => {
    const store = stores.get(d.storeId.toHexString());
    return store ? [toDealCard(d, store)] : [];
  });
}

/**
 * Live coupons matching `match` (combined with the active filter) of published
 * stores: featured first, then most recently verified, then newest. Codes are
 * never read; each card shows its own verification state (Phase 6 holiday and
 * special discount pages).
 */
export async function loadCouponCards(ctx: Ctx, match: Filter<CouponDoc>, limit: number, hint?: string): Promise<CouponCardData[]> {
  const rows = await couponRows(
    ctx.db,
    { ...activeCouponFilter(ctx.now), ...match },
    { featured: -1, "verification.lastSuccessAt": -1, createdAt: -1, _id: 1 },
    Math.min(Math.max(limit, 1), 100),
    hint,
  );
  const stores = await publishedStores(ctx, rows.map((c) => c.storeId));
  return rows.flatMap((c) => {
    const store = stores.get(c.storeId.toHexString());
    return store ? [toCouponCard(c, store, ctx, false)] : [];
  });
}

/** Latest active deals in any of the given categories, from published stores (category pages, Phase 5). */
export async function loadDealsForCategories(ctx: Ctx, categoryIds: ObjectId[], limit: number): Promise<DealCardData[]> {
  if (!categoryIds.length || limit <= 0) return [];
  const rows = await col(ctx.db, "deals")
    .find<DealRow>({ ...activeDealFilter(ctx.now), categoryIds: { $in: categoryIds.slice(0, 200) } }, { projection: DEAL_PROJECTION })
    .sort({ createdAt: -1 })
    .limit(Math.min(limit * 2, 48))
    .toArray()
    .then((r) => withLibraryDealImages(ctx.db, r));
  const stores = await publishedStores(ctx, rows.map((d) => d.storeId));
  return rows
    .filter((d) => stores.has(d.storeId.toHexString()))
    .slice(0, limit)
    .map((d) => toDealCard(d, stores.get(d.storeId.toHexString())!));
}

/* ------------------------------------------------------------------ */
/* Section 9: community reviews                                         */
/* ------------------------------------------------------------------ */

/**
 * Reviewer display names: the member's display name, stored on the review as
 * authorName and kept in step when they rename (Phase 7, D-071). A review
 * without a name is never shown (no invented or missing reviewer).
 */

export async function loadReviews(ctx: Ctx): Promise<ReviewCardData[]> {
  const { db, settings } = ctx;
  const rows = await col(db, "reviews")
    .find({ status: "approved" }, { projection: { storeId: 1, authorName: 1, rating: 1, title: 1, body: 1, createdAt: 1 } })
    .sort({ status: 1, createdAt: -1 })
    .limit(settings.limits.reviews * 3)
    .toArray();
  if (!rows.length) return [];
  const stores = await publishedStores(ctx, rows.map((r) => r.storeId));
  return rows
    .map((r) => {
      const s = stores.get(r.storeId.toHexString());
      const name = r.authorName;
      if (!s || !name) return null;
      return {
        id: r._id.toHexString(),
        store: toSummary(s),
        reviewerName: name,
        rating: r.rating as ReviewCardData["rating"],
        title: r.title,
        excerpt: truncateAtWord(r.body, 180),
        publishedAt: r.createdAt.toISOString(),
      };
    })
    .filter((r): r is ReviewCardData => r !== null)
    .slice(0, settings.limits.reviews);
}

/* ------------------------------------------------------------------ */

/** The configured banner, if it is switched on, not over, and its image is a published banner. */
async function loadBanner(db: Db, settings: HomepageSettings, now: Date): Promise<HomeBannerData | null> {
  const b = settings.banner;
  if (!b?.active || (b.endsAt && b.endsAt <= now)) return null;
  const image = await publishedBanner(db, b.mediaId);
  if (!image) return null;
  return {
    ...image,
    alt: b.alt,
    ...(b.href ? { href: b.href } : {}),
    ...(b.startsAt ? { startsAt: b.startsAt.toISOString() } : {}),
    ...(b.endsAt ? { endsAt: b.endsAt.toISOString() } : {}),
  };
}

/** Published articles by published authors, featured first (Phase 8E, D-047). */
async function loadGuides(db: Db, limit: number): Promise<GuideCardData[]> {
  const { items } = await listPublicArticles(db, { featuredFirst: true, limit });
  return items.map((a) => ({ id: a.id, slug: a.slug, kind: a.kind, title: a.title, excerpt: a.excerpt, publishedAt: a.publishedAt }));
}

/** Everything the homepage needs, uncached (tests call this directly). */
export async function loadHomeData(db: Db, now = new Date()): Promise<HomeData> {
  const [settings, rules] = await Promise.all([getHomepageSettings(db), getVerificationRules(db)]);
  const ctx = createHomeContext(db, now, settings, rules);
  const [activity, stats, storeSections, bestCoupons, categories, deals, reviews, banner, guides] = await Promise.all([
    loadActivity(ctx),
    loadStats(ctx),
    loadStoreSections(ctx),
    loadBestCoupons(ctx),
    loadCategories(ctx),
    loadDeals(ctx),
    loadReviews(ctx),
    loadBanner(db, settings, now),
    loadGuides(db, 3),
  ]);
  return {
    generatedAt: now.toISOString(),
    hiddenSections: settings.hiddenSections ?? [],
    banner,
    thresholds: settings.thresholds,
    staleAfterDays: rules.staleAfterDays,
    recheckFailedVoteThreshold: rules.recheckFailedVoteThreshold,
    chips: storeSections.chips,
    activity,
    stats,
    popularStores: storeSections.popularStores,
    bestCoupons,
    categories,
    hottestPicks: deals.hottestPicks,
    latestDeals: deals.latestDeals,
    featuredMerchants: storeSections.featuredMerchants,
    trendingDeals: deals.trendingDeals,
    reviews,
    guides,
  };
}
