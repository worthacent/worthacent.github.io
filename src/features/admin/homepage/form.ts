import "server-only";
import { ObjectId } from "mongodb";
import {
  BANNER_ALT_MAX,
  BANNER_HREF_PATTERN,
  DEFAULT_HOMEPAGE_SETTINGS,
  HOME_SECTION_KEYS,
  RANKING_GROUPS,
  homepageSettingsSchema,
  type HomeSectionKey,
  type HomepageSettings,
  type RankingGroup,
} from "@/features/home/settings";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";
import { dateToLocalInput, localInputToDate } from "@/lib/time/zoned";

/**
 * The homepage settings form (Phase 8D, D-080): field names, the values a
 * form starts from, and parsing back into validated settings. The schema in
 * features/home/settings.ts is the single source of the limits.
 */

type Thresholds = HomepageSettings["thresholds"];
type Limits = HomepageSettings["limits"];
type Weights = HomepageSettings["ranking"]["weights"];

export const THRESHOLD_KEYS = Object.keys(DEFAULT_HOMEPAGE_SETTINGS.thresholds) as (keyof Thresholds)[];
export const LIMIT_KEYS = Object.keys(DEFAULT_HOMEPAGE_SETTINGS.limits) as (keyof Limits)[];
export const WEIGHT_KEYS = Object.keys(DEFAULT_HOMEPAGE_SETTINGS.ranking.weights) as (keyof Weights)[];

/** The largest value each count accepts (mirrors the schema). */
export const THRESHOLD_MAX = 50;
export const LIMIT_MAX: Record<keyof Limits, number> = {
  heroChips: 12,
  activity: 10,
  popularStores: 12,
  bestCoupons: 12,
  categoryTabs: 12,
  categoryStores: 12,
  hottestPicks: 16,
  latestDeals: 20,
  featuredMerchants: 10,
  reviews: 12,
};

export const THRESHOLD_LABELS: Record<keyof Thresholds, string> = {
  activityEvents: "Recent activity: events needed",
  popularStores: "Popular stores: stores needed",
  bestCoupons: "Today's best coupons: coupons needed",
  categoryStores: "Stores by category: stores needed per category",
  categories: "Stores by category: categories needed",
  hottestPicks: "Today's hottest picks: deals needed",
  latestDeals: "Latest deals: deals needed",
  guides: "Shopping guides: guides needed",
  reviews: "Reviews: reviews needed",
};
export const LIMIT_LABELS: Record<keyof Limits, string> = {
  heroChips: "Hero store links",
  activity: "Recent activity items",
  popularStores: "Popular stores",
  bestCoupons: "Today's best coupons",
  categoryTabs: "Category tabs",
  categoryStores: "Stores per category",
  hottestPicks: "Today's hottest picks",
  latestDeals: "Latest deals",
  featuredMerchants: "Featured merchants (sidebar)",
  reviews: "Reviews",
};
export const WEIGHT_LABELS: Record<keyof Weights, string> = {
  value: "Value of the offer",
  recency: "How recently it was verified",
  restrictions: "Fewer restrictions",
  featured: "Marked as featured",
};
export const GROUP_LABELS: Record<RankingGroup, string> = {
  percent: "Percent off",
  fixed: "Dollars off",
  free_shipping: "Free shipping",
  bogo: "Buy one, get one",
  other: "Other offers",
};

export const MAX_PINNED = 3;

const threshold = (k: string) => `threshold_${k}`;
const limit = (k: string) => `limit_${k}`;
const weight = (k: string) => `weight_${k}`;
const group = (i: number) => `group_${i + 1}`;

/** Every field the form posts and echoes back after an error. */
export const HOMEPAGE_FIELDS = [
  "updated_at",
  ...THRESHOLD_KEYS.map(threshold),
  ...LIMIT_KEYS.map(limit),
  ...WEIGHT_KEYS.map(weight),
  ...RANKING_GROUPS.map((_, i) => group(i)),
  "activity_window_days",
  "pinned_offers",
  "hidden_sections",
  "banner_media",
  "banner_alt",
  "banner_href",
  "banner_active",
  "banner_starts_at",
  "banner_ends_at",
] as const;
export const HOMEPAGE_CHECKBOXES = ["hidden_sections"] as const;

