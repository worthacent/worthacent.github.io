import { expect, test } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration } from "../helpers";

/**
 * Phase 6 deals, holidays and special discount pages on the production build,
 * against the development database (19 published merchants, no coupons or
 * deals yet). READ-ONLY: only GET requests. The pages must be honest about
 * having no offers: nothing is invented or padded.
 */
const SHOTS = "docs/screenshots/phase6";

function collectProblems(page: import("@playwright/test").Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}

const PAGES = [
  ["deals", "/deals/", "Today's deals"],
  ["holidays", "/holidays/", "Holiday and seasonal shopping calendar"],
  ["holiday-christmas", "/holidays/christmas/", /^Christmas 20\d\d$/],
  ["student", "/student-discounts/", "Student discounts"],
  ["military", "/military-discounts/", "Military discounts"],
] as const;

for (const [name, path, h1] of PAGES) {
  for (const width of [390, 1440]) {
    test(`${name} ${width}px: H1, no overflow, touch targets, axe, no console errors, screenshot`, async ({ page }) => {
      const problems = collectProblems(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      await waitForHydration(page);
      await expect(page.locator("[data-directory-loading]")).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expectNoHorizontalOverflow(page);
      expect(await smallTargets(page, "main", 44)).toEqual([]);
      expect(await axe(page)).toEqual([]);
      expect(problems).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/prod-${name}-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    });
  }
}

test("deals: with no published deals, the page says so and invents nothing", async ({ page }) => {
  await page.goto("/deals/");
  const main = page.locator("main");
  await expect(main.getByText("No live deals match this view right now.")).toBeVisible();
  await expect(main.getByRole("heading", { name: "No live deals yet" })).toBeVisible();
  await expect(main.locator("article")).toHaveCount(0);
  await expect(main.getByRole("heading", { name: /hottest/i })).toHaveCount(0);
  // Store and category filters appear only for stores and categories that have live deals.
  await expect(page.getByRole("navigation", { name: "Filter deals by store" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Filter deals by category" })).toHaveCount(0);
});

test("holidays: the calculated calendar links every occasion to a working page", async ({ page }) => {
  await page.goto("/holidays/");
  const links = await page.locator("main a[href^='/holidays/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(links.length).toBe(17);
  for (const href of links) expect((await page.request.get(href)).status(), href).toBe(200);
  // No offers are linked yet: every card says "Date and shopping guide".
  await expect(page.locator("main").getByText("Date and shopping guide")).toHaveCount(17);
});

test("header: the Deals link and the Holidays menu lead to the new pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForHydration(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Deals" })).toHaveAttribute("href", "/deals/");
  await nav.getByRole("button", { name: "Holidays" }).click();
  const all = page.getByRole("link", { name: /all holidays/i });
  await expect(all).toHaveAttribute("href", "/holidays/");
  const footer = page.locator("footer");
  for (const [label, href] of [
    ["Hot deals", "/deals/"],
    ["Holidays", "/holidays/"],
    ["Student discounts", "/student-discounts/"],
    ["Military discounts", "/military-discounts/"],
  ]) {
    await expect(footer.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
});

test("unknown deals, holidays and invalid filters show the not-found page (noindex)", async ({ page }) => {
  // Soft 404: HTTP status 200 until the Phase 10 proxy fix (D-064); the page is noindex and says so.
  for (const path of ["/deal/no-such-deal/", "/holidays/no-such-holiday/", "/deals/?price=cheap", "/deals/?store=no-such-store", "/deals/?page=2", "/deals/?sort=random"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(/not found|could not be found|doesn.t exist/i);
  }
});
