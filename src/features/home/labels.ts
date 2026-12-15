/**
 * Display wording for homepage data. Pure and client-safe. Every label is
 * derived from stored fields; nothing is invented (§11, §17).
 */
import { formatMoney } from "@/lib/format";
import type { ActivityKind, Discount, MoneyValue, OfferType } from "./types";

/** Large card headline: "20% OFF", "$15 OFF", "FREE SHIPPING". */
export function discountHeadline(offerType: OfferType, discount?: Discount): string {
  if (discount?.unit === "percent") return `${trimNumber(discount.value)}% OFF`;
  if (discount?.unit === "amount") return `${formatMoney(discount.amountMinor, discount.currency).replace(/\.00$/, "")} OFF`;
  switch (offerType) {
    case "free_shipping":
      return "FREE SHIPPING";
    case "bogo":
      return "BUY 1 GET 1";
    case "free_gift":
      return "FREE GIFT";
    case "sale":
      return "SALE";
    case "starting_price":
      return "SPECIAL PRICE";
    default:
      return "OFFER";
  }
}

/** Short label for store cards: "20% off", "$15 off", "Free shipping". */
export function offerShortLabel(offerType: OfferType, discount?: Discount): string {
  const h = discountHeadline(offerType, discount);
  return h.charAt(0) + h.slice(1).toLowerCase().replace(/^(\$?[\d.,]+%?) off$/, "$1 off");
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

/** One key restriction for the card, most important first. */
export function restrictionLine(input: { minSpend?: MoneyValue; appliesTo: string; eligibility?: string }): string | undefined {
  if (input.minSpend && input.minSpend.amountMinor > 0) {
    return `Min. spend ${formatMoney(input.minSpend.amountMinor, input.minSpend.currency).replace(/\.00$/, "")}`;
  }
  if (input.eligibility) return truncateAtWord(input.eligibility, 60);
  if (input.appliesTo === "specific") return "Selected items only";
  return undefined;
}

export type ActivityFamily = "verification" | "feedback" | "new";

/**
 * P3-4 wording. The three families are worded and styled differently so a
 * reader can always tell confirmed verification, shopper feedback (never a
 * verification) and newly published offers apart.
 */
export const ACTIVITY_LABELS: Record<ActivityKind, { family: ActivityFamily; text: string; positive: boolean | null }> = {
  team_check_worked: { family: "verification", text: "Checked by the WorthACent team: working", positive: true },
  team_check_failed: { family: "verification", text: "Checked by the WorthACent team: not working", positive: false },
  merchant_confirmed: { family: "verification", text: "Confirmed by the merchant", positive: true },
  merchant_reported_failed: { family: "verification", text: "Merchant reported: not working", positive: false },
  shopper_report_worked: { family: "verification", text: "Shopper checkout report, evidence reviewed: working", positive: true },
  shopper_report_failed: { family: "verification", text: "Shopper checkout report, evidence reviewed: not working", positive: false },
  offer_added: { family: "new", text: "New offer published: not verified yet", positive: null },
  submission_approved: { family: "new", text: "Shopper submission approved: not verified yet", positive: null },
  feedback_worked: { family: "feedback", text: "Shopper feedback: said it worked (not a verification)", positive: true },
  feedback_failed: { family: "feedback", text: "Shopper feedback: said it didn't work (not a verification)", positive: false },
};

/** Semantic tone of a status (owner, Phase 3 review). Text and icons always accompany it. */
export type StatusTone = "success" | "danger" | "warning" | "neutral" | "info";

/**
 * Green: successful verification. Red: failed verification. Gray: new, not
 * verified yet. Blue: shopper feedback (either way, it is not verification).
 * Amber is for outdated verification (VerificationBadge "stale"); no activity
 * event is outdated, because each one is a record at a point in time.
 */
export function activityTone(kind: ActivityKind): StatusTone {
  const meta = ACTIVITY_LABELS[kind];
  if (meta.family === "feedback") return "info";
  if (meta.family === "new") return "neutral";
  return meta.positive ? "success" : "danger";
}

/**
 * Exact numbers ("12,870") below one million; "1.2M" from one million up.
 * When abbreviated, the exact count is returned too and must be SHOWN (not
 * only in a tooltip), so it is available to every reader.
 */
export function formatCount(n: number): { short: string; exact: string } {
  const exact = new Intl.NumberFormat("en-US").format(n);
  if (n < 1_000_000) return { short: exact, exact };
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) {
      // Floor, so a figure is never overstated.
      const v = Math.floor((n / size) * 10) / 10;
      return { short: `${v.toFixed(1).replace(/\.0$/, "")}${suffix}`, exact };
    }
  }
  return { short: exact, exact };
}

/** Cuts at a word boundary and adds "…" (no mid-word cuts). */
export function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  // The cut already ends at a word boundary: keep the whole last word.
  if (clean.charAt(max - 1) === " ") return `${cut.replace(/[\s,.;:!?-]+$/, "")}…`;
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, "")}…`;
}
