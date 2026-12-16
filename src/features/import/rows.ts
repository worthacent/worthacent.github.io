/**
 * Import row definitions (D-045). One documented column list per entity drives
 * validation, the blank CSV templates and docs/IMPORT_GUIDE.md.
 * Rows arrive as strings (CSV) or JSON values; both are normalized to strings
 * first, so CSV and JSON follow exactly the same rules.
 *
 * What the tool never accepts: verification records, reviews, votes, coupon
 * verification status (imported coupons start "Not verified yet"), discount
 * percentages for deals (always computed from the two prices), ratings or any
 * statistic.
 */
import { isApprovedImageUrl } from "@/config/images";
import { isSafeDestinationUrl } from "@/lib/security/url";
import { isValidSlug, slugify } from "@/lib/text";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";
import { OFFER_TYPES } from "@/features/coupons/model";
import { AUDIENCES, isOccasionSlug, MAX_OCCASIONS, type Audience } from "@/features/occasions/model";

export const IMPORT_ENTITIES = ["categories", "stores", "coupons", "deals"] as const;
export type ImportEntity = (typeof IMPORT_ENTITIES)[number];

/** Never importable, with the reason shown to the user. */
export const REFUSED_ENTITIES: Record<string, string> = {
  reviews: "Reviews come only from shoppers through the review form (Phase 7). They are never imported.",
  verifications: "Verification records come only from real checks. They are never imported.",
  coupon_verifications: "Verification records come only from real checks. They are never imported.",
  votes: "Shopper feedback is never imported.",
  coupon_votes: "Shopper feedback is never imported.",
  statistics: "Statistics are computed from records. They are never imported.",
};

export type Column = { name: string; required: boolean; description: string };

export const IMPORT_STATUSES = ["published", "draft", "disabled"] as const;

