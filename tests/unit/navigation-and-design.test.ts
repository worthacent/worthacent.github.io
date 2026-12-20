import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  accountLinks,
  DIRECTORY_LETTERS,
  entityHref,
  footerGroups,
  isRouteShown,
  letterA11yLabel,
  letterLabel,
  primaryNav,
  ROUTES,
  routeHref,
  submitLinks,
} from "@/config/navigation";
import { directoryBucket } from "@/lib/text";
import { pageWindow } from "@/components/ui/pagination";
import { initialsFor } from "@/components/ui/merchant-logo";

describe("navigation config (D-032)", () => {
  it("entity links: production URLs, or the development previews for sample data (Phase 6)", () => {
    expect(entityHref("store", { slug: "nike" })).toBe("/store/nike/");
    expect(entityHref("deal", { slug: "a-deal" })).toBe("/deal/a-deal/");
    expect(entityHref("subcategory", { slug: "fashion", subcategory: "shoes" })).toBe("/category/fashion/shoes/");
    expect(entityHref("store", { slug: "sample-x" }, { includePlanned: true })).toBe("/dev/store/");
    expect(entityHref("deal", { slug: "sample-x" }, { includePlanned: true })).toBe("/dev/deals/?view=deal");
    expect(entityHref("category", { slug: "sample-x" }, { includePlanned: true })).toBe("/dev/directory/?view=category");
    expect(() => entityHref("store", { slug: "Bad Slug" })).toThrow();
  });

  it("in production mode shows no link whose page does not exist", () => {
    const unavailable = Object.entries(ROUTES).filter(([, r]) => !r.available).map(([id]) => id);
    const shown = [
      ...primaryNav().map((l) => l.id),
      ...submitLinks().map((l) => l.id),
      ...accountLinks().map((l) => l.id),
      ...footerGroups().flatMap((g) => g.links.map((l) => l.id)),
    ];
    for (const id of shown) expect(unavailable).not.toContain(id);
    // Phase 7: the Submit + menu, the account menu and the "Submit a coupon" footer link.
    expect(primaryNav().map((l) => l.id)).toEqual(["stores", "categories", "deals", "holidays"]);
    expect(submitLinks().map((l) => l.id)).toEqual(["submitDeal", "submitReview", "submitCoupon"]);
    expect(accountLinks().map((l) => l.id)).toEqual(["account", "accountProfile", "accountSaved", "accountCoupons", "accountDeals", "accountReviews", "accountNotifications"]);
    expect(footerGroups().map((g) => g.title)).toEqual(["Stores", "Categories", "Savings"]);
    expect(footerGroups().find((g) => g.title === "Savings")!.links.map((l) => l.id)).toEqual(["deals", "holidays", "studentDiscounts", "militaryDiscounts", "submitCoupon"]);
  });

  it("only pages built in Phases 1–8 are marked available (legal pages stay hidden; content pages 404 until a genuine article exists)", () => {
    expect(Object.entries(ROUTES).filter(([, r]) => r.available).map(([id]) => id)).toEqual([
      "home",
      "stores",
      "storesLetter",
      "store",
      "categories",
      "category",
      "subcategory",
      "deals",
      "deal",
      "storeReviews",
      "blog",
      "blogPost",
      "research",
      "author",
      "holidays",
      "holiday",
      "studentDiscounts",
      "militaryDiscounts",
      "search",
      "signIn",
      "account",
      "accountProfile",
      "register",
      "accountSaved",
      "accountCoupons",
      "accountDeals",
      "accountReviews",
      "accountNotifications",
      "submitDeal",
      "submitReview",
      "submitCoupon",
    ]);
  });

  it("the showcase (includePlanned) previews every planned item in the required order", () => {
    const opts = { includePlanned: true };
    expect(primaryNav(opts).map((l) => l.label)).toEqual(["Stores", "Categories", "Deals", "Holidays"]);
    expect(submitLinks(opts).map((l) => l.label)).toEqual(["Add a Hot Deal", "Write a Review", "Submit a Coupon"]);
    expect(footerGroups(opts).map((g) => g.title)).toEqual(["Stores", "Categories", "Savings", "Trust & Company"]);
    expect(isRouteShown("search", opts)).toBe(true);
  });

  it("every path matches MASTER_PROMPT §9 (lowercase, trailing slash)", () => {
    for (const r of Object.values(ROUTES)) expect(r.href).toMatch(/^\/([a-z0-9-]+\/|\{[a-z]+\}\/)*$/i);
    expect(ROUTES.store.href).toBe("/store/{slug}/");
    expect(ROUTES.stores.href).toBe("/stores/");
    expect(ROUTES.subcategory.href).toBe("/category/{slug}/{subcategory}/");
    expect(ROUTES.privacy.href).toBe("/privacy-policy/");
    expect(ROUTES.terms.href).toBe("/terms-and-conditions/");
  });

  it("routeHref fills params and rejects unsafe values", () => {
    expect(routeHref("store", { slug: "a-sample-store-1" })).toBe("/store/a-sample-store-1/");
    expect(routeHref("storesLetter", { letter: "0-9" })).toBe("/stores/0-9/");
    for (const bad of ["", "../x", "A", "a/b", "a b", "%2e"]) {
      expect(() => routeHref("store", { slug: bad })).toThrow();
    }
    expect(() => routeHref("store")).toThrow();
  });

  it("directory letters match directoryBucket and are labelled for assistive tech", () => {
    expect(DIRECTORY_LETTERS).toHaveLength(27);
    expect(DIRECTORY_LETTERS).toContain(directoryBucket("7-Eleven sample"));
    expect(DIRECTORY_LETTERS).toContain(directoryBucket("Zeta"));
    expect(letterLabel("0-9")).toBe("#");
    expect(letterA11yLabel("q")).toBe("Stores starting with Q");
    expect(letterA11yLabel("0-9")).toContain("#");
  });
});

