import { describe, expect, it } from "vitest";
import {
  easterSunday,
  formatShoppingDate,
  SHOPPING_DATE_DEFS,
  shoppingDatesForYear,
  upcomingShoppingDates,
  usToday,
} from "@/features/holidays/calendar";

const byYear = (year: number) => Object.fromEntries(shoppingDatesForYear(year).map((d) => [d.slug, d]));

/**
 * Federal holiday dates as published by OPM ("Federal Holidays", opm.gov, read 2026-12-14).
 * `observed` = OPM's in-lieu-of day when the holiday falls on a weekend.
 */
const OPM: Record<number, Record<string, [date: string, observed?: string]>> = {
  2026: {
    "new-years-day": ["2026-01-01"],
    "presidents-day": ["2026-02-16"],
    "memorial-day": ["2026-05-25"],
    "independence-day": ["2026-07-04", "2026-07-03"],
    "labor-day": ["2026-09-07"],
    "veterans-day": ["2026-11-11"],
    thanksgiving: ["2026-11-26"],
    christmas: ["2026-12-25"],
  },
  2027: {
    "new-years-day": ["2027-01-01"],
    "presidents-day": ["2027-02-15"],
    "memorial-day": ["2027-05-31"],
    "independence-day": ["2027-07-04", "2027-07-05"],
    "labor-day": ["2027-09-06"],
    "veterans-day": ["2027-11-11"],
    thanksgiving: ["2027-11-25"],
    christmas: ["2027-12-25", "2027-12-24"],
  },
  2028: {
    "new-years-day": ["2028-01-01", "2027-12-31"],
    "presidents-day": ["2028-02-21"],
    "memorial-day": ["2028-05-29"],
    "independence-day": ["2028-07-04"],
    "labor-day": ["2028-09-04"],
    "veterans-day": ["2028-11-11", "2028-11-10"],
    thanksgiving: ["2028-11-23"],
    christmas: ["2028-12-25"],
  },
  2029: {
    "new-years-day": ["2029-01-01"],
    "presidents-day": ["2029-02-19"],
    "memorial-day": ["2029-05-28"],
    "independence-day": ["2029-07-04"],
    "labor-day": ["2029-09-03"],
    "veterans-day": ["2029-11-11", "2029-11-12"],
    thanksgiving: ["2029-11-22"],
    christmas: ["2029-12-25"],
  },
  2030: {
    "new-years-day": ["2030-01-01"],
    "presidents-day": ["2030-02-18"],
    "memorial-day": ["2030-05-27"],
    "independence-day": ["2030-07-04"],
    "labor-day": ["2030-09-02"],
    "veterans-day": ["2030-11-11"],
    thanksgiving: ["2030-11-28"],
    christmas: ["2030-12-25"],
  },
};

describe("US holiday calendar", () => {
  it("has the 17 requested entries, each with a distinct kind", () => {
    expect(SHOPPING_DATE_DEFS.map((d) => d.name)).toEqual([
      "New Year's Day",
      "Valentine's Day",
      "Presidents' Day",
      "Easter",
      "Mother's Day",
      "Memorial Day",
      "Father's Day",
      "Independence Day",
      "Back-to-School",
      "Labor Day",
      "Halloween",
      "Veterans Day",
      "Thanksgiving",
      "Black Friday",
      "Cyber Monday",
      "Christmas",
      "New Year's Eve",
    ]);
    const kinds = Object.fromEntries(SHOPPING_DATE_DEFS.map((d) => [d.slug, d.kind]));
    expect(kinds["presidents-day"]).toBe("federal");
    expect(kinds["valentines-day"]).toBe("observance");
    expect(kinds["black-friday"]).toBe("shopping-day");
    expect(kinds["back-to-school"]).toBe("season");
    expect(byYear(2027)["presidents-day"].officialName).toBe("Washington's Birthday");
  });

  for (const [year, expected] of Object.entries(OPM)) {
    it(`matches the OPM federal holiday table for ${year}, including observed days`, () => {
      const got = byYear(Number(year));
      for (const [slug, [date, observed]] of Object.entries(expected)) {
        expect({ slug, date: got[slug].date, observed: got[slug].observed }).toEqual({ slug, date, observed });
      }
    });
  }

  it("computes Easter (Western) correctly", () => {
    const iso = (y: number) => easterSunday(y).toISOString().slice(0, 10);
    expect([2024, 2025, 2026, 2027, 2028, 2029, 2030].map(iso)).toEqual([
      "2024-03-31",
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
      "2028-04-16",
      "2029-04-01",
      "2030-04-21",
    ]);
  });

  it("computes the observances and the shopping days after Thanksgiving", () => {
    const y = byYear(2027);
    expect(y["valentines-day"].date).toBe("2027-02-14");
    expect(y["mothers-day"].date).toBe("2027-05-09"); // second Sunday of May
    expect(y["fathers-day"].date).toBe("2027-06-20"); // third Sunday of June
    expect(y.halloween.date).toBe("2027-10-31");
    expect(y["new-years-eve"].date).toBe("2027-12-31");
    expect(y["black-friday"].date).toBe("2027-11-26");
    expect(y["cyber-monday"].date).toBe("2027-11-29");
    expect(byYear(2026)["black-friday"].date).toBe("2026-11-27");
    expect(byYear(2026)["cyber-monday"].date).toBe("2026-11-30");
    // Only federal holidays carry an observed day.
    expect(shoppingDatesForYear(2027).filter((d) => d.observed).every((d) => d.kind === "federal")).toBe(true);
  });

  it("never invents a date for a season", () => {
    const bts = byYear(2027)["back-to-school"];
    expect(bts.date).toBeUndefined();
    expect(bts.timing).toMatch(/vary/);
  });

  it("lists upcoming dated entries from US Eastern today, across the year end", () => {
    const now = new Date("2026-12-14T15:00:00Z");
    expect(usToday(now)).toBe("2026-12-14");
    expect(upcomingShoppingDates(now, 4).map((d) => [d.slug, d.date])).toEqual([
      ["christmas", "2026-12-25"],
      ["new-years-eve", "2026-12-31"],
      ["new-years-day", "2027-01-01"],
      ["valentines-day", "2027-02-14"],
    ]);
    // 03:00 UTC on Dec 26 is still Dec 25 in New York: Christmas is still "today".
    expect(upcomingShoppingDates(new Date("2026-12-26T03:00:00Z"), 1)[0].slug).toBe("christmas");
    expect(upcomingShoppingDates(now, 20).some((d) => d.slug === "back-to-school")).toBe(false);
  });

  it("formats dates without shifting the day, adding the year only when it differs", () => {
    const now = new Date("2026-12-14T15:00:00Z");
    expect(formatShoppingDate("2026-12-25", now)).toBe("Fri, Dec 25");
    expect(formatShoppingDate("2027-01-01", now)).toBe("Fri, Jan 1, 2027");
  });
});

