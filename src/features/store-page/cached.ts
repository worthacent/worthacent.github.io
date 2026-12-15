import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { loadStorePageData } from "./queries";
import type { StorePageData } from "./types";

/**
 * Cached store page data (same policy as the homepage, D-052): called only
 * after `await connection()`, so the database is never read at build time.
 * Fresh for 5 minutes, then refreshed in the background. Offers that expire
 * inside that window are removed at request time by the view (isOfferActive),
 * and the reveal and redirect routes re-check expiry against the database.
 * Phase 8 admin writes will call updateTag(`store:${slug}`).
 */
export async function getCachedStorePage(slug: string): Promise<StorePageData | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("stores", `store:${slug}`);
  return loadStorePageData(await getDb(), slug);
}
