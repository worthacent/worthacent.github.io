import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { reviewReportsReady } from "@/lib/auth/readiness";
import { findPublishedStoreBySlug } from "@/features/stores/repository";
import { withLibraryLogos } from "@/features/media/public";
import { listApprovedReviews, ratingSummary, type PublicReview, type RatingSummary } from "./repository";

export type StoreReviewsData = {
  store: { name: string; slug: string; logoUrl?: string; domain?: string };
  summary: RatingSummary;
  reviews: PublicReview[];
  total: number;
  page: number;
  /** Phase 8C (D-079): the report button appears once review_reports exists. */
  reportable: boolean;
};

/** Approved reviews only. Moderation decisions call updateTag(`store:${slug}`). */
export async function getCachedStoreReviews(slug: string, page: number): Promise<StoreReviewsData | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("stores", "reviews", `store:${slug}`);
  const db = await getDb();
  const found = await findPublishedStoreBySlug(db, slug);
  if (!found) return null;
  const [store] = await withLibraryLogos(db, [found]);
  const [summary, list, reportable] = await Promise.all([ratingSummary(db, store._id), listApprovedReviews(db, store._id, page), reviewReportsReady(db)]);
  return {
    store: { name: store.name, slug: store.slug, ...(store.logoUrl ? { logoUrl: store.logoUrl } : {}), ...(store.domain ? { domain: store.domain } : {}) },
    summary,
    reviews: list.reviews,
    total: list.total,
    page,
    reportable,
  };
}
