import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { listPublishedCategoryTree } from "@/features/categories/repository";
import { listFeaturedPublishedStores } from "@/features/stores/repository";

export type FooterLinks = { stores: { name: string; slug: string }[]; categories: { name: string; slug: string }[] };

/**
 * Footer "Popular stores" and top categories from published records (D-058).
 * Called only after `await connection()` (request time, never in the build),
 * cached like the homepage data and tagged "home" for the same refresh.
 */
export async function getCachedFooterLinks(): Promise<FooterLinks> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("home");
  const db = await getDb();
  const [stores, tree] = await Promise.all([listFeaturedPublishedStores(db, 5), listPublishedCategoryTree(db, { limit: 5, childLimit: 0 })]);
  return { stores, categories: tree.map(({ name, slug }) => ({ name, slug })) };
}
