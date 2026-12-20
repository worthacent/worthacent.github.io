import { expect, test } from "@playwright/test";
import { axe, axeBestPractice, expectNoHorizontalOverflow, SHOTS, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Production build (`next start`): what visitors actually get today.
 * The homepage READS the database configured in .env.local (no writes). Since
 * 2026-12-15 the development database holds the 19 published researched
 * merchants and 33 categories, with no offers (D-058 to D-060): the only data
 * section is "Stores by category" (7 tabs), with factual profile cards and no
 * links to unbuilt pages. With an empty database the hero alone is shown;
 * both states are accepted, everything else is not.
 */
const H1 = "Find Coupon Codes, Promo Codes & Shopping Deals";

test("the component showcase and the homepage preview do not exist in production (404)", async ({ request }) => {
  for (const path of ["/dev/components/", "/dev/components", "/dev/", "/dev/home/", "/dev/home/?state=empty", "/dev/home/reference/"]) {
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

/** Every brand file the site serves (D-056), with its expected type. */
const BRAND_FILES: [string, string][] = [
  ["/favicon.ico", "image/x-icon"],
  ...[16, 32, 48, 64, 256].map((s): [string, string] => [`/brand/favicons/favicon-${s}x${s}.png`, "image/png"]),
  ...[120, 152, 167, 180].map((s): [string, string] => [`/brand/apple/apple-touch-icon-${s}x${s}.png`, "image/png"]),
  ...["light", "dark"].flatMap((t) => ["400x100", "600x150", "1200x300"].map((s): [string, string] => [`/brand/logos/${t}/logo-${s}.png`, "image/png"])),
  ["/brand/social/og-image-1200x630.png", "image/png"],
  ["/brand/seo/organization-logo-512x512.png", "image/png"],
];

test("official brand files are served (200, correct type); the old icons are gone", async ({ request }) => {
  for (const [url, type] of BRAND_FILES) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    expect(res.headers()["content-type"], url).toContain(type);
  }
  for (const old of ["/icon.svg", "/next.svg", "/vercel.svg", "/globe.svg", "/file.svg", "/window.svg"]) {
    expect((await request.get(old)).status(), old).toBe(404);
  }
});

test("rendered <head>: official favicons, touch icons and sharing image, nothing old", async ({ page }) => {
  for (const path of ["/", "/no-such-page/"]) {
    await page.goto(path);
    const icons = await page.locator('link[rel="icon"]').evaluateAll((ls) => ls.map((l) => `${l.getAttribute("href")} ${l.getAttribute("type") ?? "-"} ${l.getAttribute("sizes")}`));
    expect(icons, path).toEqual([
      "/favicon.ico - any",
      ...[16, 32, 48, 64, 256].map((s) => `/brand/favicons/favicon-${s}x${s}.png image/png ${s}x${s}`),
    ]);
    const apple = await page.locator('link[rel="apple-touch-icon"]').evaluateAll((ls) => ls.map((l) => `${l.getAttribute("href")} ${l.getAttribute("sizes")}`));
    expect(apple, path).toEqual([180, 167, 152, 120].map((s) => `/brand/apple/apple-touch-icon-${s}x${s}.png ${s}x${s}`));
    await expect(page.locator('link[rel="manifest"], link[href*="icon.svg"], link[rel="shortcut icon"]')).toHaveCount(0);
    const meta = async (sel: string) => page.locator(sel).first().getAttribute("content");
    expect(await meta('meta[property="og:image"]'), path).toBe("https://worthacent.com/brand/social/og-image-1200x630.png");
    expect(await meta('meta[property="og:image:width"]')).toBe("1200");
    expect(await meta('meta[property="og:image:height"]')).toBe("630");
    expect(await meta('meta[property="og:image:type"]')).toBe("image/png");
    expect(await meta('meta[property="og:image:alt"]')).toBe("WorthACent logo");
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(await meta('meta[name="twitter:image"]')).toBe("https://worthacent.com/brand/social/og-image-1200x630.png");
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  }
});

for (const [width, box] of [[320, [160, 40]], [390, [160, 40]], [768, [168, 42]], [1024, [168, 42]], [1440, [168, 42]]] as const) {
  test(`${width}px: official logo in header and footer, loaded, 4:1, linking home`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const links = page.getByRole("link", { name: "WorthACent homepage", exact: true });
    await expect(links).toHaveCount(2);
    for (const scope of ["header", "footer"]) {
      const link = page.locator(scope).getByRole("link", { name: "WorthACent homepage", exact: true });
      await expect(link).toHaveAttribute("href", "/");
      const img = link.locator("img");
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
      const info = await img.evaluate((i: HTMLImageElement) => ({ w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, ratio: i.naturalWidth / i.naturalHeight, src: new URL(i.currentSrc).pathname }));
      expect(info.ratio).toBe(4);
      expect(info.src).toMatch(/^\/brand\/logos\/light\/logo-(400x100|600x150|1200x300)\.png$/);
      expect([info.w, info.h]).toEqual(scope === "header" ? [...box] : [176, 44]);
    }
  });
}


for (const width of WIDTHS) {
  test(`home ${width}px: no overflow, no links to unbuilt pages, screenshot`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: H1 })).toBeVisible();
    await expect(page.locator("main").getByText("Every cent counts.", { exact: true })).toBeVisible();
    await expect(page.getByText("Discover coupon codes, explore shopping deals, and check verification history before you shop.")).toBeVisible();
    await waitForHydration(page);
    await expect(page.locator("[data-home-loading]")).toHaveCount(0); // sections have streamed in
    // Published merchants without offers: the category section and (Phase 5) the A–Z directory, never statistics or offer sections.
    const headings = await page.locator("main h2").allInnerTexts();
    expect([["Browse stores A–Z"], ["Stores by category", "Browse stores A–Z"]]).toContainEqual(headings);
    if (headings.includes("Stores by category")) {
      await expect(page.getByRole("tablist", { name: "Store categories" }).getByRole("tab")).toHaveText([
        "Sportswear & Shoes", "Electronics", "Beauty", "Home & Furniture", "Home Improvement", "Department Stores", "Pet Supplies",
      ]);
      const panel = page.getByRole("tabpanel").filter({ visible: true });
      await expect(panel.locator("h3").first()).toBeVisible();
      // Factual profile cards: initials, no logo image, no counts or verification wording.
      await expect(page.locator("img[data-merchant-logo]")).toHaveCount(0);
      expect(await panel.innerText()).not.toMatch(/\d+\s*(coupons?|codes?|deals?)\b|verified|success|%/i);
    }
    await expectNoHorizontalOverflow(page);
    const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    // The logo, the skip link, store pages (Phase 4), the directories and category pages (Phase 5), deals, holidays and special discounts (Phase 6), and sign-in and contribution pages (Phase 7). No unbuilt page.
    const siteLinks = [...new Set(hrefs.filter((h) => h !== "/" && h !== "#content"))];
    for (const h of siteLinks)
      expect(h).toMatch(/^\/(?:store\/[a-z0-9-]+\/|stores\/(?:[a-z]\/|0-9\/)?|categories\/|category\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?|deals\/|deal\/[a-z0-9-]+\/|holidays\/(?:[a-z0-9-]+\/)?|student-discounts\/|military-discounts\/|login\/|register\/|submit-(?:coupon|deal|review)\/)$/);
    for (const prefix of ["/store/", "/stores/", "/category/", "/deals/", "/holidays/", "/student-discounts/", "/military-discounts/", "/login/", "/submit-"]) {
      for (const h of siteLinks.filter((x) => x.startsWith(prefix)).slice(0, 3)) expect((await page.request.get(h)).status(), h).toBe(200);
    }
    // Buttons: the category tabs, "Show N more" (mobile), the store search and its submit button, the Stores and Categories menus (Phase 5), the Holidays menu and the mobile footer Savings group (Phase 6), and the Submit menu (Phase 7).
    const buttons = await page.getByRole("button").filter({ visible: true }).evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim()));
    for (const b of buttons) expect(b).toMatch(/^(Show \d+ more .* stores|Search stores|Find Codes|Stores|Categories|Holidays|Savings|Submit|Open menu)$/);
    expect(await smallTargets(page, "header", 44)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/prod-home-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  });
}

