import type { StaticImageData } from "next/image";
import type { NavCategory, NavPreview } from "@/components/layout/types";
import type { CategoryTabData, HomeView, StoreCardData, StoreSummary } from "@/features/home/types";
import { formatShoppingDate, upcomingShoppingDates } from "@/features/holidays/calendar";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@/features/home/settings";
import { normalizeDomain } from "@/lib/text";
import research from "../../../../../data/research/merchant-candidates-import.json";
import adidas from "./_logos/adidas.svg";
import bhPhoto from "./_logos/b-h-photo.svg";
import bestBuy from "./_logos/best-buy.svg";
import chewy from "./_logos/chewy.svg";
import ebay from "./_logos/ebay.svg";
import hp from "./_logos/hp.svg";
import newBalance from "./_logos/new-balance.svg";
import nike from "./_logos/nike.svg";
import puma from "./_logos/puma.svg";
import sephora from "./_logos/sephora.svg";
import staples from "./_logos/staples.svg";
import target from "./_logos/target.svg";
import homeDepot from "./_logos/the-home-depot.svg";
import ulta from "./_logos/ulta-beauty.svg";
import underArmour from "./_logos/under-armour.svg";
import walmart from "./_logos/walmart.svg";
import wayfair from "./_logos/wayfair.svg";

/**
 * REAL REFERENCE DATA FOR THE DEVELOPMENT-ONLY PREVIEW (D-055).
 *
 * - Merchants and categories come from data/research/merchant-candidates-import.json,
 *   the same file prepared for the import tool (single source). Etsy is held
 *   (docs/MERCHANT_AFFILIATE_RESEARCH.md) and is not in that file.
 * - Holidays come from features/holidays/calendar.ts (computed dates).
 * - NO offers, coupon counts, verification, activity, reviews, ratings, prices or
 *   partnership claims: none exist for these merchants. Store cards show the
 *   factual profile (domain and description) instead.
 * - Logos: only files whose individual licence was checked
 *   (docs/IMAGE_ASSET_REGISTER.md). They live in this dev-only folder, so the
 *   production build neither contains nor serves them.
 */
type ResearchStore = (typeof research.stores)[number];
type ResearchCategory = (typeof research.categories)[number];

const LOGOS: Record<string, StaticImageData | string> = {
  nike,
  adidas,
  puma,
  "under-armour": underArmour,
  "new-balance": newBalance,
  walmart,
  target,
  ebay,
  "best-buy": bestBuy,
  hp,
  "bh-photo": bhPhoto,
  sephora,
  "ulta-beauty": ulta,
  wayfair,
  "the-home-depot": homeDepot,
  chewy,
  staples,
};

/**
 * Logos that stay legible at chip size (22px) because they are symbols, not
 * wordmarks. Wordmark logos appear only on the 44px store cards; chips keep
 * the name alone, which is always shown anyway.
 */
const SYMBOL_LOGOS = new Set(["nike", "adidas", "under-armour", "walmart", "target", "hp", "the-home-depot"]);

/** Next.js gives a static image object; other bundlers (the test runner) give the URL string. */
const logoSrc = (logo: StaticImageData | string | undefined) => (typeof logo === "string" ? logo : logo?.src);

/** Store slugs whose logo is shown in this preview (for tests and the register). */
export const REFERENCE_LOGO_SLUGS = Object.keys(LOGOS);

export type ReferenceStore = StoreSummary & { description: string; categoryRefs: string[] };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

export const REFERENCE_STORES: ReferenceStore[] = research.stores
  .map((s: ResearchStore) => ({
    id: `ref-${s.slug}`,
    name: s.name,
    slug: s.slug,
    domain: normalizeDomain(s.website_url),
    logoUrl: logoSrc(LOGOS[s.slug]),
    description: s.description,
    categoryRefs: s.category_slugs.split("|").filter(Boolean),
  }))
  .sort(byName);

const topCategories = research.categories.filter((c: ResearchCategory) => !c.parent_slug).sort((a, b) => Number(a.order) - Number(b.order));
const childrenOf = (slug: string) =>
  research.categories.filter((c: ResearchCategory) => c.parent_slug === slug).sort((a, b) => Number(a.order) - Number(b.order));

export const REFERENCE_CATEGORIES: NavCategory[] = topCategories.map((c) => ({
  name: c.name,
  slug: c.slug,
  children: childrenOf(c.slug).map((k) => ({ name: k.name, slug: k.slug })),
}));

/** Header and footer data: real merchants, real categories, upcoming US holidays and shopping days. */
export function referenceNav(now: Date): NavPreview {
  return {
    stores: REFERENCE_STORES.map((s) => ({ name: s.name, slug: s.slug, domain: s.domain ?? null })),
    categories: REFERENCE_CATEGORIES,
    holidays: upcomingShoppingDates(now, 8).map((h) => ({ name: h.name, slug: h.slug, when: formatShoppingDate(h.date, now) })),
  };
}

const card = (s: ReferenceStore, logos: boolean): StoreCardData => ({
  id: s.id,
  name: s.name,
  slug: s.slug,
  domain: s.domain,
  logoUrl: logos ? s.logoUrl : undefined,
  // No offer data exists: the card shows the profile instead of these figures.
  activeCoupons: 0,
  verifiedCoupons: 0,
  featured: false,
  profile: { description: s.description },
});

/**
 * The homepage view for this preview. It is built directly, NOT through
 * selectHomeView(): production rules would hide every offer-based section,
 * because these merchants have no offers. Sections that need offers,
 * verification, statistics, activity or reviews stay hidden (null).
 *
 * Category tabs follow the production rules for stores without offers
 * (features/home/queries.ts loadCategories, D-058/D-059): admin category order,
 * stores by name, the default minimum and maximum per tab.
 * `logos: false` shows what production shows today: initials only (D-059).
 */
export function referenceView({ logos = true }: { logos?: boolean } = {}): HomeView {
  const { thresholds, limits } = DEFAULT_HOMEPAGE_SETTINGS;
  const categories: CategoryTabData[] = REFERENCE_CATEGORIES.map((c) => ({
    id: `ref-cat-${c.slug}`,
    name: c.name,
    slug: c.slug,
    // As in production, a store linked only to a subcategory ("parent/child") also belongs to the parent tab.
    stores: REFERENCE_STORES.filter((s) => s.categoryRefs.some((r) => r === c.slug || r.startsWith(`${c.slug}/`)))
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
      .slice(0, limits.categoryStores)
      .map((s) => card(s, logos)),
  }))
    .filter((c) => c.stores.length >= thresholds.categoryStores)
    .slice(0, limits.categoryTabs);
  return {
    chips: REFERENCE_STORES.map(({ id, name, slug, domain, logoUrl }) => ({ id, name, slug, domain, logoUrl: logos && SYMBOL_LOGOS.has(slug) ? logoUrl : undefined })),
    activity: null,
    stats: null,
    popularStores: null,
    bestCoupons: null,
    categories,
    hottestPicks: null,
    latestDeals: null,
    reviews: null,
    howWeVerify: null,
    guides: null,
    azDirectory: true,
  };
}
