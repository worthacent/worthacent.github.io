import { expect, test, type Locator, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, SHOTS, waitForHydration, WIDTHS } from "../helpers";

/**
 * Official brand assets (D-056) in the development previews, where the header
 * carries the full navigation (planned routes shown), so the logo is checked
 * against its busiest layout. Screenshots go to docs/screenshots/phase3/brand/.
 */
const BRAND_SHOTS = `${SHOTS}/brand`;
const HOME_LINK = { name: "WorthACent homepage", exact: true } as const;
/** Header logo box per width: 160×40 below 640px, 168×42 from 640px. */
const HEADER_BOX: Record<number, [number, number]> = { 320: [160, 40], 390: [160, 40], 768: [168, 42], 1024: [168, 42], 1440: [168, 42] };

async function open(page: Page, width: number, path = "/dev/home/") {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await waitForHydration(page, "h1, [role=tab], input, button");
}

async function expectLoadedLogo(img: Locator) {
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  const r = await img.evaluate((i: HTMLImageElement) => {
    const b = i.getBoundingClientRect();
    return { w: b.width, h: b.height, natural: i.naturalWidth / i.naturalHeight, src: new URL(i.currentSrc).pathname, alt: i.getAttribute("alt") };
  });
  expect(r.natural).toBe(4);
  expect(r.w / r.h).toBe(4);
  expect(r.alt).toBe("");
  expect(r.src).toMatch(/^\/brand\/logos\/(light|dark)\/logo-(400x100|600x150|1200x300)\.png$/);
  return r;
}

test.describe("official logo in the header", () => {
  for (const width of WIDTHS) {
    test(`${width}px: size, no overlap with the navigation, no overflow, header screenshot`, async ({ page }) => {
      await open(page, width);
      const link = page.locator("header").getByRole("link", HOME_LINK);
      await expect(link).toHaveAttribute("href", "/");
      const r = await expectLoadedLogo(link.locator("img"));
      expect([r.w, r.h]).toEqual(HEADER_BOX[width]);
      // The logo link must not touch any other header control (at least 8px apart).
      const gaps = await page.locator("header").evaluate((header) => {
        const logo = header.querySelector('a[aria-label="WorthACent homepage"]')!.getBoundingClientRect();
        return [...header.querySelectorAll<HTMLElement>("a, button, input")]
          .filter((el) => el.getAttribute("aria-label") !== "WorthACent homepage" && el.checkVisibility())
          .map((el) => el.getBoundingClientRect())
          .filter((b) => b.top < logo.bottom && b.bottom > logo.top)
          .map((b) => (b.left >= logo.right ? b.left - logo.right : logo.left - b.right));
      });
      expect(gaps.length).toBeGreaterThan(0);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
      await expectNoHorizontalOverflow(page);
      await page.locator("header").screenshot({ path: `${BRAND_SHOTS}/header-${width}.png`, animations: "disabled" });
    });
  }

  test("the header logo causes no layout shift and is not lazy", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __shifts: string[] }).__shifts = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { sources?: { node?: Node }[] })[]) {
          for (const s of e.sources ?? []) {
            const el = s.node instanceof Element ? s.node : s.node?.parentElement;
            if (el?.closest("header")) (window as unknown as { __shifts: string[] }).__shifts.push(el.outerHTML.slice(0, 80));
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await open(page, 390);
    await expectLoadedLogo(page.locator("header img[data-brand-logo]").first());
    await expect(page.locator("header img[data-brand-logo]").first()).toHaveAttribute("loading", "eager");
    expect(await page.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).toEqual([]);
  });
});

test.describe("official logo elsewhere", () => {
  for (const width of [320, 390]) {
    test(`${width}px: mobile navigation panel shows the logo and closes on it`, async ({ page }) => {
      await open(page, width);
      await page.getByRole("button", { name: "Open menu" }).click();
      const dialog = page.getByRole("dialog");
      const link = dialog.getByRole("link", HOME_LINK);
      await expect(link).toHaveAttribute("href", "/");
      const r = await expectLoadedLogo(link.locator("img"));
      expect([r.w, r.h]).toEqual([160, 40]);
      await page.screenshot({ path: `${BRAND_SHOTS}/mobile-menu-${width}.png`, animations: "disabled" });
    });
  }

  for (const width of [390, 1440]) {
    test(`${width}px: footer logo, lazy, linking home, footer screenshot`, async ({ page }) => {
      await open(page, width);
      const link = page.locator("footer").getByRole("link", HOME_LINK);
      await expect(link).toHaveAttribute("href", "/");
      await expect(link.locator("img")).toHaveAttribute("loading", "lazy");
      const r = await expectLoadedLogo(link.locator("img"));
      expect([r.w, r.h]).toEqual([176, 44]);
      await page.locator("footer").screenshot({ path: `${BRAND_SHOTS}/footer-${width}.png`, animations: "disabled" });
    });
  }

  test("real-reference-data preview and component showcase use the official logo", async ({ page }) => {
    await open(page, 1440, "/dev/home/reference/");
    await expectLoadedLogo(page.locator("header").getByRole("link", HOME_LINK).locator("img"));
    await expectLoadedLogo(page.locator("footer").getByRole("link", HOME_LINK).locator("img"));

    await open(page, 1440, "/dev/components/");
    const brand = page.locator("#brand");
    await expectLoadedLogo(brand.getByRole("link", HOME_LINK).locator("img"));
    const dark = await expectLoadedLogo(brand.locator('img[data-brand-logo="dark"]'));
    expect(dark.src).toMatch(/\/logos\/dark\//);
    expect(await axe(page, "#brand")).toEqual([]);
    await brand.screenshot({ path: `${BRAND_SHOTS}/showcase-brand-1440.png`, animations: "disabled" });
  });

  test("high-density screens get a sharper file; 1× screens the smallest", async ({ browser }) => {
    for (const [dpr, expected] of [[1, "logo-400x100.png"], [3, "logo-600x150.png"]] as const) {
      const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto("/dev/home/");
      const img = page.locator("header img[data-brand-logo]").first();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain(expected);
      await ctx.close();
    }
  });
});
