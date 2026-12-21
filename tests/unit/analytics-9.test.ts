/** Phase 9 (D-082): report periods, Eastern Time days, rollup day selection and summary maths. */
import { describe, expect, it } from "vitest";
import { addDays, dayOf, dayStart, daysBetween, nextDay, parsePeriod, reportWindow, weekOf } from "@/features/analytics/days";
import { countableDays } from "@/features/analytics/rollup";
import { median, monthOf, nextMonth, round1 } from "@/features/analytics/reports";
import { DAILY_METRICS, dailyStatisticDocSchema } from "@/features/analytics/model";
import { ObjectId } from "mongodb";
import { ADMIN_SECTIONS } from "@/features/admin/sections";
import { can } from "@/lib/auth/permissions";

describe("Eastern Time days", () => {
  it("uses the New York calendar day, across midnight UTC", () => {
    expect(dayOf(new Date("2026-07-04T03:59:00Z"))).toBe("2026-07-03"); // 23:59 EDT
    expect(dayOf(new Date("2026-07-04T04:00:00Z"))).toBe("2026-07-04");
    expect(dayOf(new Date("2026-01-15T04:59:00Z"))).toBe("2026-01-14"); // 23:59 EST
  });

  it("finds the first instant of a day, including daylight saving changes", () => {
    expect(dayStart("2026-07-04").toISOString()).toBe("2026-07-04T04:00:00.000Z");
    expect(dayStart("2026-01-15").toISOString()).toBe("2026-01-15T05:00:00.000Z");
    expect(dayStart("2026-03-08").toISOString()).toBe("2026-03-08T05:00:00.000Z"); // spring forward later that day
    expect(dayStart("2026-11-01").toISOString()).toBe("2026-11-01T04:00:00.000Z"); // fall back later that day
  });

  it("counts calendar days, months and Monday weeks", () => {
    expect(nextDay("2026-02-28")).toBe("2026-03-01");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(daysBetween("2026-01-02", "2026-01-01")).toEqual([]);
    expect(weekOf("2026-12-20")).toBe("2026-12-14"); // Sunday belongs to the week that started Monday
    expect(weekOf("2026-12-21")).toBe("2026-12-21");
    expect(monthOf("2026-12-20")).toBe("2026-12");
    expect(nextMonth("2026-12")).toBe("2027-01");
    expect(nextMonth("2026-09")).toBe("2026-10");
  });
});

describe("report periods", () => {
  it("accepts only 7, 30 or 90 days, defaulting to 30", () => {
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod("90")).toBe(90);
    for (const bad of ["365", "0", "-7", "7.5", "", undefined, ["7"], "1e1"]) expect(parsePeriod(bad)).toBe(30);
  });

  it("ends today and never reaches past the click retention period", () => {
    const now = new Date("2026-12-20T15:00:00Z");
    const w = reportWindow(7, 90, now);
    expect(w.to).toBe("2026-12-20");
    expect(w.from).toBe("2026-12-14");
    expect(w.days).toHaveLength(7);
    expect(w.since.toISOString()).toBe("2026-12-14T05:00:00.000Z");
    expect(w.limitedByRetention).toBe(false);
    const cut = reportWindow(90, 30, now);
    expect(cut.limitedByRetention).toBe(true);
    expect(cut.days).toHaveLength(30);
    expect(cut.since.getTime()).toBeGreaterThan(now.getTime() - 30 * 86_400_000);
  });
});

describe("rollup days", () => {
  it("counts only complete days whose records all still exist", () => {
    const now = new Date("2026-12-20T15:00:00Z");
    const days = countableDays(now, 90);
    expect(days.at(-1)).toBe("2026-12-19"); // today is not complete
    expect(days).toHaveLength(89); // the day at the cut-off is partly deleted already
    expect(days[0]! > dayOf(new Date(now.getTime() - 90 * 86_400_000))).toBe(true);
    expect(countableDays(now, 90, 3)).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
    expect(countableDays(now, 1)).toEqual([]);
  });

  it("stores counts only: unknown metrics, negative values and extra fields are refused", () => {
    const ok = { _id: new ObjectId(), day: "2026-12-19", metric: "clicks.coupon_reveal", value: 3, computedAt: new Date() };
    expect(dailyStatisticDocSchema.safeParse(ok).success).toBe(true);
    expect(dailyStatisticDocSchema.safeParse({ ...ok, metric: "revenue" }).success).toBe(false);
    expect(dailyStatisticDocSchema.safeParse({ ...ok, value: -1 }).success).toBe(false);
    expect(dailyStatisticDocSchema.safeParse({ ...ok, value: 1.5 }).success).toBe(false);
    expect(dailyStatisticDocSchema.safeParse({ ...ok, day: "2026-13-01" }).success).toBe(false);
    expect(dailyStatisticDocSchema.safeParse({ ...ok, visitor: "x" }).success).toBe(false);
    expect(DAILY_METRICS.some((m) => /revenue|conversion|sale|commission/.test(m))).toBe(false);
  });
});

describe("summary maths", () => {
  it("medians and rounding", () => {
    expect(median([10])).toBe(10);
    expect(median([10, 30])).toBe(20);
    expect(median([5, 10, 40])).toBe(10);
    expect(median([5, 10, 15, 40])).toBe(12.5);
    expect(round1(33.333)).toBe(33.3);
  });
});

describe("navigation", () => {
  it("Reports is listed for editors and above, not for moderators", () => {
    const reports = ADMIN_SECTIONS.find((s) => s.href === "/admin/reports/");
    expect(reports?.permission).toBe("dashboard.view_content");
    expect(can("moderator", reports!.permission)).toBe(false);
    expect(can("editor", reports!.permission)).toBe(true);
    expect(can("admin", "settings.manage")).toBe(true);
    expect(can("editor", "settings.manage")).toBe(false);
  });
});

describe("feedback endpoint origin check (D-082 finding)", () => {
  const post = (url: string, headers: Record<string, string>) => new Request(url, { method: "POST", headers });
  it("accepts the host the browser addressed even when the server names itself differently", async () => {
    const { isSameOrigin } = await import("@/features/verification/vote-api");
    // next dev --hostname 127.0.0.1 rebuilds request.url as localhost.
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "http://127.0.0.1:3002", host: "127.0.0.1:3002" }))).toBe(true);
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "http://localhost:3002", host: "localhost:3002" }))).toBe(true);
  });
  it("still refuses other sites, a missing or null Origin, and a Host that does not match", async () => {
    const { isSameOrigin } = await import("@/features/verification/vote-api");
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "https://evil.example", host: "127.0.0.1:3002" }))).toBe(false);
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { host: "127.0.0.1:3002" }))).toBe(false);
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "null", host: "127.0.0.1:3002" }))).toBe(false);
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "http://127.0.0.1:3002", host: "evil.example" }))).toBe(false);
    expect(isSameOrigin(post("http://localhost:3002/api/offers/x/vote/", { origin: "http://127.0.0.1:3002.evil.example", host: "127.0.0.1:3002" }))).toBe(false);
  });
});