export const COLUMNS: Record<ImportEntity, Column[]> = {
  categories: [
    { name: "name", required: true, description: "Category name, up to 80 characters." },
    { name: "slug", required: false, description: "URL slug (lowercase-hyphenated). Generated from the name when empty." },
    { name: "parent_slug", required: false, description: "Slug of the top-level parent, for a subcategory. Two levels only." },
    { name: "order", required: false, description: "Sort order, 0 to 10000 (default 0). Lower comes first." },
    { name: "status", required: true, description: "published, draft or disabled." },
    { name: "description", required: false, description: "Up to 2000 characters." },
    { name: "icon", required: false, description: "Icon key from the design system (optional)." },
  ],
  stores: [
    { name: "name", required: true, description: "Merchant name, up to 120 characters." },
    { name: "slug", required: false, description: "URL slug. Generated from the name when empty." },
    { name: "website_url", required: true, description: "Merchant website, https only, no credentials." },
    { name: "status", required: true, description: "published, draft or disabled." },
    { name: "aliases", required: false, description: "Other names, separated by |, e.g. Brand Co|Brand." },
    { name: "category_slugs", required: false, description: "Categories, separated by |. A subcategory is written parent/child." },
    { name: "description", required: false, description: "Up to 5000 characters." },
    { name: "featured_on_home", required: false, description: "true or false (default false). Featured stores lead the homepage store lists." },
    { name: "featured_order", required: false, description: "Order among featured stores, 0 to 10000." },
    { name: "logo_url", required: false, description: "https logo URL on an APPROVED image host only (config/images.ts). Empty means initials." },
  ],
  coupons: [
    { name: "offer_id", required: false, description: "Existing 12-character offer ID. Only with --update, to change an existing coupon." },
    { name: "store_slug", required: true, description: "Slug of an existing store or of a store in the same import." },
    { name: "title", required: true, description: "Offer title, up to 100 characters." },
    { name: "offer_type", required: true, description: "percent, fixed, free_shipping, bogo, free_gift, starting_price, sale or other." },
    { name: "code", required: false, description: "The coupon code. Empty for a deal without a code." },
    { name: "discount_percent", required: false, description: "Required for offer_type percent: a number above 0, up to 100." },
    { name: "discount_amount", required: false, description: "Required for offer_type fixed: dollars, e.g. 15 or 15.50." },
    { name: "currency", required: false, description: "USD (default)." },
    { name: "min_spend", required: false, description: "Minimum order in dollars, e.g. 50." },
    { name: "description", required: false, description: "Up to 2000 characters." },
    { name: "restrictions", required: false, description: "Terms and exclusions, up to 2000 characters." },
    { name: "eligibility", required: false, description: "Who can use it, e.g. New customers only." },
    { name: "products", required: false, description: "Products it applies to, up to 1000 characters." },
    { name: "applies_to", required: false, description: "storewide, specific or unknown (default unknown)." },
    { name: "stacking", required: false, description: "allowed, not_allowed or unknown (default unknown)." },
    { name: "destination_url", required: false, description: "Offer landing page, https only." },
    { name: "starts_at", required: false, description: "ISO 8601 date-time with a time zone, e.g. 2026-12-20T00:00:00-05:00." },
    { name: "expires_at", required: false, description: "ISO 8601 date-time with a time zone. Must be in the future." },
    { name: "status", required: true, description: "published, draft or disabled." },
    { name: "featured", required: false, description: "true or false (default false). Preferred for Today's Best Coupons." },
    { name: "staff_pick", required: false, description: "true or false (default false). Shows a Staff pick badge." },
    { name: "occasions", required: false, description: "Holiday or shopping-event pages it belongs on, separated by |, e.g. black-friday|cyber-monday (slugs from the holiday calendar)." },
    { name: "audiences", required: false, description: "Special discount pages it belongs on: student and/or military, separated by |. Set only when the merchant limits the offer to that group." },
  ],
  deals: [
    { name: "slug", required: false, description: "URL slug. Generated from the store and title when empty." },
    { name: "store_slug", required: true, description: "Slug of an existing store or of a store in the same import." },
    { name: "title", required: true, description: "Deal title, up to 150 characters." },
    { name: "product_name", required: true, description: "Product name, up to 200 characters." },
    { name: "destination_url", required: true, description: "Product page, https only." },
    { name: "price_original", required: false, description: "Original price in dollars, if known." },
    { name: "price_sale", required: false, description: "Current price in dollars." },
    { name: "currency", required: false, description: "USD (default)." },
    { name: "description", required: false, description: "Up to 5000 characters." },
    { name: "reasons", required: false, description: "Why it is a good deal, up to 2000 characters." },
    { name: "image_url", required: false, description: "https image URL on an APPROVED image host only. Required for Today's Hottest Picks." },
    { name: "image_alt", required: false, description: "Description of the image. Required when image_url is set." },
    { name: "labels", required: false, description: "Staff labels separated by |, e.g. Hot|Editor's pick (each up to 40 characters)." },
    { name: "category_slugs", required: false, description: "Categories, separated by |. A subcategory is written parent/child." },
    { name: "starts_at", required: false, description: "ISO 8601 date-time with a time zone." },
    { name: "expires_at", required: false, description: "ISO 8601 date-time with a time zone. Must be in the future." },
    { name: "status", required: true, description: "published, draft or disabled." },
    { name: "featured", required: false, description: "true or false (default false). Featured deals can appear in Today's Hottest Picks." },
    { name: "occasions", required: false, description: "Holiday or shopping-event pages it belongs on, separated by |, e.g. black-friday|cyber-monday (slugs from the holiday calendar)." },
    { name: "audiences", required: false, description: "Special discount pages it belongs on: student and/or military, separated by |. Set only when the merchant limits the offer to that group." },
  ],
};

/* ---------------------------- normalized rows ---------------------------- */

export type CategoryRow = { name: string; slug: string; parentSlug?: string; order: number; status: ImportStatus; description?: string; icon?: string };
export type StoreRow = {
  name: string;
  slug: string;
  websiteUrl: string;
  status: ImportStatus;
  aliases: string[];
  categoryRefs: string[];
  description?: string;
  featuredOnHome: boolean;
  featuredOrder?: number;
  logoUrl?: string;
};
export type CouponRow = {
  offerId?: string;
  storeSlug: string;
  title: string;
  offerType: (typeof OFFER_TYPES)[number];
  code?: string;
  discount?: { unit: "percent"; value: number } | { unit: "amount"; amountMinor: number; currency: "USD" };
  minSpend?: { amountMinor: number; currency: "USD" };
  description?: string;
  restrictions?: string;
  eligibility?: string;
  products?: string;
  appliesTo: "storewide" | "specific" | "unknown";
  stacking: "allowed" | "not_allowed" | "unknown";
  destinationUrl?: string;
  startsAt?: Date;
  expiresAt?: Date;
  status: ImportStatus;
  featured: boolean;
  staffPick: boolean;
  occasions: string[];
  audiences: Audience[];
};
export type DealRow = {
  slug: string;
  storeSlug: string;
  title: string;
  productName: string;
  destinationUrl: string;
  price?: { originalMinor?: number; saleMinor?: number; currency: "USD" };
  description?: string;
  reasons?: string;
  image?: { url: string; alt: string };
  labels: string[];
  categoryRefs: string[];
  startsAt?: Date;
  expiresAt?: Date;
  status: ImportStatus;
  featured: boolean;
  occasions: string[];
  audiences: Audience[];
};
export type ImportStatus = (typeof IMPORT_STATUSES)[number];
export type RowFor<E extends ImportEntity> = E extends "categories" ? CategoryRow : E extends "stores" ? StoreRow : E extends "coupons" ? CouponRow : DealRow;