export type FormValues = Record<string, string | string[]>;

/** The form's starting values. `bannerPublicId` is the banner image's public id, if any. */
export function homepageFormValues(s: HomepageSettings, updatedAt: Date | null, bannerPublicId: string | null): FormValues {
  const v: FormValues = { updated_at: updatedAt ? updatedAt.toISOString() : "" };
  for (const k of THRESHOLD_KEYS) v[threshold(k)] = String(s.thresholds[k]);
  for (const k of LIMIT_KEYS) v[limit(k)] = String(s.limits[k]);
  for (const k of WEIGHT_KEYS) v[weight(k)] = String(s.ranking.weights[k]);
  s.ranking.groupOrder.forEach((g, i) => (v[group(i)] = g));
  v.activity_window_days = String(s.activityWindowDays);
  v.pinned_offers = s.ranking.pinnedOfferIds.join("\n");
  v.hidden_sections = [...(s.hiddenSections ?? [])];
  v.banner_media = bannerPublicId ?? "";
  v.banner_alt = s.banner?.alt ?? "";
  v.banner_href = s.banner?.href ?? "";
  v.banner_active = s.banner?.active ? "true" : "";
  v.banner_starts_at = s.banner?.startsAt ? dateToLocalInput(s.banner.startsAt) : "";
  v.banner_ends_at = s.banner?.endsAt ? dateToLocalInput(s.banner.endsAt) : "";
  return v;
}

const str = (fd: FormData, k: string) => {
  const x = fd.get(k);
  return typeof x === "string" ? x.trim() : "";
};

function int(fd: FormData, key: string, min: number, max: number, label: string, errors: Record<string, string>): number {
  const raw = str(fd, key);
  const n = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) errors[key] = `${label}: enter a whole number from ${min} to ${max}.`;
  return n;
}

export type ParsedHomepage = {
  settings: Omit<HomepageSettings, "banner">;
  pinned: string[];
  /** The banner as typed; `mediaPublicId` is resolved to the library item by the action. */
  banner: { mediaPublicId: string; alt: string; href?: string; active: boolean; startsAt?: Date; endsAt?: Date } | null;
};

/**
 * Form → settings (without the banner's media id, which needs the database).
 * Field errors use the form's field names.
 */
