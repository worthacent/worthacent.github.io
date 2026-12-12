import { describe, expect, it } from "vitest";
import {
  buildStoreSearchKeys,
  directoryBucket,
  escapeRegex,
  isValidSlug,
  normalizeCouponCode,
  normalizeDomain,
  normalizeSearchText,
  slugify,
} from "@/lib/text";
import { generatePublicId, isValidPublicId } from "@/lib/ids";

describe("slugs", () => {
  it("slugifies names, including diacritics and ampersands", () => {
    expect(slugify("Café & Co. ")).toBe("cafe-and-co");
    expect(slugify("  --Nike--  ")).toBe("nike");
    expect(slugify("1-800-Flowers.com")).toBe("1-800-flowers-com");
  });
  it("validates slugs", () => {
    expect(isValidSlug("nike")).toBe(true);
    expect(isValidSlug("old-navy")).toBe(true);
    expect(isValidSlug("Nike")).toBe(false);
    expect(isValidSlug("a--b")).toBe(false);
    expect(isValidSlug("-a")).toBe(false);
    expect(isValidSlug("a".repeat(101))).toBe(false);
  });
});

describe("search normalization", () => {
  it("normalizes case, diacritics and whitespace", () => {
    expect(normalizeSearchText("  Crème   BRÛLÉE ")).toBe("creme brulee");
  });
  it("escapes regex metacharacters so user input is matched literally", () => {
    const escaped = escapeRegex("a.b*c(d)[e]^$|?+\\");
    expect(new RegExp(`^${escaped}$`).test("a.b*c(d)[e]^$|?+\\")).toBe(true);
    expect(new RegExp(`^${escapeRegex(".")}`).test("x")).toBe(false);
  });
  it("builds store search keys from name, aliases and domain", () => {
    const keys = buildStoreSearchKeys("Old Navy", ["Gap Old Navy"], "oldnavy.gap.com");
    expect(keys).toEqual(expect.arrayContaining(["old navy", "oldnavy", "gap old navy", "oldnavy.gap.com"]));
    expect(keys).not.toContain("");
  });
  it("normalizes domains", () => {
    expect(normalizeDomain("https://www.Nike.com/us/")).toBe("nike.com");
    expect(normalizeDomain("nike.com")).toBe("nike.com");
    expect(normalizeDomain("localhost")).toBeUndefined();
    expect(normalizeDomain("::::")).toBeUndefined();
  });
  it("assigns A–Z directory buckets", () => {
    expect(directoryBucket("Nike")).toBe("n");
    expect(directoryBucket("Éclair Shop")).toBe("e");
    expect(directoryBucket("1-800-Flowers")).toBe("0-9");
    expect(directoryBucket("@home")).toBe("0-9");
  });
  it("normalizes coupon codes for duplicate detection", () => {
    expect(normalizeCouponCode(" save 20 ")).toBe("SAVE20");
  });
});

describe("public IDs", () => {
  it("generates 12-char base62 IDs that validate", () => {
    const ids = new Set(Array.from({ length: 1000 }, generatePublicId));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(isValidPublicId(id)).toBe(true);
  });
  it("rejects malformed or injected IDs", () => {
    for (const bad of ["", "short", "abcdefghijk!", "abcdefghijklm", { $ne: null }, ["abcdefghijkl"], null, 123]) {
      expect(isValidPublicId(bad)).toBe(false);
    }
  });
});
