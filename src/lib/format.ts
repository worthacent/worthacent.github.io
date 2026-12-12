import { DEFAULT_MARKET, type CurrencyCode, type MarketConfig } from "@/config/market";

/*
 * Display formatting for the US market. Timestamps are stored in UTC and
 * converted here to the market's display time zone (America/New_York, DST
 * handled by Intl).
 *
 * Caching note: absolute dates are deterministic and safe in cached server
 * output. Relative text ("2 hours ago") depends on the current time, so in
 * cached pages it must be rendered by a small client component or behind a
 * request-time boundary. Otherwise it goes stale (see ARCHITECTURE.md §5).
 */

/** Formats integer minor units, e.g. (1999, "USD") -> "$19.99". */
export function formatMoney(amountMinor: number, currency: CurrencyCode, market: MarketConfig = DEFAULT_MARKET): string {
  const nf = new Intl.NumberFormat(market.locale, { style: "currency", currency });
  const digits = nf.resolvedOptions().maximumFractionDigits ?? 2;
  return nf.format(amountMinor / 10 ** digits);
}

/** "Dec 12, 2026" in the display time zone. */
export function formatDate(date: Date, market: MarketConfig = DEFAULT_MARKET): string {
  return new Intl.DateTimeFormat(market.locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: market.displayTimeZone,
  }).format(date);
}

/** "Dec 12, 2026, 1:39 AM EST": the zone abbreviation switches between EST and EDT automatically. */
export function formatDateTime(date: Date, market: MarketConfig = DEFAULT_MARKET): string {
  return new Intl.DateTimeFormat(market.locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: market.displayTimeZone,
    timeZoneName: "short",
  }).format(date);
}

/** "December 2026", used for headings such as "Nike Coupon Codes — December 2026". */
export function formatMonthYear(date: Date, market: MarketConfig = DEFAULT_MARKET): string {
  return new Intl.DateTimeFormat(market.locale, {
    year: "numeric",
    month: "long",
    timeZone: market.displayTimeZone,
  }).format(date);
}

/** ISO 8601 UTC string for <time dateTime="…"> attributes and structured data. */
export function toIsoUtc(date: Date): string {
  return date.toISOString();
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Relative time: "just now", "5 minutes ago", "2 hours ago", "3 days ago",
 * "in 4 days". Beyond `absoluteAfterDays` (default 30) it falls back to the
 * absolute date, because "47 days ago" is less useful than "Oct 26, 2026".
 */
export function formatRelativeTime(
  date: Date,
  now: Date,
  options: { absoluteAfterDays?: number; market?: MarketConfig } = {},
): string {
  const market = options.market ?? DEFAULT_MARKET;
  const absoluteAfterDays = options.absoluteAfterDays ?? 30;
  const diff = date.getTime() - now.getTime(); // negative = past
  const abs = Math.abs(diff);
  if (abs < 45_000) return "just now";
  if (abs >= absoluteAfterDays * DAY) return formatDate(date, market);

  const rtf = new Intl.RelativeTimeFormat(market.locale, { numeric: "always" });
  const sign = diff < 0 ? -1 : 1;
  if (abs < HOUR) return rtf.format(sign * Math.max(1, Math.round(abs / MINUTE)), "minute");
  if (abs < DAY) return rtf.format(sign * Math.round(abs / HOUR), "hour");
  return rtf.format(sign * Math.round(abs / DAY), "day");
}
