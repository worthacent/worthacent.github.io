/**
 * Deals directory filters, sorting and URLs (Phase 6, D-068). Pure and
 * client-safe. Every value comes from a fixed list, so the number of distinct
 * (cacheable, crawlable) URLs is bounded, and each view has exactly one URL:
 * parameters are written in one fixed order and defaults are omitted.
 */
import { isValidSlug } from "@/lib/text";

export const DEALS_PAGE_SIZE = 24;
export const MAX_DEALS_PAGE = 500;

export const PRICE_BUCKETS = [
  { id: "under-25", label: "Under $25", min: 0, max: 2500 },
  { id: "25-50", label: "$25 to $50", min: 2500, max: 5000 },
  { id: "50-100", label: "$50 to $100", min: 5000, max: 10000 },
  { id: "100-200", label: "$100 to $200", min: 10000, max: 20000 },
  { id: "200-plus", label: "$200 and up", min: 20000, max: undefined },
] as const;
export type PriceBucketId = (typeof PRICE_BUCKETS)[number]["id"];

/** Minimum discount, computed from the deal's own prices (never a claimed percentage). */
export const DISCOUNT_MINIMUMS = [10, 25, 50, 75] as const;
export type DiscountMinimum = (typeof DISCOUNT_MINIMUMS)[number];

export const DEAL_SORTS = [
  { id: "latest", label: "Newest" },
  { id: "discount", label: "Biggest discount" },
  { id: "price-low", label: "Price: low to high" },
  { id: "price-high", label: "Price: high to low" },
  { id: "ending", label: "Ending soonest" },
] as const;
export type DealSort = (typeof DEAL_SORTS)[number]["id"];

export type DealFilters = {
  store: string | null;
  category: string | null;
  price: PriceBucketId | null;
  discount: DiscountMinimum | null;
  sort: DealSort;
  page: number;
};

export const DEFAULT_DEAL_FILTERS: DealFilters = { store: null, category: null, price: null, discount: null, sort: "latest", page: 1 };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Strict parsing: an unknown value is "not found" (null), never silently a
 * different listing. Unknown parameter NAMES are ignored (and dropped from
 * canonicals), as on the directories (D-066).
 */
export function parseDealFilters(sp: Params): DealFilters | null {
  const out: DealFilters = { ...DEFAULT_DEAL_FILTERS };
  const store = one(sp.store);
  if (store !== undefined) {
    if (!isValidSlug(store)) return null;
    out.store = store;
  }
  const category = one(sp.category);
  if (category !== undefined) {
    if (!isValidSlug(category)) return null;
    out.category = category;
  }
  const price = one(sp.price);
  if (price !== undefined) {
    if (!PRICE_BUCKETS.some((b) => b.id === price)) return null;
    out.price = price as PriceBucketId;
  }
  const discount = one(sp.discount);
  if (discount !== undefined) {
    const n = Number(discount);
    if (!(DISCOUNT_MINIMUMS as readonly number[]).includes(n) || String(n) !== discount) return null;
    out.discount = n as DiscountMinimum;
  }
  const sort = one(sp.sort);
  if (sort !== undefined) {
    if (!DEAL_SORTS.some((s) => s.id === sort)) return null;
    out.sort = sort as DealSort;
  }
  const page = one(sp.page);
  if (page !== undefined) {
    if (!/^[1-9]\d{0,5}$/.test(page) || Number(page) > MAX_DEALS_PAGE) return null;
    out.page = Number(page);
  }
  return out;
}

/** True when any filter (not just the page or sort) narrows the listing. */
export function isFilteredDeals(f: DealFilters): boolean {
  return f.store !== null || f.category !== null || f.price !== null || f.discount !== null;
}

/** "?store=x&category=y&price=z&discount=n&sort=s&page=p" in that order, defaults omitted. */
export function dealFiltersQuery(f: DealFilters): string {
  const parts: string[] = [];
  if (f.store) parts.push(`store=${f.store}`);
  if (f.category) parts.push(`category=${f.category}`);
  if (f.price) parts.push(`price=${f.price}`);
  if (f.discount) parts.push(`discount=${f.discount}`);
  if (f.sort !== "latest") parts.push(`sort=${f.sort}`);
  if (f.page > 1) parts.push(`page=${f.page}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

/** The same view with some values changed; any change other than the page returns to page 1. */
export function withDealFilters(f: DealFilters, change: Partial<DealFilters>): DealFilters {
  return { ...f, ...change, page: change.page ?? 1 };
}

export function priceBucket(id: PriceBucketId) {
  return PRICE_BUCKETS.find((b) => b.id === id)!;
}
