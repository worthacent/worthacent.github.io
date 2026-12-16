import { expect, test } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development-only directory and search preview (/dev/directory/, Phase 5):
 * the production directory, category and search components with FICTIONAL
 * "Sample" stores, counts and coupons (never in MongoDB).
 */
const BASE = "/dev/directory/";
const SHOTS = "docs/screenshots/phase5";

const VIEWS = [
  ["stores", "", "All stores A–Z"],
  ["letter", "?view=letter&letter=a", "Stores starting with A"],
  ["categories", "?view=categories", "All categories"],
  ["category", "?view=category", "Sample Apparel coupons & promo codes"],
  ["subcategory", "?view=subcategory", "Sample Shoes coupons & promo codes"],
  ["search", "?view=search&q=sample", "Results for “sample”"],
  ["no-results", "?view=search&q=zzzz", "Results for “zzzz”"],
  ["stores-empty", "?state=empty", "All stores A–Z"],
] as const;

for (const [name, query, h1] of VIEWS) {
  const widths = name === "stores" || name === "category" || name === "search" ? WIDTHS : ([390, 1440] as const);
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

test("pagination and the A–Z nav move between real preview URLs", async ({ page }) => {
  await page.goto(BASE);
  await expect(page.getByText("Showing 1–48 of 60")).toBeVisible();
  await page.getByRole("navigation", { name: "Pagination" }).getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL(`${BASE}?view=stores&page=2`);
  await expect(page.getByText("Showing 49–60 of 60")).toBeVisible();
  await page.getByRole("navigation", { name: "Stores by letter", exact: true }).getByRole("link", { name: "Stores starting with C" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stores starting with C");
  await expect(page.locator("main a[href='/dev/store/']")).toHaveCount(10);
});

test("the search form submits a GET search, and figures shown are labelled samples", async ({ page }) => {
  await page.goto(`${BASE}?view=search`);
  await waitForHydration(page);
  await page.getByRole("searchbox").fill("supply");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Results for “supply”");
  await expect(page.locator("main").getByRole("status")).toHaveText("6 stores found.");
  await expect(page.getByRole("note")).toContainText("fictional sample stores");
});
