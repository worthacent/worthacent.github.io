import "server-only";
import type { Db, Document, Filter, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDisplayableImageSrc } from "@/config/images";
import { withLibraryDealImages, withLibraryLogos } from "@/features/media/public";
import type { CategoryDoc } from "@/features/categories/model";
import { findPublishedCategoriesForStore, relatedCategoryIds } from "@/features/categories/repository";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import type { DealDoc } from "@/features/deals/model";
import {
  createHomeContext,
  DEAL_CARD_PROJECTION,
  loadCouponCards,
  loadDealCards,
  loadDeals,
  loadStoreCards,
  STORE_CARD_PROJECTION,
  type DealCardRow,
  type HomeQueryContext,
  type StoreCardRow,
} from "@/features/home/queries";
import { getHomepageSettings } from "@/features/home/settings";
import { SHOPPING_DATE_DEFS } from "@/features/holidays/calendar";
import { isOccasionSlug, type Audience } from "@/features/occasions/model";
import { getVerificationRules } from "@/features/settings/repository";
import { displayVerificationState } from "@/features/verification/rules";
import { isValidSlug } from "@/lib/text";
import { DEALS_PAGE_SIZE, priceBucket, type DealFilters } from "./filters";
import { holidayDirectory, holidayPageShell } from "./holiday-view";
import type {
  AudiencePageData,
  DealPageData,
  DealsDirectoryData,
  FacetOption,
  HolidayDirectoryData,
  HolidayPageData,
} from "./types";

/**
 * Deal, holiday and special discount queries (Phase 6, D-068). Same rules as
 * the homepage and directories: published records of published stores only,
 * bounded reads, coupon codes never read, nothing estimated or padded.
 */

/** Live deals considered for the filter options (stores and categories). */
const MAX_FACET_DEALS = 20_000;
/**
 * Offers shown on one holiday or special discount page. These reads name no
 * index hint: the occasion_* and audience_* indexes (D-068) are created by
 * db:init, and a hint naming a missing index would fail the page instead of
 * just running slower. The planner picks them once they exist.
 */
const OCCASION_OFFER_LIMIT = 48;

async function context(db: Db, now: Date): Promise<HomeQueryContext> {
  const [settings, rules] = await Promise.all([getHomepageSettings(db), getVerificationRules(db)]);
  return createHomeContext(db, now, settings, rules);
}

type CategoryRow = Pick<CategoryDoc, "_id" | "name" | "slug" | "parentId">;