export type FieldError = { field: string; message: string };
export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: FieldError[] };

/* ------------------------------ field readers ----------------------------- */

class Reader {
  errors: FieldError[] = [];
  constructor(private readonly v: Record<string, string>) {}

  raw(field: string): string {
    return (this.v[field] ?? "").trim();
  }
  required(field: string, max: number): string {
    const s = this.raw(field);
    if (!s) this.errors.push({ field, message: "is required" });
    else if (s.length > max) this.errors.push({ field, message: `must be at most ${max} characters` });
    return s;
  }
  optional(field: string, max: number): string | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    if (s.length > max) this.errors.push({ field, message: `must be at most ${max} characters` });
    return s;
  }
  oneOf<T extends string>(field: string, values: readonly T[], fallback?: T): T {
    const s = this.raw(field).toLowerCase();
    if (!s && fallback !== undefined) return fallback;
    if (!(values as readonly string[]).includes(s)) this.errors.push({ field, message: `must be one of: ${values.join(", ")}` });
    return s as T;
  }
  bool(field: string): boolean {
    const s = this.raw(field).toLowerCase();
    if (!s) return false;
    if (["true", "yes", "1"].includes(s)) return true;
    if (["false", "no", "0"].includes(s)) return false;
    this.errors.push({ field, message: "must be true or false" });
    return false;
  }
  int(field: string, min: number, max: number): number | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    if (!/^-?\d+$/.test(s) || Number(s) < min || Number(s) > max) {
      this.errors.push({ field, message: `must be a whole number from ${min} to ${max}` });
      return undefined;
    }
    return Number(s);
  }
  /** Dollars ("15", "15.5", "15.50") to integer cents. No floating-point arithmetic. */
  dollars(field: string): number | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) {
      this.errors.push({ field, message: "must be an amount in dollars, e.g. 15 or 15.50 (no $ sign)" });
      return undefined;
    }
    return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  }
  percent(field: string): number | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    const n = Number(s);
    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(s) || n <= 0 || n > 100) {
      this.errors.push({ field, message: "must be a number above 0 and up to 100" });
      return undefined;
    }
    return n;
  }
  url(field: string, required: boolean): string | undefined {
    const s = this.raw(field);
    if (!s) {
      if (required) this.errors.push({ field, message: "is required" });
      return undefined;
    }
    if (!isSafeDestinationUrl(s)) this.errors.push({ field, message: "must be a public https URL without credentials" });
    return s;
  }
  imageUrl(field: string): string | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    if (!isApprovedImageUrl(s)) {
      this.errors.push({ field, message: "host is not on the approved image host list (P3-6). Leave it empty or ask for the host to be approved" });
    }
    return s;
  }
  dateTime(field: string): Date | undefined {
    const s = this.raw(field);
    if (!s) return undefined;
    const ok = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(s);
    const d = new Date(s);
    if (!ok || Number.isNaN(d.getTime())) {
      this.errors.push({ field, message: "must be an ISO 8601 date-time with a time zone, e.g. 2026-12-31T23:59:59-05:00" });
      return undefined;
    }
    return d;
  }
  list(field: string, maxItems: number, maxLength: number): string[] {
    const s = this.raw(field);
    if (!s) return [];
    const items = s.split("|").map((x) => x.trim()).filter(Boolean);
    if (items.length > maxItems) this.errors.push({ field, message: `at most ${maxItems} values` });
    if (items.some((x) => x.length > maxLength)) this.errors.push({ field, message: `each value at most ${maxLength} characters` });
    return items;
  }
  slug(field: string, fallbackFrom: string): string {
    const s = this.raw(field) || slugify(fallbackFrom);
    if (!isValidSlug(s)) this.errors.push({ field, message: "must be a lowercase-hyphenated slug (a-z, 0-9, -)" });
    return s;
  }
  currency(field: string): "USD" {
    const s = this.raw(field).toUpperCase();
    if (s && s !== "USD") this.errors.push({ field, message: "only USD is supported" });
    return "USD";
  }
  occasions(field: string): string[] {
    const items = this.list(field, MAX_OCCASIONS, 40);
    for (const x of items) if (!isOccasionSlug(x)) this.errors.push({ field, message: `"${x}" is not a holiday calendar slug` });
    return [...new Set(items)];
  }
  audiences(field: string): Audience[] {
    const items = this.list(field, AUDIENCES.length, 20);
    for (const x of items) if (!(AUDIENCES as readonly string[]).includes(x)) this.errors.push({ field, message: `"${x}" must be student or military` });
    return [...new Set(items)].filter((x): x is Audience => (AUDIENCES as readonly string[]).includes(x));
  }
  categoryRefs(field: string): string[] {
    const refs = this.list(field, 20, 201);
    for (const r of refs) {
      const parts = r.split("/");
      if (parts.length > 2 || parts.some((p) => !isValidSlug(p))) this.errors.push({ field, message: `"${r}" must be slug or parent/child` });
    }
    return refs;
  }
  result<T>(value: T): ParseResult<T> {
    return this.errors.length ? { ok: false, errors: this.errors } : { ok: true, value };
  }
}