describe("annual calculation and chronological order", () => {
  const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

  for (let year = 2026; year <= 2050; year++) {
    it(`${year}: dated entries are in calendar order and follow their annual rules`, () => {
      const list = shoppingDatesForYear(year);
      const dated = list.filter((d) => d.date).map((d) => d.date!);
      expect(dated).toEqual([...dated].sort());
      for (const d of dated) expect(d.startsWith(`${year}-`)).toBe(true);
      const y = byYear(year);
      // Weekday rules.
      expect(dow(y["presidents-day"]!.date!)).toBe(1);
      expect(dow(y["mothers-day"]!.date!)).toBe(0);
      expect(dow(y["memorial-day"]!.date!)).toBe(1);
      expect(dow(y["fathers-day"]!.date!)).toBe(0);
      expect(dow(y["labor-day"]!.date!)).toBe(1);
      expect(dow(y.thanksgiving!.date!)).toBe(4);
      expect(dow(y["black-friday"]!.date!)).toBe(5);
      expect(dow(y["cyber-monday"]!.date!)).toBe(1);
      expect(dow(y.easter!.date!)).toBe(0);
      // Memorial Day is the last Monday of May; Thanksgiving the 4th Thursday of November.
      expect(Number(y["memorial-day"]!.date!.slice(8))).toBeGreaterThan(24);
      expect(Number(y.thanksgiving!.date!.slice(8))).toBeGreaterThanOrEqual(22);
      expect(Number(y.thanksgiving!.date!.slice(8))).toBeLessThanOrEqual(28);
      // Fixed dates never move; a weekend federal holiday gets an observed weekday (OPM rule).
      for (const d of list.filter((x) => x.kind === "federal")) {
        const w = dow(d.date!);
        if (w === 6 || w === 0) expect(dow(d.observed!)).toBe(w === 6 ? 5 : 1);
        else expect(d.observed).toBeUndefined();
      }
      // Seasons have no invented dates.
      expect(y["back-to-school"]).toMatchObject({ kind: "season" });
      expect(y["back-to-school"]!.date).toBeUndefined();
    });
  }

  it("2027: the complete calendar", () => {
    const rows = shoppingDatesForYear(2027).map((d) => [d.name, d.kind, d.date ?? null, d.observed ?? null]);
    expect(rows).toEqual([
      ["New Year's Day", "federal", "2027-01-01", null],
      ["Valentine's Day", "observance", "2027-02-14", null],
      ["Presidents' Day", "federal", "2027-02-15", null],
      ["Easter", "observance", "2027-03-28", null],
      ["Mother's Day", "observance", "2027-05-09", null],
      ["Memorial Day", "federal", "2027-05-31", null],
      ["Father's Day", "observance", "2027-06-20", null],
      ["Independence Day", "federal", "2027-07-04", "2027-07-05"],
      ["Back-to-School", "season", null, null],
      ["Labor Day", "federal", "2027-09-06", null],
      ["Halloween", "observance", "2027-10-31", null],
      ["Veterans Day", "federal", "2027-11-11", null],
      ["Thanksgiving", "federal", "2027-11-25", null],
      ["Black Friday", "shopping-day", "2027-11-26", null],
      ["Cyber Monday", "shopping-day", "2027-11-29", null],
      ["Christmas", "federal", "2027-12-25", "2027-12-24"],
      ["New Year's Eve", "observance", "2027-12-31", null],
    ]);
    // New Year's Day 2028 is a Saturday: its federal day off is Friday, December 31, 2027.
    expect(byYear(2028)["new-years-day"]).toMatchObject({ date: "2028-01-01", observed: "2027-12-31" });
  });
});
