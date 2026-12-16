import { z } from "zod";

/**
 * Community submission forms (MASTER_PROMPT §18, D-071). Shared by the browser
 * (instant feedback) and the server (authoritative). No server imports.
 *
 * Hot-deal required fields follow WorthEPenny's marked fields (owner Q-1,
 * 2026-12-12) with one documented exception: the product image upload waits
 * for the image-storage decision (O-7), so it is not collected yet.
 */

export const DISCOUNT_TYPE_OPTIONS = [
  { value: "percent", label: "Percent off (e.g. 20% off)" },
  { value: "fixed", label: "Dollars off (e.g. $10 off)" },
  { value: "free_shipping", label: "Free shipping" },
  { value: "bogo", label: "Buy one, get one" },
  { value: "free_gift", label: "Free gift" },
  { value: "sale", label: "Sale price" },
  { value: "other", label: "Other" },
] as const;
export type DiscountTypeValue = (typeof DISCOUNT_TYPE_OPTIONS)[number]["value"];
const DISCOUNT_VALUES = DISCOUNT_TYPE_OPTIONS.map((o) => o.value) as [DiscountTypeValue, ...DiscountTypeValue[]];

/** Ordinary labels a submitter may suggest. "Hot" and "Editor's Pick" are staff-only (Q-1). */
export const SUGGESTED_DEAL_LABELS = ["Free Shipping", "Clearance", "Limited Time", "Bundle", "Online Only", "New Arrival"] as const;
export const MAX_CUSTOM_LABELS = 2;
const STAFF_ONLY_LABEL = /^(?:hot|hot\s*deal|editor'?s?\s*pick|staff\s*pick|verified|exclusive)$/i;

export const COUPON_TITLE_MAX = 100;
export const DEAL_TITLE_MAX = 150;
export const PRODUCT_NAME_MAX = 100;
export const REVIEW_TITLE_MAX = 120;
export const REVIEW_BODY_MIN = 20;
export const REVIEW_BODY_MAX = 5000;
const MAX_FUTURE_DAYS = 730;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((v) => (v === "" ? undefined : v))
    .optional();

const requiredText = (max: number, message: string, min = 1) =>
  z.string().trim().min(min, message).max(max, `Use at most ${max} characters.`);

export const storeSlugSchema = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Choose a store.").max(100);

/** A public https link. The server also requires it to be on the store's own website. */
export const offerUrlSchema = z
  .string()
  .trim()
  .min(1, "Enter the link to the offer.")
  .max(2048, "That link is too long.")
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Enter a full https:// link to the offer on the store's website.");

const couponCodeSchema = z
  .string()
  .trim()
  .max(64, "Codes are at most 64 characters.")
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$|^$/, "Use letters, numbers and . _ - only.")
  .transform((v) => (v === "" ? undefined : v))
  .optional();

