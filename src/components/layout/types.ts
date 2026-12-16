/** Data the header and footer display. Production passes real data only; the dev showcase passes labelled samples. */
export type NavStore = { name: string; slug: string; domain?: string | null };
export type NavCategory = { name: string; slug: string; children: { name: string; slug: string }[] };
/** `when`: display date, e.g. "Fri, Dec 25" (from features/holidays/calendar.ts). */
export type NavHoliday = { name: string; slug: string; when?: string };
export type NavUser = { displayName: string; staff?: boolean };

/** ONLY the development showcase passes this (D-032). */
export type NavPreview = {
  stores: NavStore[];
  categories: NavCategory[];
  holidays: NavHoliday[];
  user?: NavUser;
};
