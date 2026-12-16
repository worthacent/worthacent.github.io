import { describe, expect, it } from "vitest";
import { classifyStoreMatch, rankStoreMatches, searchTerms, storeKeyRegex, SEARCH_QUERY_MAX } from "@/features/search/match";
import {
  breadcrumbJsonLd,
  categoryDescription,
  categoryTitle,
  directoryMetadata,
  parsePageParam,
  storeItemListJsonLd,
  storesDirectoryDescription,
  storesDirectoryTitle,
} from "@/features/directory/seo";
import { buildStoreSearchKeys } from "@/lib/text";

const keys = (name: string, aliases: string[] = [], domain?: string) => buildStoreSearchKeys(name, aliases, domain);
const t = (q: string) => searchTerms(q)!;

describe("search terms", () => {
  it("normalizes case, diacritics and spacing, and caps the length", () => {
    expect(searchTerms("  Café   DU Monde ")).toEqual({ q: "cafe du monde", compact: "cafedumonde" });
    expect(searchTerms("Levi's")).toEqual({ q: "levi's", compact: "levis" });
    expect(searchTerms("x".repeat(500))!.q).toHaveLength(SEARCH_QUERY_MAX);
    expect(searchTerms("   ")).toBeNull();
  });

  it("builds an anchored, fully escaped database pattern", () => {
    expect(storeKeyRegex(t("a"))).toBe("^a");
    expect(storeKeyRegex(t("nike"))).toBe("^[^.]*(?:nike)");
    expect(storeKeyRegex(t(".*"))).toBe("^[^.]*(?:\\.\\*)");
    expect(storeKeyRegex(t("h&m"))).toBe("^[^.]*(?:h&m|hm)");
    // The pattern is valid and literal.
    expect(new RegExp(storeKeyRegex(t("(a|b)"))).test("(a|b)")).toBe(true);
    expect(new RegExp(storeKeyRegex(t("(a|b)"))).test("a")).toBe(false);
  });
});

describe("store matching (D-065)", () => {
  const nike = keys("Nike", [], "nike.com");
  const adidas = keys("Adidas", ["Three Stripes"], "adidas.com");
  const bh = keys("B&H Photo", [], "bhphotovideo.com");

  it("classifies exact, prefix, word and mid-word matches", () => {
    expect(classifyStoreMatch(nike, t("Nike"))).toBe("exact");
    expect(classifyStoreMatch(nike, t("nik"))).toBe("prefix");
    expect(classifyStoreMatch(nike, t("nike.com"))).toBe("exact");
    expect(classifyStoreMatch(adidas, t("stripes"))).toBe("word");
    expect(classifyStoreMatch(bh, t("photo"))).toBe("word");
    expect(classifyStoreMatch(adidas, t("dida"))).toBe("contains");
    // "bh photo" -> compact "bhphoto", which is a key itself.
    expect(classifyStoreMatch(bh, t("bh photo"))).toBe("exact");
    expect(classifyStoreMatch(nike, t("nike.co"))).toBe("prefix");
  });

  it("never matches the top-level domain or other text after a key's first dot", () => {
    expect(classifyStoreMatch(nike, t("com"))).toBeNull();
    expect(classifyStoreMatch(nike, t(".com"))).toBeNull();
    expect(classifyStoreMatch(nike, t("e.com"))).toBeNull();
    expect(classifyStoreMatch(bh, t("video"))).toBe("contains");
  });

  it("matches one-character queries by prefix only", () => {
    expect(classifyStoreMatch(adidas, t("a"))).toBe("prefix");
    expect(classifyStoreMatch(nike, t("k"))).toBeNull();
  });

  it("ranks by match quality, then active coupons, then name", () => {
    const rows = [
      { name: "Spring", searchKeys: keys("Spring"), activeCoupons: 9 },
      { name: "Ring Store", searchKeys: keys("Ring Store"), activeCoupons: 0 },
      { name: "Bright Rings", searchKeys: keys("Bright Rings"), activeCoupons: 1 },
      { name: "Earring Co", searchKeys: keys("Earring Co"), activeCoupons: 3 },
      { name: "Nothing", searchKeys: keys("Nothing"), activeCoupons: 5 },
    ];
    expect(rankStoreMatches(rows, t("ring")).map((r) => [r.name, r.match])).toEqual([
      ["Ring Store", "prefix"],
      ["Bright Rings", "word"],
      ["Spring", "contains"],
      ["Earring Co", "contains"],
    ]);
  });
});

