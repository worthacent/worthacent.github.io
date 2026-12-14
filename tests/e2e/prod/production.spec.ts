import { expect, test } from "@playwright/test";
import { axe, axeBestPractice, expectNoHorizontalOverflow, SHOTS, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/** Production build (`next start`): what visitors actually get today. */

test("the component showcase does not exist in production (404)", async ({ request }) => {
  for (const path of ["/dev/components/", "/dev/components", "/dev/"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect([404, 308]).toContain(res.status());
    if (res.status() === 308) expect((await request.get(path)).status()).toBe(404);
  }
});

test("security headers are sent", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["x-frame-options"] ?? h["content-security-policy"]).toBeTruthy();
});

test("the SVG icon is served", async ({ request }) => {
  const res = await request.get("/icon.svg");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/svg+xml");
});

for (const width of WIDTHS) {
  test(`home ${width}px: no overflow, no links to unbuilt pages, screenshot`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Every cent counts." })).toBeVisible();
    await waitForHydration(page);
    await expectNoHorizontalOverflow(page);
    const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    // Only the logo and the skip link exist today: no placeholder or broken destinations.
    expect(new Set(hrefs)).toEqual(new Set(["/", "#content"]));
    await expect(page.getByRole("button")).toHaveCount(0);
    expect(await smallTargets(page, "header", 44)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/prod-home-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  });
}

test("home: noindex while the site has no real content, lang and title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page).toHaveTitle("WorthACent: Every cent counts.");
});

test("home: axe WCAG 2.2 A/AA at 390px and 1440px", async ({ page }, info) => {
  const results: Record<string, unknown> = {};
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    results[`wcag-${width}`] = await axe(page);
    results[`bestPractice-${width}`] = await axeBestPractice(page);
  }
  await info.attach("axe-prod-home", { body: JSON.stringify(results, null, 2), contentType: "application/json" });
  expect(results["wcag-390"]).toEqual([]);
  expect(results["wcag-1440"]).toEqual([]);
});

test("unknown URL: 404 page with site chrome, noindex, axe clean", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const res = await page.goto("/no-such-page/");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "WorthACent home" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    expect(await axe(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/prod-404-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  }
});

test("planned routes are not served", async ({ request }) => {
  for (const path of ["/stores/", "/deals/", "/login/", "/submit-deal/", "/store/sample/"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