function checkDates(r: Reader, startsAt: Date | undefined, expiresAt: Date | undefined, now: Date) {
  if (startsAt && expiresAt && startsAt >= expiresAt) r.errors.push({ field: "expires_at", message: "must be after starts_at" });
  if (expiresAt && expiresAt <= now) r.errors.push({ field: "expires_at", message: "is already in the past" });
}

/* ------------------------------ row parsers ------------------------------ */

export function parseCategory(v: Record<string, string>): ParseResult<CategoryRow> {
  const r = new Reader(v);
  const name = r.required("name", 80);
  const value: CategoryRow = {
    name,
    slug: r.slug("slug", name),
    order: r.int("order", 0, 10_000) ?? 0,
    status: r.oneOf("status", IMPORT_STATUSES),
  };
  const parent = r.raw("parent_slug");
  if (parent) {
    if (!isValidSlug(parent)) r.errors.push({ field: "parent_slug", message: "must be a slug" });
    value.parentSlug = parent;
  }
  const description = r.optional("description", 2000);
  const icon = r.optional("icon", 50);
  if (description) value.description = description;
  if (icon) value.icon = icon;
  return r.result(value);
}

export function parseStore(v: Record<string, string>): ParseResult<StoreRow> {
  const r = new Reader(v);
  const name = r.required("name", 120);
  const value: StoreRow = {
    name,
    slug: r.slug("slug", name),
    websiteUrl: r.url("website_url", true) ?? "",
    status: r.oneOf("status", IMPORT_STATUSES),
    aliases: r.list("aliases", 30, 120),
    categoryRefs: r.categoryRefs("category_slugs"),
    featuredOnHome: r.bool("featured_on_home"),
  };
  const description = r.optional("description", 5000);
  const featuredOrder = r.int("featured_order", 0, 10_000);
  const logoUrl = r.imageUrl("logo_url");
  if (description) value.description = description;
  if (featuredOrder !== undefined) value.featuredOrder = featuredOrder;
  if (logoUrl) value.logoUrl = logoUrl;
  return r.result(value);
}

