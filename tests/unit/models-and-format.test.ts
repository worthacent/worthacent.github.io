import { describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import { computeDiscountPercent } from "@/features/deals/model";
import { couponDocSchema, UNVERIFIED_SUMMARY } from "@/features/coupons/model";
import { clickEventDocSchema } from "@/features/clicks/model";
import { redirectDocSchema } from "@/features/admin/model";
import { formatDate, formatMoney, formatMonthYear } from "@/lib/format";
import { clampLimit } from "@/lib/db/model-helpers";
import { COLLECTION_NAMES } from "@/lib/db/collections";
import { VALIDATORS } from "@/lib/db/validators";
import { indexDefinitions } from "@/lib/db/indexes";

const now = new Date("2026-12-12T12:00:00Z");

describe("deal discount percentage", () => {
  it("is computed only from valid prices, and floored", () => {
    expect(computeDiscountPercent(10000, 7500)).toBe(25);
    expect(computeDiscountPercent(3765, 2892)).toBe(23); // 23.18% floored
    expect(computeDiscountPercent(undefined, 500)).toBeUndefined();
    expect(computeDiscountPercent(500, undefined)).toBeUndefined();
    expect(computeDiscountPercent(500, 500)).toBeUndefined();
    expect(computeDiscountPercent(500, 600)).toBeUndefined();
    expect(computeDiscountPercent(0, 0)).toBeUndefined();
    expect(computeDiscountPercent(10.5, 5)).toBeUndefined();
  });
});

describe("coupon document schema", () => {
  const base = {
    _id: new ObjectId(),
    offerId: "Abc123Def456",
    storeId: new ObjectId(),
    offerType: "percent",
    title: "20% off sitewide",
    appliesTo: "storewide",
    stacking: "unknown",
    status: "published",
    verification: UNVERIFIED_SUMMARY,
    featured: false,
    staffPick: false,
    source: "admin",
    createdAt: now,
    updatedAt: now,
  } as const;

  it("accepts a valid coupon", () => {
    expect(couponDocSchema.safeParse({ ...base, code: "SAVE20", codeNormalized: "SAVE20", discount: { unit: "percent", value: 20 } }).success).toBe(true);
  });
  it("rejects a title over 100 characters (§18)", () => {
    expect(couponDocSchema.safeParse({ ...base, title: "x".repeat(101) }).success).toBe(false);
  });
  it("rejects code without codeNormalized, inverted dates, unknown fields and unsafe URLs", () => {
    expect(couponDocSchema.safeParse({ ...base, code: "SAVE20" }).success).toBe(false);
    expect(couponDocSchema.safeParse({ ...base, startsAt: now, expiresAt: new Date(now.getTime() - 1) }).success).toBe(false);
    expect(couponDocSchema.safeParse({ ...base, usesToday: 22 }).success).toBe(false);
    expect(couponDocSchema.safeParse({ ...base, destinationUrl: "javascript:alert(1)" }).success).toBe(false);
  });
  it("rejects percentages over 100", () => {
    expect(couponDocSchema.safeParse({ ...base, discount: { unit: "percent", value: 120 } }).success).toBe(false);
  });
});

describe("click events never carry personal data", () => {
  it("rejects ip / userAgent fields", () => {
    const ok = { _id: new ObjectId(), type: "coupon_reveal", storeId: new ObjectId(), destinationKind: "store_url", createdAt: now };
    expect(clickEventDocSchema.safeParse(ok).success).toBe(true);
    expect(clickEventDocSchema.safeParse({ ...ok, ip: "203.0.113.9" }).success).toBe(false);
    expect(clickEventDocSchema.safeParse({ ...ok, userAgent: "x" }).success).toBe(false);
  });
  it("validator closes the collection to extra fields", () => {
    expect(VALIDATORS.click_events.additionalProperties).toBe(false);
  });
});

describe("redirects are internal only", () => {
  const base = { _id: new ObjectId(), fromPath: "/old/", toPath: "/store/nike/", statusCode: 301, active: true, createdAt: now, updatedAt: now };
  it("accepts internal paths and rejects external or protocol-relative targets", () => {
    expect(redirectDocSchema.safeParse(base).success).toBe(true);
    expect(redirectDocSchema.safeParse({ ...base, toPath: "https://evil.example/" }).success).toBe(false);
    expect(redirectDocSchema.safeParse({ ...base, toPath: "//evil.example/" }).success).toBe(false);
    expect(redirectDocSchema.safeParse({ ...base, toPath: "/old/" }).success).toBe(false);
  });
});

describe("US formatting", () => {
  it("formats USD from integer cents", () => {
    expect(formatMoney(1999, "USD")).toBe("$19.99");
    expect(formatMoney(123456789, "USD")).toBe("$1,234,567.89");
    expect(formatMoney(0, "USD")).toBe("$0.00");
  });
  it("formats dates in US style in America/New_York", () => {
    expect(formatDate(new Date("2026-12-31T23:30:00Z"))).toBe("Dec 31, 2026"); // 6:30 PM EST
    // 03:30 UTC on Jan 1 is still Dec 31 in New York.
    expect(formatDate(new Date("2027-01-01T03:30:00Z"))).toBe("Dec 31, 2026");
    expect(formatMonthYear(now)).toBe("December 2026");
    expect(formatMonthYear(new Date("2027-01-01T03:30:00Z"))).toBe("December 2026");
  });
});

describe("query bounds", () => {
  it("clamps page sizes", () => {
    expect(clampLimit(undefined, 20, 100)).toBe(20);
    expect(clampLimit(10_000, 20, 100)).toBe(100);
    expect(clampLimit(-5, 20, 100)).toBe(1);
    expect(clampLimit(Number.NaN, 20, 100)).toBe(20);
  });
});

describe("schema registry consistency", () => {
  it("every collection has a validator and an index list, and index names are unique", () => {
    const idx = indexDefinitions({ clickRetentionDays: 90 });
    for (const name of COLLECTION_NAMES) {
      expect(VALIDATORS[name], name).toBeDefined();
      expect(idx[name], name).toBeDefined();
      const names = idx[name].map((i) => i.name);
      expect(new Set(names).size, name).toBe(names.length);
      for (const n of names) expect(n, name).toBeTruthy();
    }
  });
  it("click retention TTL follows the configured days", () => {
    const ttl = indexDefinitions({ clickRetentionDays: 45 }).click_events.find((i) => i.name === "retention_ttl");
    expect(ttl?.expireAfterSeconds).toBe(45 * 86_400);
  });
});
