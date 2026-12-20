import "server-only";
import type { Db } from "mongodb";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { col } from "@/lib/db/collections";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";

/**
 * Homepage rules (P3-3, D-044, Q-5), stored as settings._id = "homepage".
 * Configurable by the owner now (npm run data:home-settings) and by the
 * admin UI in Phase 8. A missing or invalid document falls back to the
 * approved defaults, so a bad edit can never break the homepage.
 */
export const HOMEPAGE_SETTINGS_KEY = "homepage";

/**
 * Homepage sections the admin may hide (Phase 8D, D-080). Hiding only removes
 * a section that would otherwise show; it never makes an empty section appear.
 */
export const HOME_SECTION_KEYS = [
  "chips",
  "activity",
  "stats",
  "popularStores",
  "bestCoupons",
  "categories",
  "hottestPicks",
  "latestDeals",
  "reviews",
  "howWeVerify",
  "guides",
  "azDirectory",
] as const;
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];
export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  chips: "Popular store links in the hero",
  activity: "Recent activity panel",
  stats: "Statistics band",
  popularStores: "Popular verified stores",
  bestCoupons: "Today's best coupons",
  categories: "Stores by category",
  hottestPicks: "Today's hottest picks",
  latestDeals: "Latest deals (with its sidebar)",
  reviews: "Reviews",
  howWeVerify: "How we verify",
  guides: "Shopping guides",
  azDirectory: "Browse stores A–Z",
};

export const BANNER_ALT_MAX = 200;
/** An internal path only: no other site, no scheme, no query string. */
export const BANNER_HREF_PATTERN = /^\/(?:[a-z0-9-]+\/)*$/;

/** Optional promotional banner: a published media-library image (kind "banner"). */
export const homepageBannerSchema = z
  .object({
    mediaId: z.instanceof(ObjectId),
    alt: z.string().trim().min(1).max(BANNER_ALT_MAX),
    href: z.string().max(200).regex(BANNER_HREF_PATTERN).optional(),
    active: z.boolean(),
    startsAt: z.date().optional(),
    endsAt: z.date().optional(),
  })
  .strict()
  .refine((b) => !b.startsAt || !b.endsAt || b.startsAt < b.endsAt, "the banner must start before it ends");
export type HomepageBanner = z.infer<typeof homepageBannerSchema>;

export const RANKING_GROUPS = ["percent", "fixed", "free_shipping", "bogo", "other"] as const;
export type RankingGroup = (typeof RANKING_GROUPS)[number];

const count = (max: number) => z.number().int().min(1).max(max);
const weight = z.number().min(0).max(1);

export const homepageSettingsSchema = z
  .object({
    /** Minimum qualifying records before a section appears (owner defaults, D-044). */
    thresholds: z
      .object({
        activityEvents: count(50),
        popularStores: count(50),
        bestCoupons: count(50),
        categoryStores: count(50),
        categories: count(50),
        hottestPicks: count(50),
        latestDeals: count(50),
        guides: count(50),
        reviews: count(50),
      })
      .strict(),
    /** Maximum items shown per section. */
    limits: z
      .object({
        heroChips: count(12),
        activity: count(10),
        popularStores: count(12),
        bestCoupons: count(12),
        categoryTabs: count(12),
        categoryStores: count(12),
        hottestPicks: count(16),
        latestDeals: count(20),
        featuredMerchants: count(10),
        reviews: count(12),
      })
      .strict(),
    /** Recent-activity window in days. */
    activityWindowDays: z.number().int().min(1).max(90),
    ranking: z
      .object({
        /** Admin-pinned offers, shown first in this order (offer IDs). */
        pinnedOfferIds: z.array(z.string().regex(PUBLIC_ID_PATTERN)).max(3),
        /**
         * Round-robin order of offer groups. Values are compared ONLY within a
         * group (percent with percent, dollars with dollars), never across groups.
         */
        groupOrder: z
          .array(z.enum(RANKING_GROUPS))
          .length(RANKING_GROUPS.length)
          .refine((g) => new Set(g).size === g.length, "each group exactly once"),
        weights: z.object({ value: weight, recency: weight, restrictions: weight, featured: weight }).strict(),
      })
      .strict(),
    /** Added in Phase 8D; optional so documents saved before it stay valid. */
    hiddenSections: z
      .array(z.enum(HOME_SECTION_KEYS))
      .max(HOME_SECTION_KEYS.length)
      .refine((h) => new Set(h).size === h.length, "each section once")
      .optional(),
    banner: homepageBannerSchema.optional(),
  })
  .strict();

export type HomepageSettings = z.infer<typeof homepageSettingsSchema>;

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  thresholds: {
    activityEvents: 1,
    popularStores: 4,
    bestCoupons: 3,
    categoryStores: 2, // owner decision 2026-12-15 (D-059); was 4 (D-044)
    categories: 1,
    hottestPicks: 3,
    latestDeals: 3,
    guides: 1,
    reviews: 3,
  },
  limits: {
    heroChips: 8,
    activity: 5,
    popularStores: 8,
    bestCoupons: 6,
    categoryTabs: 8,
    categoryStores: 8,
    hottestPicks: 12,
    latestDeals: 10,
    featuredMerchants: 5,
    reviews: 10,
  },
  activityWindowDays: 30,
  ranking: {
    pinnedOfferIds: [],
    groupOrder: ["percent", "fixed", "free_shipping", "bogo", "other"],
    weights: { value: 0.5, recency: 0.3, restrictions: 0.15, featured: 0.05 },
  },
};

export async function getHomepageSettings(db: Db): Promise<HomepageSettings> {
  return (await getHomepageSettingsDoc(db)).settings;
}

/** The settings and the version they were saved at (for the admin's version check). */
export async function getHomepageSettingsDoc(db: Db): Promise<{ settings: HomepageSettings; updatedAt: Date | null; valid: boolean }> {
  const doc = await col(db, "settings").findOne({ _id: HOMEPAGE_SETTINGS_KEY });
  const parsed = homepageSettingsSchema.safeParse(doc?.value);
  return {
    settings: parsed.success ? parsed.data : structuredClone(DEFAULT_HOMEPAGE_SETTINGS),
    updatedAt: doc?.updatedAt ?? null,
    valid: !doc || parsed.success,
  };
}

/**
 * Admin save (Phase 8D): only if the document is still at the version the
 * form loaded (`expected` null = no document yet). Returns false on a conflict.
 */
export async function saveHomepageSettingsIfUnchanged(db: Db, settings: HomepageSettings, expected: Date | null, now = new Date()): Promise<boolean> {
  const value = homepageSettingsSchema.parse(settings);
  if (expected) {
    const r = await col(db, "settings").updateOne({ _id: HOMEPAGE_SETTINGS_KEY, updatedAt: expected }, { $set: { value, updatedAt: now } });
    return r.matchedCount === 1;
  }
  try {
    await col(db, "settings").insertOne({ _id: HOMEPAGE_SETTINGS_KEY, value, createdAt: now, updatedAt: now });
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}

/** Validates and saves. Callers confirm the target database and write an audit log. */
export async function saveHomepageSettings(db: Db, settings: HomepageSettings, now = new Date()): Promise<HomepageSettings> {
  const value = homepageSettingsSchema.parse(settings);
  await col(db, "settings").updateOne(
    { _id: HOMEPAGE_SETTINGS_KEY },
    { $set: { value, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true },
  );
  return value;
}
