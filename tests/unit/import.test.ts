/** Import tool: CSV parsing, row validation, file loading and templates (no database). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CsvError, parseCsv } from "@/features/import/csv";
import { COLUMNS, IMPORT_ENTITIES, parseCategory, parseCoupon, parseDeal, parseStore } from "@/features/import/rows";
import { loadImportText } from "@/features/import/load";

const NOW = new Date("2026-12-14T12:00:00Z");
const FUTURE = "2027-01-31T23:59:59-05:00";

describe("parseCsv", () => {
  it("parses headers, quotes, escaped quotes, CRLF, BOM and multiline fields", () => {
    const text = '﻿Name,Description\r\n"Store, Inc.","He said ""hi"""\r\nPlain,"two\nlines"\r\n';
    const { headers, rows } = parseCsv(text);
    expect(headers).toEqual(["name", "description"]);
    expect(rows).toEqual([
      { line: 2, values: { name: "Store, Inc.", description: 'He said "hi"' } },
      { line: 3, values: { name: "Plain", description: "two\nlines" } },
    ]);
  });
  it("skips blank lines and reports the right line numbers", () => {
    const { rows } = parseCsv("a,b\n\n1,2\n");
    expect(rows).toEqual([{ line: 3, values: { a: "1", b: "2" } }]);
  });
  it("rejects unterminated quotes, duplicate headers and extra values", () => {
    expect(() => parseCsv('a\n"open')).toThrow(CsvError);
    expect(() => parseCsv("a,A\n1,2")).toThrow(/duplicate/i);
    expect(() => parseCsv("a\n1,2")).toThrow(/Line 2/);
  });
});

describe("row validation", () => {
  it("accepts a valid store and derives the slug", () => {
    const r = parseStore({ name: "Sample Store", website_url: "https://shop.example/", status: "published", aliases: "Sample|SS", featured_on_home: "yes" });
    expect(r.ok && r.value).toMatchObject({ slug: "sample-store", aliases: ["Sample", "SS"], featuredOnHome: true });
  });
  it("rejects unsafe URLs, unapproved logo hosts and bad statuses", () => {
    const r = parseStore({ name: "X", website_url: "http://shop.example/", status: "live", logo_url: "https://cdn.example/logo.png" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.field).sort()).toEqual(["logo_url", "status", "website_url"]);
  });
  it("requires the matching discount for percent and fixed coupons", () => {
    const base = { store_slug: "s", title: "T", status: "published" };
    expect(parseCoupon({ ...base, offer_type: "percent" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, offer_type: "percent", discount_percent: "150" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, offer_type: "fixed", discount_percent: "10" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, offer_type: "free_shipping", discount_amount: "5" }, NOW).ok).toBe(false);
    const ok = parseCoupon({ ...base, offer_type: "fixed", discount_amount: "15.5", min_spend: "50", code: "SAVE15", expires_at: FUTURE }, NOW);
    expect(ok.ok && ok.value).toMatchObject({ discount: { unit: "amount", amountMinor: 1550, currency: "USD" }, minSpend: { amountMinor: 5000 }, code: "SAVE15" });
  });
  it("converts dollars to cents without floating-point error", () => {
    const r = parseDeal({ store_slug: "s", title: "T", product_name: "P", destination_url: "https://shop.example/p", price_original: "19.99", price_sale: "0.1", status: "draft" }, NOW);
    expect(r.ok && r.value.price).toEqual({ currency: "USD", originalMinor: 1999, saleMinor: 10 });
    expect(parseDeal({ store_slug: "s", title: "T", product_name: "P", destination_url: "https://shop.example/p", price_sale: "$5", status: "draft" }, NOW).ok).toBe(false);
  });
  it("requires ISO date-times with a time zone, in the future, in order", () => {
    const base = { store_slug: "s", title: "T", offer_type: "sale", status: "published" };
    expect(parseCoupon({ ...base, expires_at: "2027-01-31" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, expires_at: "2027-01-31T10:00:00" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, expires_at: "2026-01-01T00:00:00Z" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, starts_at: FUTURE, expires_at: "2027-01-01T00:00:00Z" }, NOW).ok).toBe(false);
    expect(parseCoupon({ ...base, expires_at: FUTURE }, NOW).ok).toBe(true);
  });
  it("rejects a sale price above the original and an image without alt text", () => {
    const base = { store_slug: "s", title: "T", product_name: "P", destination_url: "https://shop.example/p", status: "draft" };
    expect(parseDeal({ ...base, price_original: "10", price_sale: "12" }, NOW).ok).toBe(false);
    expect(parseDeal({ ...base, image_alt: "A product" }, NOW).ok).toBe(false);
  });
  it("validates category slugs and two-level references", () => {
    expect(parseCategory({ name: "Home & Garden", status: "published" })).toMatchObject({ ok: true, value: { slug: "home-and-garden", order: 0 } });
    expect(parseCategory({ name: "X", slug: "Bad Slug", status: "published" }).ok).toBe(false);
    expect(parseStore({ name: "X", website_url: "https://x.example/", status: "draft", category_slugs: "a/b/c" }).ok).toBe(false);
  });
});

describe("loadImportText", () => {
  it("needs --type for CSV and rejects unknown types", () => {
    expect(loadImportText("name\nx", "csv")).toMatchObject({ ok: false });
    expect(loadImportText("name\nx", "csv", "merchants")).toMatchObject({ ok: false });
  });
  it("refuses reviews, verifications, votes and statistics", () => {
    for (const t of ["reviews", "verifications", "coupon_votes", "statistics"]) {
      expect(loadImportText("a\n1", "csv", t)).toMatchObject({ ok: false });
      expect(loadImportText(JSON.stringify({ [t]: [] }), "json")).toMatchObject({ ok: false });
    }
  });
  it("loads a JSON bundle, converting values to strings and arrays to | lists", () => {
    const r = loadImportText(JSON.stringify({ stores: [{ name: "S", aliases: ["A", "B"], featured_on_home: true, featured_order: 2 }] }), "json");
    expect(r).toEqual({ ok: true, input: { stores: [{ line: 1, values: { name: "S", aliases: "A|B", featured_on_home: "true", featured_order: "2" } }] } });
  });
  it("rejects invalid JSON and non-object records", () => {
    expect(loadImportText("{", "json")).toMatchObject({ ok: false });
    expect(loadImportText("[1]", "json", "stores")).toMatchObject({ ok: false });
  });
});

describe("templates", () => {
  it("each blank CSV template has exactly the documented columns", () => {
    for (const e of IMPORT_ENTITIES) {
      const { headers, rows } = parseCsv(readFileSync(`data/templates/${e}.csv`, "utf8"));
      expect(headers).toEqual(COLUMNS[e].map((c) => c.name));
      expect(rows).toEqual([]);
    }
  });
  it("the JSON template has every column of every entity", () => {
    const json = JSON.parse(readFileSync("data/templates/import-template.json", "utf8")) as Record<string, Record<string, string>[]>;
    for (const e of IMPORT_ENTITIES) expect(Object.keys(json[e]![0]!)).toEqual(COLUMNS[e].map((c) => c.name));
  });
});