/** Published top-level categories with their published subcategories, admin order. */
async function categoryTree(db: Db) {
  const all = await col(db, "categories")
    .find<CategoryRow>({ status: "published" }, { projection: { name: 1, slug: 1, parentId: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(1_000)
    .toArray();
  const tops = all.filter((c) => !c.parentId);
  return tops.map((t) => ({ ...t, children: all.filter((c) => c.parentId?.equals(t._id)) }));
}

const SORTS: Record<DealFilters["sort"], Document> = {
  latest: { createdAt: -1, _id: 1 },
  discount: { _hasDiscount: -1, discountPercent: -1, createdAt: -1, _id: 1 },
  "price-low": { _hasPrice: -1, "price.saleMinor": 1, createdAt: -1, _id: 1 },
  "price-high": { _hasPrice: -1, "price.saleMinor": -1, createdAt: -1, _id: 1 },
  ending: { _hasExpiry: -1, expiresAt: 1, createdAt: -1, _id: 1 },
};

const present = (field: string) => ({ $cond: [{ $eq: [{ $type: field }, "missing"] }, 0, 1] });

/**
 * /deals/: live deals of published stores, filtered and sorted, 24 per page.
 * Returns null for an unknown store or category, or a page past the end.
 * Deals without a price (or without a computed discount, or an end date)
 * sort after the others for the price, discount and ending sorts.
 */
export async function loadDealsDirectory(db: Db, filters: DealFilters, now = new Date()): Promise<DealsDirectoryData | null> {
  const ctx = await context(db, now);
  const live = activeDealFilter(now);
  const [tree, facetRows] = await Promise.all([
    categoryTree(db),
    col(db, "deals")
      .find<Pick<DealDoc, "storeId" | "categoryIds">>(live, { projection: { _id: 0, storeId: 1, categoryIds: 1 } })
      .limit(MAX_FACET_DEALS)
      .toArray(),
  ]);

  // Filter options from live deals of PUBLISHED stores only.
  const storeIds = [...new Map(facetRows.map((r) => [r.storeId.toHexString(), r.storeId])).values()];
  const stores = storeIds.length
    ? await col(db, "stores")
        .find<{ _id: ObjectId; name: string; slug: string }>({ _id: { $in: storeIds }, status: "published" }, { projection: { name: 1, slug: 1 } })
        .toArray()
    : [];
  const storeById = new Map(stores.map((s) => [s._id.toHexString(), s]));
  const visible = facetRows.filter((r) => storeById.has(r.storeId.toHexString()));
  const storeCounts = new Map<string, number>();
  for (const r of visible) storeCounts.set(r.storeId.toHexString(), (storeCounts.get(r.storeId.toHexString()) ?? 0) + 1);
  const storeOptions: FacetOption[] = [...storeCounts]
    .map(([id, count]) => ({ name: storeById.get(id)!.name, slug: storeById.get(id)!.slug, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const topOf = new Map<string, string>();
  for (const t of tree) {
    topOf.set(t._id.toHexString(), t._id.toHexString());
    for (const c of t.children) topOf.set(c._id.toHexString(), t._id.toHexString());
  }
  const categoryCounts = new Map<string, number>();
  for (const r of visible) {
    const tops = new Set(r.categoryIds.flatMap((id) => (topOf.has(id.toHexString()) ? [topOf.get(id.toHexString())!] : [])));
    for (const t of tops) categoryCounts.set(t, (categoryCounts.get(t) ?? 0) + 1);
  }
  const categoryOptions: FacetOption[] = tree
    .filter((t) => categoryCounts.has(t._id.toHexString()))
    .map((t) => ({ name: t.name, slug: t.slug, count: categoryCounts.get(t._id.toHexString())! }));

  // Resolve the applied store and category. A store or category is valid if it is PUBLISHED, even with no live deals.
  let storeFilter: { _id: ObjectId; name: string; slug: string } | null = null;
  if (filters.store) {
    storeFilter = await col(db, "stores").findOne<{ _id: ObjectId; name: string; slug: string }>(
      { slug: filters.store, status: "published" },
      { projection: { name: 1, slug: 1 } },
    );
    if (!storeFilter) return null;
  }
  const categoryFilter = filters.category ? tree.find((t) => t.slug === filters.category) : undefined;
  if (filters.category && !categoryFilter) return null;

  const match: Filter<DealDoc> = {
    ...live,
    storeId: storeFilter ? storeFilter._id : { $in: stores.map((s) => s._id) },
    ...(categoryFilter ? { categoryIds: { $in: [categoryFilter._id, ...categoryFilter.children.map((c) => c._id)] } } : {}),
    ...(filters.price
      ? {
          "price.saleMinor": {
            $gte: priceBucket(filters.price).min,
            ...(priceBucket(filters.price).max !== undefined ? { $lt: priceBucket(filters.price).max } : {}),
          },
        }
      : {}),
    ...(filters.discount ? { discountPercent: { $gte: filters.discount } } : {}),
  };
  const deals = col(db, "deals");
  const [total, rows] = await Promise.all([
    deals.countDocuments(match),
    deals
      .aggregate<DealCardRow>([
        { $match: match },
        { $addFields: { _hasPrice: present("$price.saleMinor"), _hasDiscount: present("$discountPercent"), _hasExpiry: present("$expiresAt") } },
        { $sort: SORTS[filters.sort] },
        { $skip: (filters.page - 1) * DEALS_PAGE_SIZE },
        { $limit: DEALS_PAGE_SIZE },
        { $project: DEAL_CARD_PROJECTION },
      ])
      .toArray(),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / DEALS_PAGE_SIZE));
  if (filters.page > pageCount) return null;
  const unfiltered = !filters.store && !filters.category && !filters.price && !filters.discount;
  const [cards, hottest] = await Promise.all([
    loadDealCards(ctx, rows),
    unfiltered && filters.page === 1 ? loadDeals(ctx).then((d) => d.hottestPicks) : Promise.resolve([]),
  ]);
  return {
    filters,
    store: storeFilter ? { name: storeFilter.name, slug: storeFilter.slug } : null,
    category: categoryFilter ? { name: categoryFilter.name, slug: categoryFilter.slug } : null,
    deals: cards,
    total,
    pageCount,
    hottest,
    storeOptions,
    categoryOptions,
  };
}

const DETAIL_PROJECTION = { ...DEAL_CARD_PROJECTION, description: 1, reasons: 1, startsAt: 1, couponId: 1, categoryIds: 1, occasions: 1, status: 1 } as const;
type DetailRow = DealCardRow & Pick<DealDoc, "description" | "reasons" | "startsAt" | "couponId" | "categoryIds" | "occasions">;

/**
 * /deal/{slug}/: a PUBLISHED deal of a PUBLISHED store. A deal that has ended
 * is still shown (state "expired", without Get Deal), so links to it keep
 * working; a deal that has not started yet, a draft and an unknown slug are
 * not found (null).
 */
export async function loadDealPage(db: Db, slug: string, now = new Date()): Promise<DealPageData | null> {
  if (!isValidSlug(slug)) return null;
  const row = await col(db, "deals").findOne<DetailRow>({ slug, status: "published" }, { projection: DETAIL_PROJECTION });
  if (!row || (row.startsAt && row.startsAt > now)) return null;
  const rawStore = await col(db, "stores").findOne<StoreCardRow & { publicId: string; categoryIds: ObjectId[] }>(
    { _id: row.storeId, status: "published" },
    { projection: { ...STORE_CARD_PROJECTION, publicId: 1, categoryIds: 1 } },
  );
  if (!rawStore) return null;
  const [[store], [resolvedRow]] = await Promise.all([withLibraryLogos(db, [rawStore]), withLibraryDealImages(db, [row])]);
  const ctx = await context(db, now);
  const [card] = await loadDealCards(ctx, [row]);
  const expired = Boolean(row.expiresAt && row.expiresAt <= now);
  const categoryIds = row.categoryIds.length ? row.categoryIds : store.categoryIds;
  const [coupon, categories, family, sameStore] = await Promise.all([
    row.couponId
      ? col(db, "coupons").findOne(
          { _id: row.couponId, storeId: row.storeId, ...activeCouponFilter(now) },
          { projection: { offerId: 1, title: 1, verification: 1, expiresAt: 1, hasCode: { $eq: [{ $type: "$codeNormalized" }, "string"] } } },
        )
      : Promise.resolve(null),
    findPublishedCategoriesForStore(db, categoryIds),
    relatedCategoryIds(db, categoryIds),
    col(db, "deals")
      .find<DealCardRow>({ ...activeDealFilter(now), storeId: row.storeId, _id: { $ne: row._id } }, { projection: DEAL_CARD_PROJECTION })
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray(),
  ]);
  const others =
    sameStore.length < 8 && family.length
      ? await col(db, "deals")
          .find<DealCardRow>(
            { ...activeDealFilter(now), categoryIds: { $in: family }, _id: { $nin: [row._id, ...sameStore.map((d) => d._id)] } },
            { projection: DEAL_CARD_PROJECTION },
          )
          .sort({ createdAt: -1 })
          .limit(8 - sameStore.length)
          .toArray()
      : [];
  const relatedStoreRows = family.length
    ? await col(db, "stores")
        .find<StoreCardRow>({ status: "published", categoryIds: { $in: family }, _id: { $ne: row.storeId } }, { projection: STORE_CARD_PROJECTION, hint: "category_listing" })
        .sort({ "stats.activeCoupons": -1, name: 1 })
        .limit(6)
        .toArray()
    : [];
  const [relatedDeals, relatedStores] = await Promise.all([loadDealCards(ctx, [...sameStore, ...others]), loadStoreCards(ctx, relatedStoreRows)]);
  const original = row.price?.originalMinor;
  const sale = row.price?.saleMinor;
  const occasionNames = new Map(SHOPPING_DATE_DEFS.map((d) => [d.slug, d.name]));
  const c = coupon as null | { offerId: string; title: string; verification: Parameters<typeof displayVerificationState>[0]; expiresAt?: Date; hasCode?: boolean };
  return {
    deal: {
      ...card!,
      publicId: row.publicId,
      ...(row.description?.trim() ? { description: row.description.trim() } : {}),
      ...(row.reasons?.trim() ? { reasons: row.reasons.trim() } : {}),
      images: resolvedRow.images.filter((i) => isDisplayableImageSrc(i.url)).map((i) => ({ src: i.url!, alt: i.alt })),
      ...(row.startsAt ? { startsAt: row.startsAt.toISOString() } : {}),
      ...(original !== undefined && sale !== undefined && original > sale ? { amountOffMinor: original - sale } : {}),
      state: expired ? "expired" : "active",
    },
    store: {
      name: store.name,
      slug: store.slug,
      publicId: store.publicId,
      ...(store.domain ? { domain: store.domain } : {}),
      ...(isDisplayableImageSrc(store.logoUrl) ? { logoUrl: store.logoUrl } : {}),
    },
    coupon:
      c && !expired
        ? {
            offerId: c.offerId,
            title: c.title,
            hasCode: Boolean(c.hasCode),
            verification: displayVerificationState(c.verification, c.expiresAt, now, ctx.rules),
            ...(c.verification.lastSuccessAt ? { lastSuccessAt: c.verification.lastSuccessAt.toISOString() } : {}),
          }
        : null,
    categories,
    occasions: (row.occasions ?? []).flatMap((s) => (occasionNames.has(s) ? [{ slug: s, name: occasionNames.get(s)! }] : [])),
    relatedDeals,
    relatedStores,
  };
}

/* ------------------------------------------------------------------ */
/* Holidays and special discount pages                                  */
/* ------------------------------------------------------------------ */

/**
 * Live coupons and deals linked to each occasion, of published stores only.
 * Grouped by occasion and store first, so only the stores that have tagged
 * offers are looked up (bounded by occasions × tagged stores).
 */
async function occasionCounts(db: Db, now: Date): Promise<Map<string, number>> {
  type Group = { _id: { o: string; s: ObjectId }; n: number };
  const pipeline = (extra: Filter<Document>) => [
    { $match: { ...extra, "occasions.0": { $exists: true } } },
    { $unwind: "$occasions" },
    { $group: { _id: { o: "$occasions", s: "$storeId" }, n: { $sum: 1 } } },
  ];
  const [c, d] = await Promise.all([
    col(db, "coupons").aggregate<Group>(pipeline(activeCouponFilter(now) as Filter<Document>)).toArray(),
    col(db, "deals").aggregate<Group>(pipeline(activeDealFilter(now) as Filter<Document>)).toArray(),
  ]);
  const groups = [...c, ...d];
  const storeIds = [...new Map(groups.map((g) => [g._id.s.toHexString(), g._id.s])).values()];
  const published = storeIds.length
    ? new Set(
        (await col(db, "stores").find({ _id: { $in: storeIds }, status: "published" }, { projection: { _id: 1 } }).toArray()).map((x) => x._id.toHexString()),
      )
    : new Set<string>();
  const out = new Map<string, number>();
  for (const g of groups) if (published.has(g._id.s.toHexString())) out.set(g._id.o, (out.get(g._id.o) ?? 0) + g.n);
  return out;
}

/** /holidays/: every holiday and shopping event of the calculated calendar, next date first; seasons last. */
export async function loadHolidayDirectory(db: Db, now = new Date()): Promise<HolidayDirectoryData> {
  return holidayDirectory(now, await occasionCounts(db, now));
}

/** /holidays/{slug}/: the occasion's calculated dates and the live offers staff linked to it. Null for an unknown slug. */
export async function loadHolidayPage(db: Db, slug: string, now = new Date()): Promise<HolidayPageData | null> {
  if (!isOccasionSlug(slug)) return null;
  const ctx = await context(db, now);
  const [counts, coupons, dealRows] = await Promise.all([
    occasionCounts(db, now),
    loadCouponCards(ctx, { occasions: slug }, OCCASION_OFFER_LIMIT),
    col(db, "deals")
      .find<DealCardRow>({ ...activeDealFilter(now), occasions: slug }, { projection: DEAL_CARD_PROJECTION })
      .sort({ featured: -1, createdAt: -1 })
      .limit(OCCASION_OFFER_LIMIT)
      .toArray(),
  ]);
  const shell = holidayPageShell(slug, now, counts);
  if (!shell) return null;
  return { ...shell, coupons, deals: await loadDealCards(ctx, dealRows) };
}

/** /student-discounts/ and /military-discounts/: live offers that staff marked for that audience. */
export async function loadAudiencePage(db: Db, audience: Audience, now = new Date()): Promise<AudiencePageData> {
  const ctx = await context(db, now);
  const [coupons, dealRows] = await Promise.all([
    loadCouponCards(ctx, { audiences: audience }, OCCASION_OFFER_LIMIT),
    col(db, "deals")
      .find<DealCardRow>({ ...activeDealFilter(now), audiences: audience }, { projection: DEAL_CARD_PROJECTION })
      .sort({ featured: -1, createdAt: -1 })
      .limit(OCCASION_OFFER_LIMIT)
      .toArray(),
  ]);
  return { audience, coupons, deals: await loadDealCards(ctx, dealRows) };
}
