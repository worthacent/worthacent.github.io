import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadImportText } from "@/features/import/load";
import { parseCategory, parseStore } from "@/features/import/rows";
import { REFERENCE_CATEGORIES, REFERENCE_LOGO_SLUGS, REFERENCE_STORES, referenceNav, referenceView } from "@/app/dev/home/reference/_data";

const RESEARCH = path.resolve("data/research/merchant-candidates-import.json");
const LOGO_DIR = path.resolve("src/app/dev/home/reference/_logos");

describe("real reference data (D-055)", () => {
  it("the research import file passes the import tool's own row checks", () => {
    const loaded = loadImportText(readFileSync(RESEARCH, "utf8"), "json");
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const cats = loaded.input.categories ?? [];
    const stores = loaded.input.stores ?? [];
    expect(cats.every((r) => parseCategory(r.values).ok)).toBe(true);
    expect(stores.every((r) => parseStore(r.values).ok)).toBe(true);
    // Every reference resolves inside the file (parent or parent/child).
    const keys = new Set(cats.map((c) => (c.values.parent_slug ? `${c.values.parent_slug}/${c.values.slug}` : c.values.slug)));
    for (const s of stores) for (const ref of s.values.category_slugs.split("|")) expect(keys.has(ref), ref).toBe(true);
    // Nothing is published by an import of this file.
    expect([...cats, ...stores].every((r) => r.values.status === "draft")).toBe(true);
  });

  it("holds Etsy and makes no commercial claims in descriptions", () => {
    expect(REFERENCE_STORES).toHaveLength(19);
    expect(REFERENCE_STORES.some((s) => /etsy/i.test(s.name))).toBe(false);
    for (const s of REFERENCE_STORES) {
      expect(s.description.length, s.name).toBeGreaterThan(20);
      expect(s.description, s.name).not.toMatch(/%|\$|coupon|promo|discount|deal|save|savings|free|verified|partner|official partner|best price|cheap/i);
      expect(s.domain, s.name).toMatch(/^[a-z0-9.-]+\.[a-z]+$/);
    }
  });

  it("categories are real names with subcategories, never placeholders", () => {
    const names = REFERENCE_CATEGORIES.flatMap((c) => [c.name, ...c.children.map((k) => k.name)]);
    expect(names.length).toBeGreaterThan(20);
    expect(names.join(" ")).not.toMatch(/sample|example|placeholder/i);
  });

  it("the view shows no offer, verification, statistics, activity or review sections", () => {
    const view = referenceView();
    expect(view.activity).toBeNull();
    expect(view.stats).toBeNull();
    expect(view.popularStores).toBeNull();
    expect(view.bestCoupons).toBeNull();
    expect(view.hottestPicks).toBeNull();
    expect(view.latestDeals).toBeNull();
    expect(view.reviews).toBeNull();
    expect(view.howWeVerify).toBeNull();
    const cards = view.categories!.flatMap((c) => c.stores);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect(c.profile?.description).toBeTruthy();
      expect([c.activeCoupons, c.verifiedCoupons, c.bestOfferLabel, c.lastVerifiedAt]).toEqual([0, 0, undefined, undefined]);
    }
  });

  it("menus use real stores, real categories and dated upcoming holidays", () => {
    const nav = referenceNav(new Date("2026-12-14T15:00:00Z"));
    expect(nav.stores).toHaveLength(19);
    expect(nav.categories.map((c) => c.name)).toContain("Sportswear & Shoes");
    expect(nav.holidays[0]).toEqual({ name: "Christmas", slug: "christmas", when: "Fri, Dec 25" });
    expect(nav.holidays.every((h) => h.when)).toBe(true);
  });

  it("only logos recorded as approved for this preview exist, and each SVG is safe", () => {
    const files = readdirSync(LOGO_DIR).sort();
    expect(files).toEqual(
      ["adidas", "b-h-photo", "best-buy", "chewy", "ebay", "hp", "new-balance", "nike", "puma", "sephora", "staples", "target", "the-home-depot", "ulta-beauty", "under-armour", "walmart", "wayfair"].map(
        (f) => `${f}.svg`,
      ),
    );
    expect(REFERENCE_LOGO_SLUGS).toHaveLength(17);
    // Still pending: Lenovo (only the China-market lockup is free) and Newegg (non-free).
    expect(REFERENCE_LOGO_SLUGS).not.toContain("lenovo");
    expect(REFERENCE_LOGO_SLUGS).not.toContain("newegg");
    for (const f of files) {
      const svg = readFileSync(path.join(LOGO_DIR, f), "utf8");
      expect(svg, f).toMatch(/<svg[\s>]/);
      expect(svg, f).not.toMatch(/<script|\son[a-z]+\s*=|<foreignObject|<image\b|<!ENTITY|<!DOCTYPE/i);
      expect(svg, f).not.toMatch(/(?:xlink:)?href\s*=\s*["'](?!#)/i);
      expect(svg, f).not.toMatch(/url\(\s*["']?(?!#)/i);
    }
  });
});

describe("reference preview follows the production category-tab rules (D-059)", () => {
  it("shows the same 7 tabs and store counts as the integration test of loadCategories", () => {
    const tabs = referenceView().categories ?? [];
    expect(tabs.map((t) => `${t.name}:${t.stores.length}`)).toEqual([
      "Sportswear & Shoes:5",
      "Electronics:8",
      "Beauty:3",
      "Home & Furniture:3",
      "Home Improvement:2",
      "Department Stores:2",
      "Pet Supplies:2",
    ]);
    // Best Buy is linked only to Home Improvement > Appliances, and still counts for Home Improvement.
    expect(tabs.find((t) => t.slug === "home-improvement")?.stores.map((s) => s.name)).toEqual(["Best Buy", "The Home Depot"]);
  });

  it("the initials view sends no merchant logo", () => {
    const v = referenceView({ logos: false });
    expect([...(v.categories ?? []).flatMap((c) => c.stores), ...(v.chips ?? [])].every((s) => !s.logoUrl)).toBe(true);
  });
});
