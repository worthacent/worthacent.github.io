/**
 * Phase 8B (D-078): pure helpers of the catalog admin. No database.
 */
import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { isCategoryIcon } from "@/config/category-icons";
import { diff, expectedVersion, formRecord, localDatesToIso, parsePage, parseSeo } from "@/features/admin/catalog/shared";
import { dollars } from "@/features/admin/catalog/values";
import { dateToLocalInput, localInputToDate } from "@/lib/time/zoned";

function fd(values: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

describe("form → import row", () => {
  it("joins checkboxes and one-per-line fields with the import's separator", () => {
    const r = formRecord(fd({ name: "A", aliases: " One \r\n\nTwo ", category_slugs: ["food", "food/bakery"] }), ["name", "aliases", "category_slugs", "missing"], { lines: ["aliases"], checkboxes: ["category_slugs"] });
    expect(r).toEqual({ name: "A", aliases: "One|Two", category_slugs: "food|food/bakery", missing: "" });
  });

  it("converts Eastern wall-clock inputs to ISO and reports impossible times", () => {
    const rec = { starts_at: "2026-11-27T00:00", expires_at: "2026-03-08T02:15" };
    const errors = localDatesToIso(rec, ["starts_at", "expires_at"]);
    expect(rec.starts_at).toBe("2026-11-27T05:00:00.000Z");
    expect(errors).toEqual([{ field: "expires_at", message: "must be a valid date and time" }]);
  });

  it("round-trips a stored instant through the datetime-local value", () => {
    const d = new Date("2026-06-30T03:59:00.000Z");
    expect(dateToLocalInput(d)).toBe("2026-06-29T23:59");
    expect(localInputToDate(dateToLocalInput(d))).toEqual(d);
  });

  it("accepts only an exact ISO version stamp", () => {
    expect(expectedVersion(fd({ updated_at: "2026-12-18T10:00:00.123Z" }))?.toISOString()).toBe("2026-12-18T10:00:00.123Z");
    expect(expectedVersion(fd({ updated_at: "yesterday" }))).toBeNull();
    expect(expectedVersion(fd({}))).toBeNull();
  });

  it("builds the SEO block only when something is set, with length limits", () => {
    expect(parseSeo(fd({ seo_title: "", seo_description: "" }))).toEqual({ errors: [] });
    expect(parseSeo(fd({ seo_title: " T ", seo_noindex: "on" })).seo).toEqual({ title: "T", noindex: true });
    expect(parseSeo(fd({ seo_title: "x".repeat(71) })).errors[0]?.field).toBe("seo_title");
  });

  it("clamps page numbers", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("12")).toBe(12);
    expect(parsePage("1e9")).toBe(1);
  });
});

describe("audit diff", () => {
  it("records only changed fields, ids and dates as strings, and never a coupon code", () => {
    const id = new ObjectId();
    const before = { title: "A", code: "SECRET1", storeId: id, expiresAt: new Date("2026-01-01T00:00:00Z"), same: 1 };
    const after = { title: "B", code: "SECRET2", codeNormalized: "SECRET2", storeId: id, expiresAt: new Date("2026-02-01T00:00:00Z"), same: 1 };
    const d = diff(before, after, ["title", "code", "codeNormalized", "storeId", "expiresAt", "same"]);
    expect(d.changed).toEqual(["title", "code", "codeNormalized", "expiresAt"]);
    expect(d.before).toEqual({ title: "A", expiresAt: "2026-01-01T00:00:00.000Z" });
    expect(d.after).toEqual({ title: "B", code: "[changed, not logged]", expiresAt: "2026-02-01T00:00:00.000Z" });
    expect(JSON.stringify(d)).not.toMatch(/SECRET/);
  });
});

describe("display helpers", () => {
  it("shows cents as dollars without floating point", () => {
    expect(dollars(undefined)).toBe("");
    expect(dollars(5)).toBe("0.05");
    expect(dollars(7999)).toBe("79.99");
    expect(dollars(100_000_000)).toBe("1000000.00");
  });

  it("accepts only icons from the fixed list", () => {
    expect(isCategoryIcon("laptop")).toBe(true);
    expect(isCategoryIcon("toString")).toBe(false);
    expect(isCategoryIcon("<svg>")).toBe(false);
  });
});