export function parseCoupon(v: Record<string, string>, now: Date): ParseResult<CouponRow> {
  const r = new Reader(v);
  const offerType = r.oneOf("offer_type", OFFER_TYPES);
  const value: CouponRow = {
    storeSlug: r.required("store_slug", 100),
    title: r.required("title", 100),
    offerType,
    appliesTo: r.oneOf("applies_to", ["storewide", "specific", "unknown"] as const, "unknown"),
    stacking: r.oneOf("stacking", ["allowed", "not_allowed", "unknown"] as const, "unknown"),
    status: r.oneOf("status", IMPORT_STATUSES),
    featured: r.bool("featured"),
    staffPick: r.bool("staff_pick"),
    occasions: r.occasions("occasions"),
    audiences: r.audiences("audiences"),
  };
  const offerId = r.raw("offer_id");
  if (offerId) {
    if (!PUBLIC_ID_PATTERN.test(offerId)) r.errors.push({ field: "offer_id", message: "must be a 12-character offer ID" });
    value.offerId = offerId;
  }
  const code = r.optional("code", 64);
  if (code) {
    if (/\p{Cc}/u.test(code)) r.errors.push({ field: "code", message: "contains control characters" });
    value.code = code;
  }
  const currency = r.currency("currency");
  const pct = r.percent("discount_percent");
  const amount = r.dollars("discount_amount");
  if (pct !== undefined && amount !== undefined) r.errors.push({ field: "discount_amount", message: "set discount_percent OR discount_amount, not both" });
  if (offerType === "percent") {
    if (pct === undefined) r.errors.push({ field: "discount_percent", message: "is required for offer_type percent" });
    else value.discount = { unit: "percent", value: pct };
    if (amount !== undefined) r.errors.push({ field: "discount_amount", message: "must be empty for offer_type percent" });
  } else if (offerType === "fixed") {
    if (amount === undefined || amount === 0) r.errors.push({ field: "discount_amount", message: "is required for offer_type fixed and must be above 0" });
    else value.discount = { unit: "amount", amountMinor: amount, currency };
    if (pct !== undefined) r.errors.push({ field: "discount_percent", message: "must be empty for offer_type fixed" });
  } else if (pct !== undefined || amount !== undefined) {
    r.errors.push({ field: "offer_type", message: "use percent or fixed when a discount value is given" });
  }
  const minSpend = r.dollars("min_spend");
  if (minSpend !== undefined && minSpend > 0) value.minSpend = { amountMinor: minSpend, currency };
  for (const [col, key, max] of [
    ["description", "description", 2000],
    ["restrictions", "restrictions", 2000],
    ["eligibility", "eligibility", 1000],
    ["products", "products", 1000],
  ] as const) {
    const s = r.optional(col, max);
    if (s) value[key] = s;
  }
  const destinationUrl = r.url("destination_url", false);
  if (destinationUrl) value.destinationUrl = destinationUrl;
  const startsAt = r.dateTime("starts_at");
  const expiresAt = r.dateTime("expires_at");
  checkDates(r, startsAt, expiresAt, now);
  if (startsAt) value.startsAt = startsAt;
  if (expiresAt) value.expiresAt = expiresAt;
  return r.result(value);
}

export function parseDeal(v: Record<string, string>, now: Date): ParseResult<DealRow> {
  const r = new Reader(v);
  const storeSlug = r.required("store_slug", 100);
  const title = r.required("title", 150);
  const value: DealRow = {
    slug: r.slug("slug", `${storeSlug} ${title}`.slice(0, 90)),
    storeSlug,
    title,
    productName: r.required("product_name", 200),
    destinationUrl: r.url("destination_url", true) ?? "",
    labels: r.list("labels", 20, 40),
    categoryRefs: r.categoryRefs("category_slugs"),
    status: r.oneOf("status", IMPORT_STATUSES),
    featured: r.bool("featured"),
    occasions: r.occasions("occasions"),
    audiences: r.audiences("audiences"),
  };
  const currency = r.currency("currency");
  const original = r.dollars("price_original");
  const sale = r.dollars("price_sale");
  if (original !== undefined && sale !== undefined && sale > original) r.errors.push({ field: "price_sale", message: "is higher than price_original" });
  if (original !== undefined || sale !== undefined) {
    value.price = { currency, ...(original !== undefined ? { originalMinor: original } : {}), ...(sale !== undefined ? { saleMinor: sale } : {}) };
  }
  const description = r.optional("description", 5000);
  const reasons = r.optional("reasons", 2000);
  if (description) value.description = description;
  if (reasons) value.reasons = reasons;
  const imageUrl = r.imageUrl("image_url");
  const imageAlt = r.optional("image_alt", 200);
  if (imageUrl && !imageAlt) r.errors.push({ field: "image_alt", message: "is required when image_url is set" });
  if (!imageUrl && imageAlt) r.errors.push({ field: "image_url", message: "is required when image_alt is set" });
  if (imageUrl && imageAlt) value.image = { url: imageUrl, alt: imageAlt };
  const startsAt = r.dateTime("starts_at");
  const expiresAt = r.dateTime("expires_at");
  checkDates(r, startsAt, expiresAt, now);
  if (startsAt) value.startsAt = startsAt;
  if (expiresAt) value.expiresAt = expiresAt;
  return r.result(value);
}

/** JSON values to the same string form as CSV cells (arrays joined with "|"). */
export function jsonRecordToStrings(record: unknown): Record<string, string> | null {
  if (!record || typeof record !== "object" || Array.isArray(record)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(record as Record<string, unknown>)) {
    const key = k.trim().toLowerCase();
    if (v === null || v === undefined) out[key] = "";
    else if (Array.isArray(v)) out[key] = v.map((x) => String(x)).join("|");
    else if (typeof v === "object") out[key] = "\u0000object";
    else out[key] = String(v);
  }
  return out;
}

export function unknownColumns(entity: ImportEntity, keys: string[]): string[] {
  const known = new Set(COLUMNS[entity].map((c) => c.name));
  return keys.filter((k) => k && !known.has(k));
}
