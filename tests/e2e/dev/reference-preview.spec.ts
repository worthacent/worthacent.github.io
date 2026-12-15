import { expect, test, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, SHOTS, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development-only preview with REAL REFERENCE DATA (/dev/home/reference/, D-055):
 * genuine merchants, categories and US holiday dates on the production
 * components, with no offers, counts, verification or reviews next to real brands.
 */
const PATH = "/dev/home/reference/";

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await waitForHydration(page, "h1, [role=tab], input");
}

/** Scrolls through the page so lazy images load, then reports logo images that did not render. */
async function brokenLogos(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState("networkidle");
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>("img[data-merchant-logo]")]
      .filter((img) => img.checkVisibility() && !(img.complete && img.naturalWidth > 0))
      .map((img) => img.currentSrc),
  );
}

test.describe("real reference preview", () => {
  for (const width of WIDTHS) {
    test(`${width}px: no overflow, logos load, targets, full-page screenshot`, async ({ page }) => {
      const svgFailures: string[] = [];
      page.on("response", (r) => {
        if (r.url().endsWith(".svg") && r.status() >= 400) svgFailures.push(`${r.status()} ${r.url()}`);
      });
      await open(page, width);
      await expectNoHorizontalOverflow(page);
      expect(await smallTargets(page, "main", 24)).toEqual([]);
      expect(await brokenLogos(page)).toEqual([]);
      expect(svgFailures).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/reference-preview-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    });
  }

  test("no placeholders, offers, counts or verification next to real brands", async ({ page }) => {
    await open(page, 1440);
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    expect(text).not.toMatch(/Sample (Store|Category|Event|Subcategory)|Example (Store|Category|Holiday)|\.example\b/);
    const main = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    expect(main).not.toMatch(/\d+ codes?\b|\bverified\b|% off|\$\d|Best:|Last verified|reviews?\b/i);
    for (const name of ["Nike", "Walmart", "The Home Depot", "Ulta Beauty", "B&H Photo"]) {
      await expect(page.locator("main").getByText(name, { exact: true }).first()).toBeAttached();
    }
    await expect(page.locator("main").getByText("Etsy", { exact: true })).toHaveCount(0); // held (research §9)
  });

  test("category tabs show real categories and merchant profiles", async ({ page }) => {
    await open(page, 1440);
    const tabs = page.getByRole("tablist", { name: "Store categories" }).getByRole("tab");
    // Production rules (D-059): admin category order; a tab needs at least 2 stores.
    await expect(tabs).toHaveText(["Sportswear & Shoes", "Electronics", "Beauty", "Home & Furniture", "Home Improvement", "Department Stores", "Pet Supplies"]);
    await expect(page.getByRole("tab", { name: "Marketplaces" })).toHaveCount(0); // eBay only
    await expect(page.getByRole("tab", { name: "Office Supplies" })).toHaveCount(0); // Staples only
    await page.getByRole("tab", { name: "Pet Supplies" }).click();
    const panel = page.getByRole("tabpanel").filter({ visible: true });
    await expect(panel.getByRole("heading", { name: "Chewy" })).toBeVisible();
    await expect(panel.getByText("chewy.com")).toBeVisible();
  });

  test("Stores, Categories and Holidays menus show real data", async ({ page }) => {
    await open(page, 1440);
    const header = page.locator("header").first();
    await header.getByRole("button", { name: "Stores", exact: true }).click();
    await page.getByRole("tab", { name: "Stores starting with W" }).click();
    const storesPanel = header.getByRole("tabpanel");
    await expect(storesPanel.getByRole("link", { name: "Walmart", exact: true })).toBeVisible();
    await expect(storesPanel.getByRole("link", { name: "Wayfair", exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reference-menu-stores-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 640 }, caret: "initial", animations: "disabled" });
    await page.keyboard.press("Escape");

    await header.getByRole("button", { name: "Categories", exact: true }).click();
    await expect(header.getByRole("link", { name: "Sportswear & Shoes", exact: true })).toBeVisible();
    await expect(header.getByRole("link", { name: "Computers & Laptops", exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reference-menu-categories-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 640 }, caret: "initial", animations: "disabled" });
    await page.keyboard.press("Escape");

    await header.getByRole("button", { name: "Holidays", exact: true }).click();
    // One link per event (the "All holidays" link goes to /holidays/ itself).
    const links = header.locator('a[href^="/holidays/"]:not([href="/holidays/"])').filter({ visible: true });
    await expect(links.first()).toBeVisible();
    const texts = await links.allInnerTexts();
    // Each entry: a real event name and a weekday date.
    expect(texts.length).toBe(8);
    await page.screenshot({ path: `${SHOTS}/reference-menu-holidays-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 640 }, caret: "initial", animations: "disabled" });
    for (const t of texts) expect(t).toMatch(/^[A-Z][\w' -]+\s+(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d{1,2}(, \d{4})?$/);
  });

  test("every profile card uses the same wide logo box; wide logos are shown whole; Lenovo and Newegg keep initials", async ({ page }) => {
    for (const width of [1440, 390]) {
      await open(page, width);
      const tabs = page.getByRole("tablist", { name: "Store categories" }).getByRole("tab");
      const seen = new Set<string>();
      for (let i = 0; i < (await tabs.count()); i++) {
        const tab = tabs.nth(i);
        const name = (await tab.innerText()).trim();
        await tab.click();
        const panel = page.getByRole("tabpanel").filter({ visible: true });
        // Mobile shows the first cards with a Show more button: reveal all of them.
        const more = page.getByRole("button", { name: /^Show \d+ more .* stores$/ }).filter({ visible: true });
        if (await more.count()) await more.first().click();
        await panel.scrollIntoViewIfNeeded();
        await page.waitForLoadState("networkidle");
        const boxes = await panel.evaluate((p) =>
          [...p.querySelectorAll<HTMLElement>("h3")].filter((h) => h.checkVisibility()).map((h) => {
            const box = h.previousElementSibling as HTMLElement;
            const img = box.querySelector("img");
            const r = box.getBoundingClientRect();
            return {
              store: h.textContent?.trim() ?? "",
              w: Math.round(r.width),
              h: Math.round(r.height),
              src: img?.getAttribute("src") ?? "",
              fit: img ? getComputedStyle(img).objectFit : "initials",
              loaded: img ? img.complete && img.naturalWidth > 0 : true,
            };
          }),
        );
        expect(boxes.length, name).toBeGreaterThan(0);
        // One container size per panel (same card width), 56px tall, logos contained (never cropped or stretched).
        const widths = boxes.map((b) => b.w);
        expect(Math.max(...widths) - Math.min(...widths), name).toBeLessThanOrEqual(1); // sub-pixel column rounding
        for (const b of boxes) {
          expect(b.h, b.store).toBe(56);
          expect(["contain", "initials"], b.store).toContain(b.fit);
          expect(b.loaded, b.store).toBe(true);
          seen.add(`${b.store}:${b.src ? "logo" : "initials"}`);
        }
        if (width === 1440 && ["Beauty", "Pet Supplies", "Home & Furniture", "Sportswear & Shoes", "Electronics"].includes(name)) {
          await panel.screenshot({ path: `${SHOTS}/reference-logos-${name.toLowerCase().replace(/[^a-z]+/g, "-")}-1440.png`, animations: "disabled" });
        }
        if (width === 390 && name === "Beauty") {
          await panel.screenshot({ path: `${SHOTS}/reference-logos-beauty-390.png`, animations: "disabled" });
        }
      }
      for (const s of ["PUMA", "Sephora", "Wayfair", "Staples", "Nike", "Walmart"]) expect([...seen], `${s} logo at ${width}`).toContain(`${s}:logo`);
      for (const s of ["Lenovo", "Newegg"]) expect([...seen], `${s} pending at ${width}`).toContain(`${s}:initials`);
    }
  });

  test("initials view (?logos=initials) shows no merchant logo, as production does (D-059)", async ({ page }) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${PATH}?logos=initials`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await waitForHydration(page, "h1, [role=tab], input");
      await expect(page.locator("img[data-merchant-logo]")).toHaveCount(0);
      const panel = page.getByRole("tabpanel").filter({ visible: true });
      await expect(panel.getByRole("heading", { name: "Nike" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `${SHOTS}/reference-initials-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    }
  });

  test("search suggestions, mobile navigation and footer use the same real merchants and categories", async ({ page }) => {
    await open(page, 1440);
    const search = page.locator("header").getByRole("combobox", { name: "Search stores" });
    await search.fill("se");
    await expect(page.getByRole("option", { name: /Sephora/ })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reference-search-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 520 }, caret: "initial", animations: "disabled" });
    await search.fill("");
    const footer = page.locator("footer");
    // The footer lists the first real stores and categories from the same data as the menus.
    for (const name of ["adidas", "B&H Photo", "Best Buy"]) await expect(footer.getByRole("link", { name, exact: true })).toBeVisible();
    for (const name of ["Sportswear & Shoes", "Electronics"]) await expect(footer.getByRole("link", { name, exact: true })).toBeVisible();
    expect(await footer.innerText()).not.toMatch(/Sample|Example|\.example\b/);

    await open(page, 390);
    await page.getByRole("button", { name: "Search stores" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "Search stores" }).fill("way");
    await expect(dialog.getByRole("option", { name: /Wayfair/ })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reference-mobile-search-390.png`, caret: "initial", animations: "disabled" });
    await open(page, 390);
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog");
    for (const name of ["Stores", "Categories", "Deals", "Holidays"]) await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
    expect(await menu.innerText()).not.toMatch(/Sample|Example/);
    await page.screenshot({ path: `${SHOTS}/reference-mobile-menu-390.png`, caret: "initial", animations: "disabled" });
  });

  test("axe WCAG 2.2 A/AA at 390px and 1440px, and no console or hydration errors", async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
    });
    page.on("pageerror", (e) => problems.push(e.message));
    for (const width of [390, 1440]) {
      await open(page, width);
      expect(await axe(page)).toEqual([]);
    }
    expect(problems).toEqual([]);
  });
});