/** "2027-01-31" from a date input, as the end of that day in US Eastern time is not knowable here: stored as 23:59:59 UTC. */
const optionalFutureDate = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "Enter a date." });
      return z.NEVER;
    }
    const d = new Date(`${v}T23:59:59.000Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
      ctx.addIssue({ code: "custom", message: "Enter a real date." });
      return z.NEVER;
    }
    return d;
  })
  .optional();

/** Dollars as typed ("19.99", "$1,299") → integer cents. */
export function parseDollarsToCents(raw: string): number | undefined | "invalid" {
  const v = raw.trim().replace(/^\$/, "").replace(/,/g, "");
  if (v === "") return undefined;
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(v)) return "invalid";
  return Math.round(Number(v) * 100);
}

const money = (label: string, required: boolean) =>
  z.string().transform((v, ctx) => {
    const cents = parseDollarsToCents(v);
    if (cents === "invalid") {
      ctx.addIssue({ code: "custom", message: `Enter ${label} as a number, e.g. 19.99.` });
      return z.NEVER;
    }
    if (cents === undefined && required) {
      ctx.addIssue({ code: "custom", message: `Enter ${label}.` });
      return z.NEVER;
    }
    return cents;
  });

function checkFuture(d: Date | undefined, now: Date): string | undefined {
  if (!d) return undefined;
  if (d.getTime() <= now.getTime()) return "Choose a date in the future.";
  if (d.getTime() > now.getTime() + MAX_FUTURE_DAYS * 86_400_000) return "Choose a date within the next two years.";
  return undefined;
}

export function couponSubmissionSchema(now = new Date()) {
  return z
    .object({
      store: storeSlugSchema,
      offerUrl: offerUrlSchema,
      code: couponCodeSchema,
      discountType: z.enum(DISCOUNT_VALUES, { error: "Choose a discount type." }),
      title: requiredText(COUPON_TITLE_MAX, "Write a short title for the coupon.", 5),
      expiresAt: optionalFutureDate,
      description: optionalText(1000),
      minSpend: money("the minimum order", false),
      restrictions: optionalText(1000),
      products: optionalText(500),
      evidence: optionalText(1000),
    })
    .superRefine((v, ctx) => {
      const future = checkFuture(v.expiresAt, now);
      if (future) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: future });
    });
}
export type CouponSubmissionInput = z.infer<ReturnType<typeof couponSubmissionSchema>>;

export function dealSubmissionSchema(now = new Date()) {
  return z
    .object({
      store: storeSlugSchema,
      title: requiredText(DEAL_TITLE_MAX, "Give your deal a title.", 5),
      reasons: requiredText(2000, "Tell shoppers why you recommend this deal.", 10),
      link: offerUrlSchema,
      productName: requiredText(PRODUCT_NAME_MAX, "Enter the product name."),
      introduction: requiredText(2000, "Describe the product briefly.", 10),
      discountType: z.enum(DISCOUNT_VALUES, { error: "Choose a discount type." }),
      originalPrice: money("the original price", false),
      salePrice: money("the sale price", true),
      promoCode: couponCodeSchema,
      startsAt: optionalFutureDate,
      expiresAt: optionalFutureDate,
      details: optionalText(500),
      labels: z.array(z.string()).max(SUGGESTED_DEAL_LABELS.length, "Too many labels."),
      customLabels: z.string().max(200).optional(),
    })
    .transform((v, ctx) => {
      const custom = (v.customLabels ?? "")
        .split(",")
        .map((l) => l.trim().replace(/\s+/g, " "))
        .filter(Boolean);
      if (custom.length > MAX_CUSTOM_LABELS) {
        ctx.addIssue({ code: "custom", path: ["customLabels"], message: `Add at most ${MAX_CUSTOM_LABELS} labels of your own.` });
        return z.NEVER;
      }
      for (const l of custom) {
        if (l.length > 30 || !/^[\p{L}\p{N}][\p{L}\p{N} '&+-]*$/u.test(l)) {
          ctx.addIssue({ code: "custom", path: ["customLabels"], message: "Labels are up to 30 letters, numbers or spaces." });
          return z.NEVER;
        }
        if (STAFF_ONLY_LABEL.test(l)) {
          ctx.addIssue({ code: "custom", path: ["customLabels"], message: `"${l}" is set by WorthACent staff only.` });
          return z.NEVER;
        }
      }
      const picked = v.labels.filter((l): l is (typeof SUGGESTED_DEAL_LABELS)[number] => (SUGGESTED_DEAL_LABELS as readonly string[]).includes(l));
      const labels = [...new Set([...picked, ...custom])];
      if (labels.length === 0) {
        ctx.addIssue({ code: "custom", path: ["labels"], message: "Choose at least one label." });
        return z.NEVER;
      }
      const { customLabels: _c, ...rest } = v;
      void _c;
      return { ...rest, labels };
    })
    .superRefine((v, ctx) => {
      if (v.originalPrice !== undefined && v.salePrice !== undefined && v.originalPrice <= v.salePrice) {
        ctx.addIssue({ code: "custom", path: ["originalPrice"], message: "The original price must be higher than the sale price." });
      }
      const ends = checkFuture(v.expiresAt, now);
      if (ends) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: ends });
      if (v.startsAt && v.startsAt.getTime() > now.getTime() + MAX_FUTURE_DAYS * 86_400_000) {
        ctx.addIssue({ code: "custom", path: ["startsAt"], message: "Choose a date within the next two years." });
      }
      if (v.startsAt && v.expiresAt && v.startsAt >= v.expiresAt) {
        ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "The end date must be after the start date." });
      }
    });
}
export type DealSubmissionInput = z.infer<ReturnType<typeof dealSubmissionSchema>>;

export const reviewSubmissionSchema = z.object({
  store: storeSlugSchema,
  rating: z.coerce.number({ error: "Choose a star rating." }).int().min(1, "Choose a star rating.").max(5, "Choose a star rating."),
  title: requiredText(REVIEW_TITLE_MAX, "Give your review a title.", 3),
  body: requiredText(REVIEW_BODY_MAX, `Write at least ${REVIEW_BODY_MIN} characters.`, REVIEW_BODY_MIN),
});
export type ReviewSubmissionInput = z.infer<typeof reviewSubmissionSchema>;

export const MODERATION_REASON_MIN = 10;
export const moderationDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approve"), reason: z.string().max(2000).optional() }),
  z.object({
    decision: z.literal("reject"),
    reason: z.string().trim().min(MODERATION_REASON_MIN, `Give the submitter a reason (at least ${MODERATION_REASON_MIN} characters).`).max(2000),
  }),
]);

/** True when `link` is on `domain` or one of its subdomains (e.g. shop.example.com for example.com). */
export function linkMatchesStoreDomain(link: string, domain: string | null | undefined): boolean {
  if (!domain) return false;
  try {
    const host = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
    const d = domain.toLowerCase().replace(/^www\./, "");
    return host === d || host.endsWith(`.${d}`);
  } catch {
    return false;
  }
}

/**
 * Duplicate key for an offer: a coupon is the same store and code (or, without
 * a code, the same store and title); a deal is the same store and product link
 * (query string and fragment ignored).
 */
export function offerDedupeKey(kind: "coupon" | "deal", storeId: string, input: { code?: string; url: string; title?: string }): string {
  if (kind === "coupon" && input.code) return `c:${storeId}:code:${input.code.toUpperCase().replace(/\s+/g, "")}`.slice(0, 200);
  if (kind === "coupon" && input.title) return `c:${storeId}:title:${input.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`.slice(0, 200);
  let path = input.url;
  try {
    const u = new URL(input.url);
    path = `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    /* validated earlier */
  }
  return `${kind === "coupon" ? "c" : "d"}:${storeId}:url:${path}`.slice(0, 200);
}