export function parseHomepageForm(fd: FormData): { ok: true; value: ParsedHomepage } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const thresholds = {} as Thresholds;
  for (const k of THRESHOLD_KEYS) thresholds[k] = int(fd, threshold(k), 1, THRESHOLD_MAX, THRESHOLD_LABELS[k], errors);
  const limits = {} as Limits;
  for (const k of LIMIT_KEYS) limits[k] = int(fd, limit(k), 1, LIMIT_MAX[k], LIMIT_LABELS[k], errors);
  const activityWindowDays = int(fd, "activity_window_days", 1, 90, "Recent activity window", errors);

  const weights = {} as Weights;
  for (const k of WEIGHT_KEYS) {
    const raw = str(fd, weight(k));
    const n = /^(?:0(?:\.\d{1,2})?|1(?:\.0{1,2})?|\.\d{1,2})$/.test(raw) ? Number(raw) : NaN;
    if (Number.isNaN(n)) errors[weight(k)] = `${WEIGHT_LABELS[k]}: enter a number from 0 to 1 (up to two decimals).`;
    weights[k] = n;
  }

  const groupOrder = RANKING_GROUPS.map((_, i) => str(fd, group(i)) as RankingGroup);
  if (groupOrder.some((g) => !(RANKING_GROUPS as readonly string[]).includes(g)) || new Set(groupOrder).size !== RANKING_GROUPS.length) {
    errors[group(0)] = "Use each offer group exactly once.";
  }

  const pinned = str(fd, "pinned_offers")
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (pinned.length > MAX_PINNED) errors.pinned_offers = `Pin at most ${MAX_PINNED} coupons.`;
  else if (pinned.some((p) => !PUBLIC_ID_PATTERN.test(p))) errors.pinned_offers = "Enter coupon IDs as shown in the coupon list (12 characters each).";
  else if (new Set(pinned).size !== pinned.length) errors.pinned_offers = "Each coupon can be pinned once.";

  const hidden = fd.getAll("hidden_sections").map(String);
  if (hidden.some((h) => !(HOME_SECTION_KEYS as readonly string[]).includes(h))) errors.hidden_sections = "Choose sections from the list.";

  let banner: ParsedHomepage["banner"] = null;
  const mediaPublicId = str(fd, "banner_media");
  const alt = str(fd, "banner_alt").replace(/\s+/g, " ");
  const href = str(fd, "banner_href");
  const active = fd.get("banner_active") === "true";
  const startsRaw = str(fd, "banner_starts_at");
  const endsRaw = str(fd, "banner_ends_at");
  if (mediaPublicId) {
    if (!PUBLIC_ID_PATTERN.test(mediaPublicId)) errors.banner_media = "Choose a banner image from the list.";
    if (!alt || alt.length > BANNER_ALT_MAX) errors.banner_alt = `Describe what the banner says or shows (up to ${BANNER_ALT_MAX} characters).`;
    if (href && (href.length > 200 || !BANNER_HREF_PATTERN.test(href))) {
      errors.banner_href = "Use a page of this site, such as /deals/ (lowercase, starting and ending with /). Links to other sites are not allowed.";
    }
    const startsAt = startsRaw ? localInputToDate(startsRaw) : undefined;
    const endsAt = endsRaw ? localInputToDate(endsRaw) : undefined;
    if (startsAt === null) errors.banner_starts_at = "Enter a valid date and time.";
    if (endsAt === null) errors.banner_ends_at = "Enter a valid date and time.";
    if (startsAt && endsAt && startsAt >= endsAt) errors.banner_ends_at = "The banner must end after it starts.";
    banner = { mediaPublicId, alt, ...(href ? { href } : {}), active, ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}) };
  } else if (active) {
    errors.banner_media = "Choose a banner image, or switch the banner off.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const settings = {
    thresholds,
    limits,
    activityWindowDays,
    ranking: { pinnedOfferIds: pinned, groupOrder, weights },
    ...(hidden.length ? { hiddenSections: hidden as HomeSectionKey[] } : {}),
  };
  // Final check against the stored schema (a placeholder id stands in for the banner image).
  const check = homepageSettingsSchema.safeParse({ ...settings, ...(banner ? { banner: toStoredBanner(banner, new ObjectId()) } : {}) });
  if (!check.success) return { ok: false, errors: { form: "Some values are outside the allowed ranges." } };
  return { ok: true, value: { settings, pinned, banner } };
}

export function toStoredBanner(b: NonNullable<ParsedHomepage["banner"]>, mediaId: ObjectId): NonNullable<HomepageSettings["banner"]> {
  return {
    mediaId,
    alt: b.alt,
    ...(b.href ? { href: b.href } : {}),
    active: b.active,
    ...(b.startsAt ? { startsAt: b.startsAt } : {}),
    ...(b.endsAt ? { endsAt: b.endsAt } : {}),
  };
}

/** Settings as plain values for an audit entry (ids and dates as strings). */
export function auditSettings(s: HomepageSettings): Record<string, unknown> {
  return {
    thresholds: s.thresholds,
    limits: s.limits,
    activityWindowDays: s.activityWindowDays,
    ranking: s.ranking,
    hiddenSections: s.hiddenSections ?? [],
    banner: s.banner
      ? { ...s.banner, mediaId: s.banner.mediaId.toHexString(), startsAt: s.banner.startsAt?.toISOString(), endsAt: s.banner.endsAt?.toISOString() }
      : null,
  };
}
