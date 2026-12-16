import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { loadCategoryDirectory, loadCategoryPage, loadStoresDirectory } from "./queries";
import type { CategoryDirectoryData, CategoryPageData, StoresDirectoryData } from "./types";

/**
 * Cached directory data, same policy as the homepage and store pages (D-052):
 * called only after `await connection()`, so the build never reads the
 * database; fresh for 5 minutes, then refreshed in the background. Inputs are
 * validated before the call (letters, slugs and page numbers are bounded), so
 * the number of cache entries is bounded too. Search results are NOT cached:
 * queries are free text (D-065).
 */
const LIFE = { stale: 60, revalidate: 300, expire: 3600 } as const;

export async function getCachedStoresDirectory(letter: string | null, categorySlug: string | null, page: number): Promise<StoresDirectoryData | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("stores", "categories", "directory");
  return loadStoresDirectory(await getDb(), { letter, categorySlug, page });
}

export async function getCachedCategoryDirectory(): Promise<CategoryDirectoryData> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("stores", "categories", "directory");
  return loadCategoryDirectory(await getDb());
}

export async function getCachedCategoryPage(slug: string, subSlug: string | null, page: number): Promise<CategoryPageData | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("stores", "categories", `category:${slug}`);
  return loadCategoryPage(await getDb(), { slug, subSlug, page });
}