describe("small UI helpers", () => {
  it("pageWindow keeps first, last and neighbours with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(4, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageWindow(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
    expect(pageWindow(1, 5)).toEqual([1, 2, "gap", 5]);
    expect(pageWindow(1, 4)).toEqual([1, 2, 3, 4]); // never a gap for a single page
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("initialsFor builds a fallback logo", () => {
    expect(initialsFor("A-Sample Store 1")).toMatch(/^[A-Z0-9]{1,2}$/);
    expect(initialsFor("")).toBeTruthy();
  });
});

/* ----------------------------- contrast tokens ---------------------------- */

const css = readFileSync("src/app/globals.css", "utf8");
function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m?.[1]) throw new Error(`token --color-${name} not found`);
  return m[1];
}
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

describe("design tokens meet WCAG 2.2 AA contrast", () => {
  const WHITE = "#ffffff";
  // [foreground, background, minimum ratio, where it is used]
  const textPairs: [string, string, number, string][] = [
    ["heading", "bg", 4.5, "headings and body"],
    ["body", "bg-alt", 4.5, "text on the footer band"],
    ["muted-strong", "bg", 4.5, "secondary text"],
    ["muted-strong", "bg-alt", 4.5, "footer links"],
    ["muted", "bg", 4.5, "hints on white"],
    ["muted-strong", "bg-alt", 4.5, "search placeholder (gray-filled input)"],
    ["brand-700", "bg", 4.5, "links"],
    ["brand-700", "bg-alt", 4.5, "links on the footer band"],
    ["brand-700", "brand-50", 4.5, "selected letter tab"],
    ["featured-text", "bg", 4.5, "featured text"],
    ["featured-fg", "featured-bg", 4.5, "warning alert, preview banner"],
    ["danger-fg", "danger-bg", 4.5, "error alert"],
    ["danger-fg", "bg", 4.5, "error messages"],
    ["success-fg", "success-bg", 4.5, "verified badge"],
    ["neutral-fg", "neutral-bg", 4.5, "neutral badge"],
    ["info-fg", "info-bg", 4.5, "info alert"],
  ];
  it.each(textPairs)("%s on %s ≥ %d:1 (%s)", (fg, bg, min, use) => {
    expect(contrast(token(fg), token(bg)), use).toBeGreaterThanOrEqual(min);
  });

  it.each([
    ["brand-700", 4.5, "primary button"],
    ["brand-900", 4.5, "primary button hover"],
    ["danger", 4.5, "danger button"],
  ] as const)("white text on %s ≥ %d:1 (%s)", (bg, min, use) => {
    expect(contrast(WHITE, token(bg)), use).toBeGreaterThanOrEqual(min);
  });

  // Form controls sit on white surfaces only (border-control on bg-alt is 2.85:1, so no control is placed on the footer band).
  it.each([
    ["border-control", "bg", "form control borders"],
    ["brand-500", "bg", "focus ring"],
    ["brand-500", "bg-alt", "focus ring on the footer band"],
  ] as const)("non-text %s on %s ≥ 3:1 (%s)", (fg, bg, use) => {
    expect(contrast(token(fg), token(bg)), use).toBeGreaterThanOrEqual(3);
  });
});
