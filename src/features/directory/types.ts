/**
 * Directory, category and search page shapes (Phase 5). Client-safe plain JSON
 * so they can be cached with 'use cache' and produced by the development
 * preview fixtures. Every count is computed from real records; nothing is
 * estimated or padded.
 */
import type { CouponCardData, DealCardData, StoreCardData } from "@/features/home/types";
import type { StoreMatchKind } from "@/features/search/match";

export type CategoryRef = { name: string; slug: string };

/** A category with the number of published stores in it (a parent counts its subcategories' stores once). */
export type CategoryCount = CategoryRef & { storeCount: number };

export type LetterCount = { bucket: string; count: number };

export type StoresDirectoryData = {
  /** Directory bucket ("a".."z", "0-9") or null for all stores. */
  letter: string | null;
  /** Top-level category filter, when one is applied. */
  category: CategoryRef | null;
  stores: StoreCardData[];
  /** Matching stores in total (all pages). */
  total: number;
  page: number;
  pageCount: number;
  /** Published stores per letter (whole directory, ignoring the category filter). */
  letters: LetterCount[];
  /** Top-level categories that have stores: the filter options. */
  categories: CategoryCount[];
};

export type CategoryTreeItem = CategoryCount & { description?: string; children: CategoryCount[] };

export type CategoryDirectoryData = { categories: CategoryTreeItem[]; totalStores: number };

export type CategoryPageData = {
  category: CategoryRef & { description?: string; seoTitle?: string; seoDescription?: string };
  /** Set on a subcategory page. */
  parent: CategoryRef | null;
  /** Published subcategories of a top-level category (with store counts), or the siblings of a subcategory. */
  subcategories: CategoryCount[];
  stores: StoreCardData[];
  total: number;
  page: number;
  pageCount: number;
  /** Currently verified coupons of this category's stores (never padded). */
  coupons: CouponCardData[];
  deals: DealCardData[];
};

export type StoreSearchHit = StoreCardData & { match: StoreMatchKind };

export type SearchResultsData = {
  /** The normalized query that was searched. */
  query: string;
  stores: StoreSearchHit[];
  total: number;
  page: number;
  pageCount: number;
  /** True when more stores matched than are ranked (MAX_SEARCH_CANDIDATES). */
  truncated: boolean;
  categories: (CategoryRef & { parent: CategoryRef | null })[];
  coupons: CouponCardData[];
  /** Live deals whose title or product name contains the query (page 1 only, Phase 6). */
  deals: DealCardData[];
};
