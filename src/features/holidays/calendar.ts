/**
 * US holidays and shopping events (owner request, D-055). Pure and client-safe.
 *
 * Kinds are kept distinct and are never mixed up in the UI:
 * - "federal": a US federal holiday (5 U.S.C. 6103). Dates and names follow the
 *   OPM federal holiday tables (opm.gov/policy-data-oversight/pay-leave/federal-holidays/).
 *   When the date falls on a Saturday the federal holiday is observed on the
 *   Friday before, and on a Sunday on the Monday after (`observed`).
 * - "observance": widely celebrated, not a federal holiday (fixed or rule-based date).
 * - "shopping-day": a retail day defined by its position relative to Thanksgiving.
 * - "season": a shopping season with no single date (no date is ever invented).
 *
 * No sale, discount or promotion is implied by any entry.
 */
export type ShoppingDateKind = "federal" | "observance" | "shopping-day" | "season";

export type ShoppingDate = {
  slug: string;
  name: string;
  /** Official federal name when it differs (e.g. "Washington's Birthday"). */
  officialName?: string;
  kind: ShoppingDateKind;
  /** ISO date (YYYY-MM-DD) of the day itself. Absent for seasons. */
  date?: string;
  /** Federal observed date when it differs from `date`. */
  observed?: string;
  /** Plain-language timing for seasons. */
  timing?: string;
};

type Rule =
  | { fixed: [month: number, day: number] }
  | { nth: [month: number, weekday: number, n: number] } // n = -1 means last
  | { easter: true }
  | { afterThanksgiving: number }
  | { season: string };

type Def = { slug: string; name: string; officialName?: string; kind: ShoppingDateKind; rule: Rule };

const SUN = 0, MON = 1, THU = 4;

/** Calendar order. */
export const SHOPPING_DATE_DEFS: readonly Def[] = [
  { slug: "new-years-day", name: "New Year's Day", kind: "federal", rule: { fixed: [1, 1] } },
  { slug: "valentines-day", name: "Valentine's Day", kind: "observance", rule: { fixed: [2, 14] } },
  { slug: "presidents-day", name: "Presidents' Day", officialName: "Washington's Birthday", kind: "federal", rule: { nth: [2, MON, 3] } },
  { slug: "easter", name: "Easter", kind: "observance", rule: { easter: true } },
  { slug: "mothers-day", name: "Mother's Day", kind: "observance", rule: { nth: [5, SUN, 2] } },
  { slug: "memorial-day", name: "Memorial Day", kind: "federal", rule: { nth: [5, MON, -1] } },
  { slug: "fathers-day", name: "Father's Day", kind: "observance", rule: { nth: [6, SUN, 3] } },
  { slug: "independence-day", name: "Independence Day", kind: "federal", rule: { fixed: [7, 4] } },
  { slug: "back-to-school", name: "Back-to-School", kind: "season", rule: { season: "Summer shopping season; dates vary by school district" } },
  { slug: "labor-day", name: "Labor Day", kind: "federal", rule: { nth: [9, MON, 1] } },
  { slug: "halloween", name: "Halloween", kind: "observance", rule: { fixed: [10, 31] } },
  { slug: "veterans-day", name: "Veterans Day", kind: "federal", rule: { fixed: [11, 11] } },
  { slug: "thanksgiving", name: "Thanksgiving", officialName: "Thanksgiving Day", kind: "federal", rule: { nth: [11, THU, 4] } },
  { slug: "black-friday", name: "Black Friday", kind: "shopping-day", rule: { afterThanksgiving: 1 } },
  { slug: "cyber-monday", name: "Cyber Monday", kind: "shopping-day", rule: { afterThanksgiving: 4 } },
  { slug: "christmas", name: "Christmas", officialName: "Christmas Day", kind: "federal", rule: { fixed: [12, 25] } },
  { slug: "new-years-eve", name: "New Year's Eve", kind: "observance", rule: { fixed: [12, 31] } },
];

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** n-th weekday of a month (n = -1: last). */
export function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  if (n === -1) {
    const last = utc(year, month + 1, 0);
    return addDays(last, -((last.getUTCDay() - weekday + 7) % 7));
  }
  const first = utc(year, month, 1);
  return addDays(first, ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7);
}

/** Western (Gregorian) Easter Sunday: anonymous Gregorian algorithm (Meeus/Jones/Butcher). */
export function easterSunday(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(year, month, day);
}

/** 5 U.S.C. 6103(b): Saturday → preceding Friday, Sunday → following Monday. */
export function federalObserved(d: Date): Date {
  const wd = d.getUTCDay();
  return wd === 6 ? addDays(d, -1) : wd === 0 ? addDays(d, 1) : d;
}

export function shoppingDatesForYear(year: number): ShoppingDate[] {
  const thanksgiving = nthWeekday(year, 11, THU, 4);
  return SHOPPING_DATE_DEFS.map((def) => {
    const base: ShoppingDate = { slug: def.slug, name: def.name, kind: def.kind, ...(def.officialName ? { officialName: def.officialName } : {}) };
    const r = def.rule;
    if ("season" in r) return { ...base, timing: r.season };
    const day =
      "fixed" in r ? utc(year, r.fixed[0], r.fixed[1]) : "nth" in r ? nthWeekday(year, ...r.nth) : "easter" in r ? easterSunday(year) : addDays(thanksgiving, r.afterThanksgiving);
    const out: ShoppingDate = { ...base, date: iso(day) };
    if (def.kind === "federal") {
      const obs = federalObserved(day);
      if (obs.getTime() !== day.getTime()) out.observed = iso(obs);
    }
    return out;
  });
}

/** Today's date (YYYY-MM-DD) for US shoppers: Eastern time. */
export function usToday(now: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Dated entries from today (inclusive) onward, in date order. Seasons are excluded (no date). */
export function upcomingShoppingDates(now: Date, count: number): (ShoppingDate & { date: string })[] {
  const today = usToday(now);
  const year = Number(today.slice(0, 4));
  return [...shoppingDatesForYear(year), ...shoppingDatesForYear(year + 1)]
    .filter((d): d is ShoppingDate & { date: string } => d.date !== undefined && d.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, count);
}

/** "Fri, Dec 25", with the year when it is not the current one. */
export function formatShoppingDate(isoDate: string, now: Date): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const sameYear = isoDate.slice(0, 4) === usToday(now).slice(0, 4);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(d);
}
