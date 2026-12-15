import "server-only";
import type { Db } from "mongodb";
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
  const doc = await col(db, "settings").findOne({ _id: HOMEPAGE_SETTINGS_KEY });
  const parsed = homepageSettingsSchema.safeParse(doc?.value);
  return parsed.success ? parsed.data : structuredClone(DEFAULT_HOMEPAGE_SETTINGS);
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
