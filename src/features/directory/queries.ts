import "server-only";
import type { Db, Filter, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { DIRECTORY_LETTERS } from "@/config/navigation";
import type { CategoryDoc } from "@/features/categories/model";
import type { StoreDoc } from "@/features/stores/model";
import { getVerificationRules } from "@/features/settings/repository";
import { getHomepageSettings } from "@/features/home/settings";
import {
  DEAL_CARD_PROJECTION,
  STORE_CARD_PROJECTION,
  createHomeContext,
  loadDealCards,
  loadDealsForCategories,
  loadStoreCards,
  loadVerifiedCouponsForStores,
  type DealCardRow,
  type HomeQueryContext,
  type StoreCardRow,
} from "@/features/home/queries";
import { activeDealFilter } from "@/features/deals/repository";
import { findStoreSearchCandidates } from "@/features/stores/repository";
import { categoryNameRegex, rankStoreMatches, searchTerms } from "@/features/search/match";
import { escapeRegex, isValidSlug } from "@/lib/text";
import { CATEGORY_PAGE_SIZE, DIRECTORY_PAGE_SIZE, MAX_SEARCH_CANDIDATES, SEARCH_PAGE_SIZE } from "./constants";
import type {
  CategoryCount,
  CategoryDirectoryData,
  CategoryPageData,
  CategoryTreeItem,
  LetterCount,
  SearchResultsData,
  StoresDirectoryData,
} from "./types";

/**
 * Directory, category and search queries (Phase 5). Same rules as the homepage
 * (features/home/queries.ts): published records only, bounded reads, indexed
 * filters, coupon codes never read, counts computed from source records and
 * never padded.
 */


/** Store fields read for category counts: their category links only. Bounded. */
const MAX_COUNTED_STORES = 50_000;

async function listingContext(db: Db, now: Date): Promise<HomeQueryContext> {
  const [settings, rules] = await Promise.all([getHomepageSettings(db), getVerificationRules(db)]);
  return createHomeContext(db, now, settings, rules);
}

function pageCountFor(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

type CategoryRow = Pick<CategoryDoc, "_id" | "name" | "slug" | "parentId" | "description" | "order" | "seo">;

/**
 * Every published category (two levels, admin order) and how many published
 * stores each holds. A top-level category counts a store once even when the
 * store is linked to the parent and to one of its subcategories (D-058).
 * A subcategory whose parent is unpublished is left out.
 */
async function categoryTreeWithCounts(db: Db): Promise<{ tops: (CategoryRow & { storeCount: number; children: (CategoryRow & { storeCount: number })[] })[] }> {
  const [categories, stores] = await Promise.all([
    col(db, "categories")
      .find<CategoryRow>({ status: "published" }, { projection: { name: 1, slug: 1, parentId: 1, description: 1, order: 1, seo: 1 } })
      .sort({ order: 1, name: 1 })
      .limit(1_000)
      .toArray(),
    col(db, "stores")
      .find<Pick<StoreDoc, "_id" | "categoryIds">>({ status: "published" }, { projection: { categoryIds: 1 } })
      .limit(MAX_COUNTED_STORES)
      .toArray(),
  ]);
  const tops = categories.filter((c) => !c.parentId);
  const topIds = new Set(tops.map((t) => t._id.toHexString()));
  const children = categories.filter((c) => c.parentId && topIds.has(c.parentId.toHexString()));
  const parentOf = new Map(children.map((c) => [c._id.toHexString(), c.parentId!.toHexString()]));
  const own = new Map<string, number>();
  const family = new Map<string, number>();
  for (const s of stores) {
    const ids = new Set(s.categoryIds.map((id) => id.toHexString()));
    const familyIds = new Set<string>();
    for (const id of ids) {
      if (topIds.has(id)) familyIds.add(id);
      const parent = parentOf.get(id);
      if (parent) {
        own.set(id, (own.get(id) ?? 0) + 1);
        familyIds.add(parent);
      }
    }
    for (const id of familyIds) family.set(id, (family.get(id) ?? 0) + 1);
  }
  return {
    tops: tops.map((t) => ({
      ...t,
      storeCount: family.get(t._id.toHexString()) ?? 0,
      children: children.filter((c) => c.parentId!.equals(t._id)).map((c) => ({ ...c, storeCount: own.get(c._id.toHexString()) ?? 0 })),
    })),
  };
}

const toCount = (c: { name: string; slug: string; storeCount: number }): CategoryCount => ({ name: c.name, slug: c.slug, storeCount: c.storeCount });

/** Published stores per directory letter, in DIRECTORY_LETTERS order (letters without stores have count 0). */
async function letterCounts(db: Db): Promise<LetterCount[]> {
  const rows = await col(db, "stores")
    .aggregate<{ _id: string; count: number }>(
      [{ $match: { status: "published" } }, { $group: { _id: "$directoryBucket", count: { $sum: 1 } } }],
      { hint: "directory_az" },
    )
    .toArray();
  const by = new Map(rows.map((r) => [r._id, r.count]));
  return DIRECTORY_LETTERS.map((bucket) => ({ bucket, count: by.get(bucket) ?? 0 }));
}

/** One page of published store cards matching `filter`, A–Z (# first). */
async function storePage(
  ctx: HomeQueryContext,
  filter: Filter<StoreDoc>,
  page: number,
  size: number,
  hint: string,
): Promise<{ rows: StoreCardRow[]; total: number }> {
  const stores = col(ctx.db, "stores");
  const [total, rows] = await Promise.all([
    stores.countDocuments(filter, { hint }),
    stores
      .find<StoreCardRow>(filter, { projection: STORE_CARD_PROJECTION, hint })
      .sort({ directoryBucket: 1, name: 1, _id: 1 })
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
  ]);
  return { rows, total };
}

/**
 * /stores/ and /stores/{letter}/, optionally filtered by a top-level category
 * (the category and its subcategories). Returns null for an unknown letter or
 * category, or a page past the end.
 */
export async function loadStoresDirectory(
  db: Db,
  opts: { letter: string | null; categorySlug: string | null; page: number },
  now = new Date(),
): Promise<StoresDirectoryData | null> {
  if (opts.letter !== null && !(DIRECTORY_LETTERS as readonly string[]).includes(opts.letter)) return null;
  if (opts.categorySlug !== null && !isValidSlug(opts.categorySlug)) return null;
  const [ctx, tree, letters] = await Promise.all([listingContext(db, now), categoryTreeWithCounts(db), letterCounts(db)]);
  let category: (typeof tree.tops)[number] | undefined;
  if (opts.categorySlug !== null) {
    category = tree.tops.find((t) => t.slug === opts.categorySlug);
    if (!category) return null;
  }
  const filter: Filter<StoreDoc> = {
    status: "published",
    ...(opts.letter ? { directoryBucket: opts.letter } : {}),
    ...(category ? { categoryIds: { $in: [category._id, ...category.children.map((c) => c._id)] } } : {}),
  };
  const { rows, total } = await storePage(ctx, filter, opts.page, DIRECTORY_PAGE_SIZE, category ? "category_listing" : "directory_az");
  const pageCount = pageCountFor(total, DIRECTORY_PAGE_SIZE);
  if (opts.page > pageCount) return null;
  return {
    letter: opts.letter,
    category: category ? { name: category.name, slug: category.slug } : null,
    stores: await loadStoreCards(ctx, rows),
    total,
    page: opts.page,
    pageCount,
    letters,
    categories: tree.tops.filter((t) => t.storeCount > 0).map(toCount),
  };
}

/** /categories/: every published category, in admin order, with store counts. */
export async function loadCategoryDirectory(db: Db): Promise<CategoryDirectoryData> {
  const [tree, totalStores] = await Promise.all([
    categoryTreeWithCounts(db),
    col(db, "stores").countDocuments({ status: "published" }, { hint: "directory_az" }),
  ]);
  const categories: CategoryTreeItem[] = tree.tops.map((t) => ({
    ...toCount(t),
    ...(t.description?.trim() ? { description: t.description.trim() } : {}),
    children: t.children.map(toCount),
  }));
  return { categories, totalStores };
}

/**
 * /category/{slug}/ and /category/{slug}/{subcategory}/. Category slugs are
 * unique within their parent only, so the parent is always resolved first.
 * Returns null for an unknown or unpublished category or a page past the end.
 */
export async function loadCategoryPage(
  db: Db,
  opts: { slug: string; subSlug: string | null; page: number },
  now = new Date(),
): Promise<CategoryPageData | null> {
  if (!isValidSlug(opts.slug) || (opts.subSlug !== null && !isValidSlug(opts.subSlug))) return null;
  const tree = await categoryTreeWithCounts(db);
  const top = tree.tops.find((t) => t.slug === opts.slug);
  if (!top) return null;
  const sub = opts.subSlug === null ? null : top.children.find((c) => c.slug === opts.subSlug);
  if (sub === undefined) return null;
  const current = sub ?? top;
  const ids: ObjectId[] = sub ? [sub._id] : [top._id, ...top.children.map((c) => c._id)];
  const ctx = await listingContext(db, now);
  const { rows, total } = await storePage(ctx, { status: "published", categoryIds: { $in: ids } }, opts.page, CATEGORY_PAGE_SIZE, "category_listing");
  const pageCount = pageCountFor(total, CATEGORY_PAGE_SIZE);
  if (opts.page > pageCount) return null;

  // Coupons are drawn from the category's stores (up to 200 of them, most active first).
  const couponStoreIds =
    total <= CATEGORY_PAGE_SIZE && opts.page === 1
      ? rows.map((r) => r._id)
      : (
          await col(db, "stores")
            .find({ status: "published", categoryIds: { $in: ids } }, { projection: { _id: 1 }, hint: "category_listing" })
            .sort({ "stats.activeCoupons": -1 })
            .limit(200)
            .toArray()
        ).map((r) => r._id);
  const [stores, coupons, deals] = await Promise.all([
    loadStoreCards(ctx, rows),
    opts.page === 1 ? loadVerifiedCouponsForStores(ctx, couponStoreIds, 6) : Promise.resolve([]),
    opts.page === 1 ? loadDealsForCategories(ctx, ids, 8) : Promise.resolve([]),
  ]);
  return {
    category: {
      name: current.name,
      slug: current.slug,
      ...(current.description?.trim() ? { description: current.description.trim() } : {}),
      ...(current.seo?.title ? { seoTitle: current.seo.title } : {}),
      ...(current.seo?.description ? { seoDescription: current.seo.description } : {}),
    },
    parent: sub ? { name: top.name, slug: top.slug } : null,
    subcategories: top.children.map(toCount),
    stores,
    total,
    page: opts.page,
    pageCount,
    coupons,
    deals,
  };
}

type SearchStoreRow = StoreCardRow & Pick<StoreDoc, "searchKeys" | "stats">;

/**
 * /search/?q=: published stores by name, alias or domain (D-065 matching and
 * ranking), published categories by name, and the currently verified coupons
 * of the best-matching stores. Returns null for a page past the end.
 */
export async function searchSite(db: Db, rawQuery: string, page: number, now = new Date()): Promise<SearchResultsData | null> {
  const t = searchTerms(rawQuery);
  if (!t) return { query: "", stores: [], total: 0, page: 1, pageCount: 1, truncated: false, categories: [], coupons: [], deals: [] };
  const ctx = await listingContext(db, now);
  const [candidates, categoryRows] = await Promise.all([
    findStoreSearchCandidates(db, t, MAX_SEARCH_CANDIDATES, STORE_CARD_PROJECTION) as Promise<SearchStoreRow[]>,
    page === 1
      ? col(db, "categories")
          .find<CategoryRow>(
            { status: "published", name: { $regex: categoryNameRegex(t), $options: "i" } },
            { projection: { name: 1, slug: 1, parentId: 1 } },
          )
          .sort({ order: 1, name: 1 })
          .limit(24)
          .toArray()
      : Promise.resolve([]),
  ]);
  const truncated = candidates.length > MAX_SEARCH_CANDIDATES;
  // A store can match through several keys; the regex returns each document once.
  const ranked = rankStoreMatches(
    candidates.slice(0, MAX_SEARCH_CANDIDATES).map((r) => ({ ...r, activeCoupons: r.stats.activeCoupons })),
    t,
  );
  const total = ranked.length;
  const pageCount = pageCountFor(total, SEARCH_PAGE_SIZE);
  if (page > pageCount) return null;
  const pageRows = ranked.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE);
  const [cards, coupons, categories, deals] = await Promise.all([
    loadStoreCards(ctx, pageRows),
    page === 1 ? loadVerifiedCouponsForStores(ctx, ranked.slice(0, 10).map((r) => r._id), 6) : Promise.resolve([]),
    resolveSearchCategories(db, categoryRows),
    page === 1 ? searchLiveDeals(ctx, t.q, now) : Promise.resolve([]),
  ]);
  return {
    query: t.q,
    stores: cards.map((c, i) => ({ ...c, match: pageRows[i].match })),
    total,
    page,
    pageCount,
    truncated,
    categories,
    coupons,
    deals,
  };
}

/** Results per search for live deals (page 1 only). */
const SEARCH_DEALS_LIMIT = 6;

/**
 * Live deals whose title or product name contains the query (Phase 6, D-069):
 * case-insensitive, the query escaped, so it is matched literally. This scans
 * the live deals (bounded by the status index and a time limit); the Phase 10
 * search scalability review covers it with the store search (D-067).
 */
async function searchLiveDeals(ctx: HomeQueryContext, q: string, now: Date) {
  const pattern = escapeRegex(q);
  const rows = await col(ctx.db, "deals")
    .find<DealCardRow>(
      { ...activeDealFilter(now), $or: [{ title: { $regex: pattern, $options: "i" } }, { productName: { $regex: pattern, $options: "i" } }] },
      { projection: DEAL_CARD_PROJECTION, maxTimeMS: 2_000 },
    )
    .sort({ createdAt: -1 })
    .limit(SEARCH_DEALS_LIMIT * 2)
    .toArray();
  return (await loadDealCards(ctx, rows)).slice(0, SEARCH_DEALS_LIMIT);
}

/** Category hits with their parent (subcategory links need it); subcategories of unpublished parents are dropped. */
async function resolveSearchCategories(db: Db, rows: CategoryRow[]): Promise<SearchResultsData["categories"]> {
  const parentIds = [...new Set(rows.flatMap((r) => (r.parentId ? [r.parentId.toHexString()] : [])))];
  const parents = parentIds.length
    ? await col(db, "categories")
        .find<CategoryRow>(
          { _id: { $in: rows.flatMap((r) => (r.parentId ? [r.parentId] : [])) }, status: "published", parentId: { $exists: false } },
          { projection: { name: 1, slug: 1 } },
        )
        .toArray()
    : [];
  return rows.flatMap((r): SearchResultsData["categories"] => {
    if (!r.parentId) return [{ name: r.name, slug: r.slug, parent: null }];
    const p = parents.find((x) => x._id.equals(r.parentId!));
    return p ? [{ name: r.name, slug: r.slug, parent: { name: p.name, slug: p.slug } }] : [];
  });
}
