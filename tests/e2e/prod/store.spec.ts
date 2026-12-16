import { expect, test } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, waitForHydration } from "../helpers";

/**
 * Phase 4 store pages on the production build, against the development
 * database's published merchants (no offers are published yet).
 * READ-ONLY: redirects are checked with HEAD, which never records a click,
 * and the only feedback requests are ones rejected before any database write.
 */
const SHOTS = "docs/screenshots/phase4";

test("a published store page: H1, factual answer, Visit Store via /out/s/, noindex, no codes", async ({ page, request }) => {
  await page.goto("/store/nike/");
  await expect(page.getByRole("heading", { level: 1, name: "Nike Coupon Codes & Promo Codes" })).toBeVisible();
  await expect(page.locator("[data-direct-answer]")).toHaveText(
    "There are no active Nike coupon codes or deals on WorthACent right now. This page lists only offers we have published, each with its verification status.",
  );
  await expect(page).toHaveTitle("Nike Coupon Codes & Promo Codes | WorthACent");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0); // canonical at launch only (D-053)
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await expect(page.getByText("WorthACent may earn a commission when you buy through links on this site.").first()).toBeVisible();
  const visit = page.locator("[data-visit-store]");
  await expect(visit).toHaveAttribute("href", /^\/out\/s\/[0-9A-Za-z]{12}\/$/);
  await expect(visit).toHaveAttribute("rel", "nofollow sponsored noopener");
  const head = await request.head((await visit.getAttribute("href"))!, { maxRedirects: 0 });
  expect(head.status()).toBe(302);
  expect(head.headers()["location"]).toBe("https://www.nike.com/");
  expect(head.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  // Real merchants: no offers, ratings, verification counts or codes are shown.
  expect(await page.locator("main").innerText()).not.toMatch(/Verified \(last|Offers at a glance|\d(\.\d)? out of 5|\d+ reviews?\)|SAMPLE|Last verified/i);
  await expect(page.locator("[data-show-code], [data-coupon-code]")).toHaveCount(0);
});

test("store links are internal store and category pages or /out/ redirects only", async ({ page }) => {
  await page.goto("/store/best-buy/");
  await waitForHydration(page);
  const hrefs = await page.locator("main a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  // Phase 7: the store's reviews page and "Write a review" (which asks guests to sign in).
  for (const h of hrefs) expect(h).toMatch(/^(\/|\/store\/[a-z0-9-]+\/(?:reviews\/)?|\/category\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?|\/out\/s\/[0-9A-Za-z]{12}\/|\/submit-review\/\?store=[a-z0-9-]+|#[a-z-]+)$/);
  for (const h of hrefs.filter((x) => /reviews\/|submit-review/.test(x))) expect((await page.request.get(h)).status(), h).toBe(200);
  // Phase 5: breadcrumbs and the Categories list link to real category pages.
  const categories = [...new Set(hrefs.filter((h) => h.startsWith("/category/")))];
  expect(categories.length).toBeGreaterThan(0);
  for (const h of categories) expect((await page.request.get(h)).status(), h).toBe(200);
  const related = hrefs.filter((h) => /^\/store\//.test(h));
  expect(related.length).toBeGreaterThan(0);
  for (const h of related) expect((await page.request.get(h)).status(), h).toBe(200);
});

for (const width of [390, 1440]) {
  test(`store page ${width}px: no overflow, axe clean, no console errors, screenshot`, async ({ page }, info) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
    });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/store/nike/");
    await waitForHydration(page);
    await expect(page.locator("[data-store-loading]")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    expect(await axe(page)).toEqual([]);
    expect(problems).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/prod-store-nike-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    info.annotations.push({ type: "screenshot", description: `${SHOTS}/prod-store-nike-${width}.png` });
  });
}

test("an unknown or malformed offer id shows a notice, never a code", async ({ page }) => {
  for (const id of ["AAAAAAAAAAAA", "not-an-id", "<script>"]) {
    await page.goto(`/store/nike/?offer=${encodeURIComponent(id)}`);
    await expect(page.getByText("This offer is no longer available")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("unknown and unpublished stores render the not-found page with noindex", async ({ page }) => {
  await page.goto("/store/does-not-exist/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/not found|can.t find/i);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("outbound routes: unknown ids get a noindex 404; feedback rejects cross-site and unknown offers", async ({ request }) => {
  for (const path of ["/out/c/AAAAAAAAAAAA/", "/out/d/AAAAAAAAAAAA/", "/out/s/AAAAAAAAAAAA/", "/out/c/../../etc/"]) {
    const res = await request.head(path, { maxRedirects: 0 });
    expect([404, 308]).toContain(res.status());
  }
  const page404 = await request.get("/out/c/AAAAAAAAAAAA/", { maxRedirects: 0 });
  expect(page404.status()).toBe(404);
  expect(page404.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  const cross = await request.post("/api/offers/AAAAAAAAAAAA/vote/", { headers: { origin: "https://evil.example", "content-type": "application/json" }, data: { vote: "worked" } });
  expect(cross.status()).toBe(403);
  const unknown = await request.post("/api/offers/AAAAAAAAAAAA/vote/", { headers: { origin: "http://localhost:3200", "content-type": "application/json" }, data: { vote: "worked" } });
  expect(unknown.status()).toBe(404);
  expect(unknown.headers()["set-cookie"]).toBeUndefined();
});

test("the store preview does not exist in production", async ({ request }) => {
  for (const path of ["/dev/store/", "/dev/store/out/"]) expect((await request.get(path)).status(), path).toBe(404);
});
