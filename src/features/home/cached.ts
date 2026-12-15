import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { loadHomeData } from "./queries";
import type { HomeData } from "./types";

/**
 * Cached homepage data (D-019, D-052). Called only AFTER `await connection()`,
 * so it runs at request time and is never baked into the build: `next build`
 * does not need the database. Entries live in the server's memory:
 * - fresh for 5 minutes, then refreshed in the background on the next request;
 * - imports made with the command-line tool appear within about 5 minutes
 *   (a CLI cannot reach the server's cache). Phase 8 admin writes will call
 *   updateTag("home") for immediate updates.
 * Expired items and relative times are handled at request time, so a cached
 * entry never shows an expired offer or a stale "2 hours ago".
 */
export async function getCachedHomeData(): Promise<HomeData> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("home");
  return loadHomeData(await getDb());
}