describe("directory SEO (D-066)", () => {
  const og = { siteName: "WorthACent" };

  it("reads ?page strictly", () => {
    expect(parsePageParam(undefined, 1000)).toBe(1);
    expect(parsePageParam("2", 1000)).toBe(2);
    expect(parsePageParam(["3", "4"], 1000)).toBe(3);
    for (const bad of ["0", "-1", "1.5", "abc", "02", "", "1001"]) expect(parsePageParam(bad, 1000)).toBeNull();
  });

  it("writes factual titles and descriptions", () => {
    expect(storesDirectoryTitle(null, null, 1)).toBe("All Stores A–Z: Coupon Codes & Promo Codes");
    expect(storesDirectoryTitle("b", null, 2)).toBe("Stores starting with B: Coupons & Promo Codes, Page 2");
    expect(storesDirectoryTitle("0-9", null, 1)).toBe("Stores starting with a number: Coupons & Promo Codes");
    expect(storesDirectoryTitle(null, { name: "Beauty" }, 1)).toBe("Beauty Stores");
    expect(storesDirectoryDescription("n", 1)).toContain("1 store starting with N");
    expect(categoryTitle({ name: "Beauty" }, 1)).toBe("Beauty Coupons & Promo Codes");
    expect(categoryTitle({ name: "Beauty", seoTitle: "Beauty Deals" }, 3)).toBe("Beauty Deals, Page 3");
    expect(categoryDescription({ name: "Beauty" }, 3)).toContain("Browse 3 Beauty stores");
    expect(categoryDescription({ name: "Beauty", description: "x ".repeat(200) }, 3).length).toBeLessThanOrEqual(160);
  });

  it("emits canonicals and noindex only once the site is indexable", () => {
    const pre = directoryMetadata({ title: "T", description: "D", canonicalPath: "/stores/", noindex: true, indexable: false, siteUrl: "https://worthacent.com", defaultOpenGraph: og });
    expect(pre.alternates).toBeUndefined();
    expect(pre.robots).toBeUndefined();
    const live = directoryMetadata({ title: "T", description: "D", canonicalPath: "/stores/?page=2", indexable: true, siteUrl: "https://worthacent.com", defaultOpenGraph: og });
    expect(live.alternates).toEqual({ canonical: "https://worthacent.com/stores/?page=2" });
    expect(live.robots).toBeUndefined();
    const search = directoryMetadata({ title: "T", description: "D", canonicalPath: null, noindex: true, indexable: true, siteUrl: "https://worthacent.com", defaultOpenGraph: og });
    expect(search.alternates).toBeUndefined();
    expect(search.robots).toEqual({ index: false, follow: true });
  });

  it("builds JSON-LD from names and URLs only", () => {
    const crumbs = breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Stores", path: "/stores/" }], "https://worthacent.com") as { itemListElement: { item: string; position: number }[] };
    expect(crumbs.itemListElement.map((i) => [i.position, i.item])).toEqual([
      [1, "https://worthacent.com/"],
      [2, "https://worthacent.com/stores/"],
    ]);
    const list = storeItemListJsonLd("Stores", [{ name: "Nike", slug: "nike" }], "https://worthacent.com", 48);
    expect(list).toMatchObject({ "@type": "ItemList", numberOfItems: 1, itemListElement: [{ position: 49, url: "https://worthacent.com/store/nike/" }] });
    expect(JSON.stringify(list)).not.toMatch(/rating|offer|price/i);
  });
});
