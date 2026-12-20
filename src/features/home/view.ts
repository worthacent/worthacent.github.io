/**
 * Which homepage sections are shown (P3-2, P3-3, D-044). Pure: the production
 * page and the development preview call the same function, so the preview
 * shows exactly what production would show for the same data.
 *
 * Rules:
 * - A section appears only when it has at least its threshold of qualifying
 *   records. No empty sections, no placeholders, no blank space.
 * - Items that expired since the data was cached are removed at request time.
 * - Statistics show only accurate nonzero metrics.
 */
import type { CouponCardData, DealCardData, HomeData, HomeView } from "./types";

export type ViewOptions = {
  now: Date;
  /** Owner approved the "How We Verify" wording (P3-5). */
  howWeVerifyApproved: boolean;
  /** The A–Z directory pages exist (Phase 5) or the preview shows planned routes. */
  azDirectoryAvailable: boolean;
};

const live = (expiresAt: string | undefined, now: number) => !expiresAt || Date.parse(expiresAt) > now;

export function selectHomeView(data: HomeData, opts: ViewOptions): HomeView {
  const t = data.thresholds;
  const now = opts.now.getTime();
  const atLeast = <T>(items: T[], min: number): T[] | null => (items.length >= Math.max(1, min) ? items : null);

  const coupons: CouponCardData[] = data.bestCoupons.filter((c) => live(c.expiresAt, now));
  const liveDeal = (d: DealCardData) => live(d.expiresAt, now);

  const categories = data.categories.filter((c) => c.stores.length >= Math.max(1, t.categoryStores));
  const feed = data.latestDeals.filter(liveDeal);
  const featuredMerchants = atLeast(data.featuredMerchants, 1);
  const trendingDeals = atLeast(data.trendingDeals.filter(liveDeal), 1);
  const guides = atLeast(data.guides, t.guides);
  const latest = atLeast(feed, t.latestDeals);

  const tiles = data.stats.filter((s) => Number.isInteger(s.value) && s.value > 0);
  const hidden = new Set(data.hiddenSections ?? []);
  const b = data.banner;
  const bannerOn = b && (!b.startsAt || Date.parse(b.startsAt) <= now) && (!b.endsAt || Date.parse(b.endsAt) > now);

  const view: HomeView = {
    chips: atLeast(data.chips, 1),
    activity: atLeast(data.activity, t.activityEvents),
    stats: tiles.length ? { tiles, asOf: data.generatedAt } : null,
    popularStores: atLeast(data.popularStores, t.popularStores),
    bestCoupons: atLeast(coupons, t.bestCoupons),
    categories: categories.length >= Math.max(1, t.categories) ? categories : null,
    hottestPicks: atLeast(data.hottestPicks.filter(liveDeal), t.hottestPicks),
    latestDeals: latest ? { feed: latest, featuredMerchants, trendingDeals, guides } : null,
    reviews: atLeast(data.reviews, t.reviews),
    howWeVerify: opts.howWeVerifyApproved ? { staleAfterDays: data.staleAfterDays, recheckFailedVoteThreshold: data.recheckFailedVoteThreshold } : null,
    guides,
    azDirectory: opts.azDirectoryAvailable,
    banner: bannerOn ? { src: b.src, alt: b.alt, width: b.width, height: b.height, ...(b.href ? { href: b.href } : {}) } : null,
  };
  // Sections the admin hid (Phase 8D). Hiding never makes anything appear.
  for (const key of hidden) {
    if (key === "azDirectory") view.azDirectory = false;
    else if (key in view && key !== "banner") (view as Record<string, unknown>)[key] = null;
  }
  return view;
}
