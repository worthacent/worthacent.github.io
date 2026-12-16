import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import type { Audience } from "@/features/occasions/model";
import type { DealFilters } from "./filters";
import { loadAudiencePage, loadDealPage, loadDealsDirectory, loadHolidayDirectory, loadHolidayPage } from "./queries";
import type { AudiencePageData, DealPageData, DealsDirectoryData, HolidayDirectoryData, HolidayPageData } from "./types";

/**
 * Cached deal and holiday data, same policy as the directories (D-052, D-066):
 * called only after `await connection()`; fresh for 5 minutes, then refreshed
 * in the background. Every input is validated first (fixed filter values,
 * slugs, bounded pages), so the number of cache entries is bounded.
 */
const LIFE = { stale: 60, revalidate: 300, expire: 3600 } as const;

export async function getCachedDealsDirectory(filters: DealFilters): Promise<DealsDirectoryData | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("deals", "stores", "categories");
  return loadDealsDirectory(await getDb(), filters);
}

export async function getCachedDealPage(slug: string): Promise<DealPageData | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("deals", "coupons", "stores", `deal:${slug}`);
  return loadDealPage(await getDb(), slug);
}

export async function getCachedHolidayDirectory(): Promise<HolidayDirectoryData> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("deals", "coupons", "holidays");
  return loadHolidayDirectory(await getDb());
}

export async function getCachedHolidayPage(slug: string): Promise<HolidayPageData | null> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("deals", "coupons", "stores", "holidays", `holiday:${slug}`);
  return loadHolidayPage(await getDb(), slug);
}

export async function getCachedAudiencePage(audience: Audience): Promise<AudiencePageData> {
  "use cache";
  cacheLife(LIFE);
  cacheTag("deals", "coupons", "stores", `audience:${audience}`);
  return loadAudiencePage(await getDb(), audience);
}
