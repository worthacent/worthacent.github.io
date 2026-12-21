/**
 * Calendar days in the market's display time zone (D-024, America/New_York).
 * Storage stays UTC; reports group by the day a US shopper would see.
 * Pure functions, unit-tested.
 */
import { DEFAULT_MARKET } from "@/config/market";
import { localInputToDate } from "@/lib/time/zoned";

export const REPORT_TIME_ZONE = DEFAULT_MARKET.displayTimeZone;

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: REPORT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** "YYYY-MM-DD" for the instant, in the report time zone. */
export function dayOf(d: Date): string {
  return dayFmt.format(d);
}

/** The first instant of the day (handles daylight saving time). */
export function dayStart(day: string): Date {
  const d = localInputToDate(`${day}T00:00`, REPORT_TIME_ZONE);
  if (!d) throw new Error("invalid day");
  return d;
}

/** The day after `day`, as "YYYY-MM-DD" (calendar arithmetic, no time zone). */
export function nextDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, both included (at most 1,000). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 1000; d = nextDay(d)) out.push(d);
  return out;
}

/** Monday of the day's week, as "YYYY-MM-DD". */
export function weekOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((wd + 6) % 7));
}

/** Report periods, in days. The longest equals the default click retention (D-018). */
export const REPORT_PERIODS = [7, 30, 90] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export function parsePeriod(v: unknown): ReportPeriod {
  const n = typeof v === "string" ? Number(v) : NaN;
  return (REPORT_PERIODS as readonly number[]).includes(n) ? (n as ReportPeriod) : 30;
}

/**
 * The days a report covers: the last `period` days ending today (today is
 * partial). The first day never starts before the retention limit, because
 * older raw rows no longer exist and a partial day would undercount.
 */
export function reportWindow(period: number, retentionDays: number, now: Date): { from: string; to: string; since: Date; days: string[]; limitedByRetention: boolean } {
  const to = dayOf(now);
  let from = addDays(to, -(period - 1));
  const oldestComplete = addDays(dayOf(new Date(now.getTime() - retentionDays * 86_400_000)), 1);
  const limitedByRetention = from < oldestComplete;
  if (limitedByRetention) from = oldestComplete;
  return { from, to, since: dayStart(from), days: daysBetween(from, to), limitedByRetention };
}
