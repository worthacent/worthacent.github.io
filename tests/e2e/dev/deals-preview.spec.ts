import { expect, test } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development-only deals, holidays and special discount preview (/dev/deals/,
 * Phase 6): the production components with FICTIONAL "Sample" stores, deals
 * and coupons (never in MongoDB). Every link must reach a working page.
 */
const BASE = "/dev/deals/";
const SHOTS = "docs/screenshots/phase6";

const VIEWS = [
  ["deals", "", "Today's deals"],
  ["deals-filtered", "?category=sample-electronics&sort=discount", "Sample Electronics deals"],
  ["deal", "?view=deal", "Sample deal: wireless headphones with noise cancelling"],
  ["deal-ended", "?view=deal&expired=1", "Sample deal: wireless headphones with noise cancelling"],
  ["holidays", "?view=holidays", "Holiday and seasonal shopping calendar"],
  ["holiday", "?view=holiday&slug=black-friday", /^Black Friday 20\d\d: coupons and deals$/],
  ["student", "?view=student", "Student discounts"],
  ["deals-empty", "?state=empty", "Today's deals"],
] as const;

for (const [name, query, h1] of VIEWS) {
  const widths = name === "deals" || name === "deal" ? WIDTHS : ([390, 1440] as const);
  for (const width of widths) {
    test(`${name} ${width}px: no overflow, touch targets, axe, screenshot`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${BASE}${query}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      await waitForHydration(page);
      await expectNoHorizontalOverflow(page);
      expect(await smallTargets(page, "main", 44)).toEqual([]);
      expect(await axe(page, "main")).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/preview-${name}-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    });
  }
}

test("filters, sorting and pagination move between real preview URLs", async ({ page }) => {
  await page.goto(BASE);
  await expect(page.getByText("Showing 1–24 of 60")).toBeVisible();
  await page.getByRole("navigation", { name: "Pagination" }).getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL(`${BASE}?page=2`);
  await expect(page.getByText("Showing 25–48 of 60")).toBeVisible();
  await page.getByRole("navigation", { name: "Filter deals by price" }).getByRole("link", { name: "Under $25" }).click();
  await expect(page).toHaveURL(`${BASE}?price=under-25`);
  await page.getByRole("navigation", { name: "Sort deals" }).getByRole("link", { name: "Price: low to high" }).click();
  await expect(page).toHaveURL(`${BASE}?price=under-25&sort=price-low`);
  await page.getByRole("link", { name: "Clear all" }).click();
  await expect(page).toHaveURL(BASE);
});

test("every link in a preview view reaches a working page (no planned or sample production URLs)", async ({ page, request }) => {
  for (const query of ["", "?view=deal", "?view=holiday&slug=black-friday", "?view=student"]) {
    await page.goto(`${BASE}${query}`);
    const hrefs = [...new Set(await page.locator("main a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")!)))];
    expect(hrefs.length, query).toBeGreaterThan(0);
    for (const href of hrefs) {
      // Sample slugs must never point at production routes that would 404.
      expect(href, query).not.toMatch(/^\/(?:deal|store)\/sample/);
      expect((await request.get(href)).status(), `${query} → ${href}`).toBe(200);
    }
  }
});

test("Get Deal opens the redirect preview in a new tab; nothing is recorded", async ({ page, context }) => {
  await page.goto(`${BASE}?view=deal`);
  await waitForHydration(page);
  const [tab] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: /^Get Deal:/ }).click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toContain("/dev/store/out/?deal=SmplDealPage01");
  await expect(tab.getByRole("heading", { name: "Merchant redirect preview" })).toBeVisible();
});

test("the ended deal has no Get Deal and points to current offers", async ({ page }) => {
  await page.goto(`${BASE}?view=deal&expired=1`);
  await expect(page.getByText("This deal has ended")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Get Deal:/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Show code:/ })).toHaveCount(0);
});

test("the homepage preview's deal cards open the deal preview", async ({ page }) => {
  await page.goto("/dev/home/");
  // Deal cards (not the codeless coupon cards, which open the store preview).
  expect(await page.locator("main a[href='/dev/deals/?view=deal']").count()).toBeGreaterThan(0);
  await expect(page.locator("main a[href^='/deal/'], main a[href^='/store/']")).toHaveCount(0);
});
