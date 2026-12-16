/**
 * DEVELOPMENT-ONLY directory, category and search fixtures (Phase 5).
 * Every store is a FICTIONAL "Sample" merchant with sample figures, so the
 * layouts can be reviewed with counts, pagination and verified coupons that
 * the real database does not have yet. Never imported by production code and
 * never written to MongoDB.
 */
import { DIRECTORY_LETTERS } from "@/config/navigation";
import { CATEGORY_PAGE_SIZE, DIRECTORY_PAGE_SIZE, SEARCH_PAGE_SIZE } from "@/features/directory/constants";
import type { CategoryDirectoryData, CategoryPageData, SearchResultsData, StoresDirectoryData } from "@/features/directory/types";
import type { CouponCardData, StoreCardData } from "@/features/home/types";

const HOUR = 3_600_000;
const LETTERS = ["a", "b", "c", "d", "e", "0-9"] as const;
const WORDS = ["Outfitters", "Supply", "Goods", "Market", "Studio", "Works", "Corner", "House", "Depot", "Shop", "Co"];

/** 60 fictional stores: "A-Sample Outfitters", "B-Sample Supply", …, "1-Sample Shop". */
export function sampleStores(now: Date): StoreCardData[] {
  const out: StoreCardData[] = [];
  let n = 0;
  for (const letter of LETTERS) {
    for (let i = 0; i < 10; i++) {
      n++;
      const prefix = letter === "0-9" ? String(i + 1) : letter.toUpperCase();
      const name = `${prefix}-Sample ${WORDS[i % WORDS.length]}`;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const active = n % 7;
      const verified = Math.min(active, n % 4);
      out.push({
        id: `sample-${n}`,
        name,
        slug,
        domain: `${slug}.example`,
        activeCoupons: active,
        verifiedCoupons: verified,
        ...(verified > 0 ? { bestOfferLabel: n % 2 ? `${10 + (n % 4) * 5}% off` : "$10 off", lastVerifiedAt: new Date(now.getTime() - (n % 20) * HOUR).toISOString() } : {}),
        featured: false,
      });
    }
  }
  return out;
}

function page<T>(rows: T[], p: number, size: number) {
  return { rows: rows.slice((p - 1) * size, p * size), total: rows.length, pageCount: Math.max(1, Math.ceil(rows.length / size)) };
}

export function sampleCoupons(now: Date, stores: StoreCardData[]): CouponCardData[] {
  return stores
    .filter((s) => s.verifiedCoupons > 0)
    .slice(0, 6)
    .map((s, i) => ({
      offerId: `SmplDirOff${String(i).padStart(2, "0")}`,
      store: { id: s.id, name: s.name, slug: s.slug, ...(s.domain ? { domain: s.domain } : {}) },
      offerType: i % 2 ? "fixed" : "percent",
      discount: i % 2 ? { unit: "amount", amountMinor: 1000, currency: "USD" } : { unit: "percent", value: 15 + i },
      title: i % 2 ? `$10 off orders over $50 (sample)` : `${15 + i}% off sitewide (sample)`,
      hasCode: true,
      verification: "verified",
      lastSuccessAt: new Date(now.getTime() - (i + 1) * HOUR).toISOString(),
      appliesTo: "storewide",
      pinned: false,
      staffPick: false,
    }));
}

export function sampleStoresDirectory(now: Date, letter: string | null, p: number, empty: boolean): StoresDirectoryData {
  const all = empty ? [] : sampleStores(now);
  const bucketOf = (s: StoreCardData) => (/^\d/.test(s.name) ? "0-9" : s.name.charAt(0).toLowerCase());
  const rows = letter ? all.filter((s) => bucketOf(s) === letter) : all;
  const pg = page(rows, p, DIRECTORY_PAGE_SIZE);
  return {
    letter,
    category: null,
    stores: pg.rows,
    total: pg.total,
    page: p,
    pageCount: pg.pageCount,
    letters: DIRECTORY_LETTERS.map((bucket) => ({ bucket, count: all.filter((s) => bucketOf(s) === bucket).length })),
    categories: empty ? [] : [
      { name: "Sample Apparel", slug: "sample-apparel", storeCount: 30 },
      { name: "Sample Electronics", slug: "sample-electronics", storeCount: 20 },
      { name: "Sample Home", slug: "sample-home", storeCount: 10 },
    ],
  };
}

export function sampleCategoryDirectory(empty: boolean): CategoryDirectoryData {
  if (empty) return { categories: [], totalStores: 0 };
  return {
    totalStores: 60,
    categories: [
      { name: "Sample Apparel", slug: "sample-apparel", storeCount: 30, description: "A fictional category used to preview the layout.", children: [
        { name: "Sample Shoes", slug: "sample-shoes", storeCount: 12 },
        { name: "Sample Jackets", slug: "sample-jackets", storeCount: 0 },
      ] },
      { name: "Sample Electronics", slug: "sample-electronics", storeCount: 20, children: [{ name: "Sample Audio", slug: "sample-audio", storeCount: 8 }] },
      { name: "Sample Home", slug: "sample-home", storeCount: 10, children: [] },
      { name: "Sample Garden", slug: "sample-garden", storeCount: 0, children: [] },
    ],
  };
}

export function sampleCategoryPage(now: Date, p: number, sub: boolean, empty: boolean): CategoryPageData {
  const all = empty ? [] : sampleStores(now).slice(0, sub ? 12 : 30);
  const pg = page(all, p, CATEGORY_PAGE_SIZE);
  return {
    category: sub
      ? { name: "Sample Shoes", slug: "sample-shoes", description: "A fictional subcategory used to preview the layout." }
      : { name: "Sample Apparel", slug: "sample-apparel", description: "A fictional category used to preview the layout. Real category descriptions come from the database." },
    parent: sub ? { name: "Sample Apparel", slug: "sample-apparel" } : null,
    subcategories: [
      { name: "Sample Shoes", slug: "sample-shoes", storeCount: 12 },
      { name: "Sample Jackets", slug: "sample-jackets", storeCount: 0 },
    ],
    stores: pg.rows,
    total: pg.total,
    page: p,
    pageCount: pg.pageCount,
    coupons: empty || p > 1 ? [] : sampleCoupons(now, all),
    deals: [],
  };
}

export function sampleSearch(now: Date, query: string, p: number): SearchResultsData {
  const q = query.trim().toLowerCase();
  if (!q) return { query: "", stores: [], total: 0, page: 1, pageCount: 1, truncated: false, categories: [], coupons: [], deals: [] };
  const hits = sampleStores(now)
    .filter((s) => s.name.toLowerCase().includes(q))
    .map((s) => ({ ...s, match: s.name.toLowerCase().startsWith(q) ? ("prefix" as const) : ("contains" as const) }));
  const pg = page(hits, p, SEARCH_PAGE_SIZE);
  return {
    query: q,
    stores: pg.rows,
    total: pg.total,
    page: p,
    pageCount: pg.pageCount,
    truncated: false,
    categories: "sample apparel".includes(q) ? [{ name: "Sample Apparel", slug: "sample-apparel", parent: null }] : [],
    coupons: p === 1 ? sampleCoupons(now, pg.rows) : [],
    deals: [],
  };
}
