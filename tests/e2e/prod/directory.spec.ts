import { expect, test } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration } from "../helpers";

/**
 * Phase 5 directories, category pages and search on the production build,
 * against the development database's 19 published merchants and 33
 * categories (no offers). READ-ONLY: only GET requests; without a trusted
 * proxy configuration the search rate limiter records nothing (D-040).
 */
const SHOTS = "docs/screenshots/phase5";

function collectProblems(page: import("@playwright/test").Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}

const PAGES = [
  ["stores", "/stores/", "All stores A–Z"],
  ["stores-n", "/stores/n/", "Stores starting with N"],
  ["categories", "/categories/", "All categories"],
  ["search-ike", "/search/?q=ike", "Results for “ike”"],
  ["search-none", "/search/?q=zzqqxx", "Results for “zzqqxx”"],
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

test("All Stores: the 19 published merchants, A–Z links only to letters with stores, real store pages", async ({ page, request }) => {
  await page.goto("/stores/");
  const main = page.locator("main");
  await expect(main.getByText(/^19 stores\./)).toBeVisible();
  const cards = main.locator("a[href^='/store/']");
  await expect(cards).toHaveCount(19);
  // No offers are published: every card says so; nothing is invented.
  await expect(main.getByText("No active codes right now")).toHaveCount(19);
  expect(await main.innerText()).not.toMatch(/Best verified|Last verified|\d+ verified/);
  const letters = page.getByRole("navigation", { name: "Stores by letter", exact: true });
  for (const href of await letters.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
    if (href === "/stores/") continue;
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
    expect(await res.text(), href).not.toContain("No stores here yet");
  }
  for (const href of (await cards.evaluateAll((as) => as.map((a) => a.getAttribute("href")!))).slice(0, 4)) {
    expect((await request.get(href)).status(), href).toBe(200);
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0); // canonical at launch only (D-053)
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
});

test("category filter on /stores/ and the category pages list the same stores", async ({ page }) => {
  await page.goto("/categories/");
  const first = page.locator("main h2 a").first();
  const name = (await first.innerText()).trim();
  const href = (await first.getAttribute("href"))!;
  expect(href).toMatch(/^\/category\/[a-z0-9-]+\/$/);
  await first.click();
  await expect(page).toHaveURL(href);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${name} coupons & promo codes`);
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs.getByRole("link", { name: "Categories" })).toHaveAttribute("href", "/categories/");
  const onCategory = await page.locator("main a[href^='/store/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")).sort());
  expect(onCategory.length).toBeGreaterThan(0);
  await page.getByRole("link", { name: `${name} stores A–Z` }).click();
  await expect(page).toHaveURL(/\/stores\/\?category=/);
  const onDirectory = await page.locator("main a[href^='/store/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")).sort());
  expect(onDirectory).toEqual(onCategory);
  // A subcategory resolves inside its parent and links back to it.
  await page.goto(href);
  const sub = page.getByRole("navigation", { name: /subcategories$/ }).getByRole("link").first();
  const subHref = (await sub.getAttribute("href"))!;
  expect(subHref.startsWith(href)).toBe(true);
  await sub.click();
  await expect(page).toHaveURL(subHref);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name })).toHaveAttribute("href", href);
});

test("search: mid-word matches, no top-level-domain matches, honest no-results, special characters", async ({ page }) => {
  await page.goto("/search/?q=ike");
  await expect(page.locator("main a[href='/store/nike/']")).toBeVisible();
  await page.goto("/search/?q=com");
  await expect(page.getByText("No store names or websites match “com”.")).toBeVisible();
  await page.goto("/search/?q=zzqqxx");
  await expect(page.getByRole("heading", { name: "We couldn't find a match for “zzqqxx”" })).toBeVisible();
  await expect(page.locator("main a[href^='/store/']")).toHaveCount(0);
  for (const q of [".*", "(", "<script>", "%"]) {
    const res = await page.goto(`/search/?q=${encodeURIComponent(q)}`);
    expect(res!.status(), q).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Results for “${q}”`);
  }
});

test("header search: suggestions include mid-word matches; Enter opens the results page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForHydration(page);
  const box = page.locator("header").getByRole("combobox");
  await box.fill("ike");
  await expect(page.getByRole("option", { name: /Nike/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /See all results/ })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL("/search/?q=ike");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Results for “ike”");
});

test("header menus: Stores lists letters and links to the directory; Categories links to category pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForHydration(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("button", { name: "Stores" }).click();
  const all = page.getByRole("link", { name: "View all stores" }).filter({ visible: true }).first();
  await expect(all).toHaveAttribute("href", "/stores/");
  await nav.getByRole("button", { name: "Categories" }).click();
  const cat = page.locator("a[href^='/category/']").filter({ visible: true }).first();
  await expect(cat).toBeVisible();
  const href = (await cat.getAttribute("href"))!;
  expect((await page.request.get(href)).status(), href).toBe(200);
});

test("unknown letters, categories and bad page numbers show the not-found page (noindex)", async ({ page }) => {
  // Soft 404: HTTP status 200 until the Phase 10 proxy fix (D-064); the page is noindex and says so.
  for (const path of ["/stores/zz/", "/category/no-such-category/", "/category/no-such/child/", "/stores/?page=99", "/stores/?page=abc", "/search/?q=nike&page=0"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(/not found|could not be found|doesn.t exist/i);
  }
});