test("home: noindex while the site has no real content, lang and title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
  await expect(page).toHaveTitle("Coupon Codes, Promo Codes & Deals | WorthACent");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Find coupon codes, promo codes and shopping deals at WorthACent. Compare offers, check verification status and discover savings from your favorite stores.",
  );
  // Canonical and JSON-LD are published at launch, together with indexing (D-053).
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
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
    await expect(page.locator("header").getByRole("link", { name: "WorthACent homepage", exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    expect(await axe(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/prod-404-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  }
});

test("footer: approved wording only (D-036, D-060), with no legal entity name or social links", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByText("Every cent counts.", { exact: true })).toBeVisible();
  await expect(footer.getByText("WorthACent may earn a commission when you buy through links on this site.")).toBeVisible();
  await expect(footer.getByText("All third-party trademarks, logos, and brand names belong to their respective owners.", { exact: true })).toBeVisible();
  await expect(footer.getByText(new RegExp(`^© ${new Date().getFullYear()} WorthACent$`))).toBeVisible();
  const text = await footer.innerText();
  expect(text).not.toMatch(/\b(LLC|Inc\.|Ltd\.?|Corporation)\b/);
  expect(await footer.locator("a[href^=\"http\"]").count()).toBe(0); // no social or external links
});

test("no synthetic preview content and no console errors in production", async ({ page, request }) => {
  const html = await (await request.get("/")).text();
  expect(html).not.toMatch(/Sample (Store|deal|Reviewer|guide|coupon)|synthetic sample data|real reference data|_logos|\.example\b|Draft wording|Hidden in production until/);
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  await waitForHydration(page);
  expect(problems).toEqual([]);
});

test("content pages are not found until a genuine article is published (D-047, D-081)", async ({ page }) => {
  // The routes exist from Phase 8E. worthacent_dev has no published article, so each one shows the
  // not-found page with noindex: no empty listing is ever served. The HTTP status is 200 today because
  // the page streams (the same as unknown store, category and deal URLs); the MANDATORY launch fix
  // D-064 (DEVELOPMENT_PROGRESS, Phase 10) makes all of them answer 404.
  for (const path of ["/blog/", "/research/", "/blog/any-article/", "/author/any-author/"]) {
    const res = await page.goto(path);
    expect([200, 404], path).toContain(res?.status());
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" }), path).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute("content", /noindex/);
    await expect(page.locator("article"), path).toHaveCount(0);
  }
});

test("accounts stay closed until their schema is approved and initialized (D-071)", async ({ page, request }) => {
  // This server reads worthacent_dev, which has no account collections yet: the
  // pages say so, nothing is written, and private pages are not cached or indexed.
  for (const path of ["/login/", "/register/", "/submit-coupon/"]) {
    await page.goto(path);
    await expect(page.getByText("Accounts are not available yet"), path).toBeVisible();
  }
  const res = await request.get("/login/");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
  expect(await (await request.get("/api/account/me/")).json()).toEqual({ user: null });
});
