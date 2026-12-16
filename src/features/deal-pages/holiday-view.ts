/**
 * Holiday directory and page structure from the calculated calendar (Phase 6).
 * Pure and client-safe: the queries add live offer counts and offers, the
 * development preview adds sample ones. Dates follow US Eastern time.
 */
import { shoppingDatesForYear, upcomingShoppingDates, usToday } from "@/features/holidays/calendar";
import type { HolidayDirectoryData, HolidayPageData, HolidaySummary } from "./types";

/** Every occasion with its next date (today or later), or its timing for seasons. */
export function holidaySummaries(now: Date, counts: ReadonlyMap<string, number>): HolidaySummary[] {
  // First (soonest) upcoming date per occasion: the list is in date order and spans two years.
  const next = new Map<string, ReturnType<typeof upcomingShoppingDates>[number]>();
  for (const d of upcomingShoppingDates(now, 40)) if (!next.has(d.slug)) next.set(d.slug, d);
  return shoppingDatesForYear(Number(usToday(now).slice(0, 4))).map((d) => {
    const upcoming = next.get(d.slug);
    return {
      slug: d.slug,
      name: d.name,
      kind: d.kind,
      ...(d.officialName ? { officialName: d.officialName } : {}),
      ...(upcoming ? { date: upcoming.date, ...(upcoming.observed ? { observed: upcoming.observed } : {}) } : {}),
      ...(d.timing ? { timing: d.timing } : {}),
      offerCount: counts.get(d.slug) ?? 0,
    };
  });
}

/** Dated occasions soonest first, then seasons. */
export function holidayDirectory(now: Date, counts: ReadonlyMap<string, number>): HolidayDirectoryData {
  const all = holidaySummaries(now, counts);
  return {
    dated: all.filter((h) => h.date).sort((a, b) => a.date!.localeCompare(b.date!)),
    seasons: all.filter((h) => !h.date),
  };
}

/** One occasion's summary, this year's and next year's dates, and the next six other dates. Null for an unknown slug. */
export function holidayPageShell(slug: string, now: Date, counts: ReadonlyMap<string, number>): Omit<HolidayPageData, "coupons" | "deals"> | null {
  const all = holidaySummaries(now, counts);
  const holiday = all.find((h) => h.slug === slug);
  if (!holiday) return null;
  const year = Number(usToday(now).slice(0, 4));
  const dates = [year, year + 1].map((y) => {
    const d = shoppingDatesForYear(y).find((x) => x.slug === slug)!;
    return { year: y, ...(d.date ? { date: d.date } : {}), ...(d.observed ? { observed: d.observed } : {}) };
  });
  const upcoming = all
    .filter((h) => h.date && h.slug !== slug)
    .sort((a, b) => a.date!.localeCompare(b.date!))
    .slice(0, 6);
  return { holiday, dates, upcoming };
}
