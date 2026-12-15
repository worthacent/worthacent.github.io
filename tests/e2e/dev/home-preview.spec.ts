import { expect, test, type Page } from "@playwright/test";
import { axe, axeBestPractice, expectNoHorizontalOverflow, SHOTS, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development-only homepage preview (/dev/home/): the production components and
 * visibility rules with labelled synthetic fixtures. No database access.
 * Full-page screenshots go to docs/screenshots/phase3/ for the owner's review.
 */
const H1 = "Find Coupon Codes, Promo Codes & Shopping Deals";

async function open(page: Page, width: number, path = "/dev/home/") {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: H1 })).toBeVisible();
  await waitForHydration(page, "h1, [role=tab], input");
}

test.describe("homepage preview: responsive layout", () => {
  for (const width of WIDTHS) {
    test(`${width}px: no horizontal overflow, targets, full-page screenshot`, async ({ page }) => {
      await open(page, width);
      await expectNoHorizontalOverflow(page);
      // WCAG 2.2 AA 2.5.8: targets of at least 24x24 px (inline text links exempt).
      expect(await smallTargets(page, "main", 24)).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/home-preview-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    });
  }

  test("empty-database state at 390px and 1440px: hero only", async ({ page }) => {
    for (const width of [390, 1440]) {
      await open(page, width, "/dev/home/?state=empty");
      await expectNoHorizontalOverflow(page);
      await expect(page.locator("main [data-home-section]")).toHaveCount(0);
      await expect(page.locator("main").getByRole("heading", { level: 2 })).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/home-preview-empty-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    }
  });
});

/** Visible direct items of the first list inside `scope`. */
function items(page: Page, scope: string, list = "ul, ol") {
  return page.locator(scope).locator(list).first().locator(":scope > li:visible");
}

test.describe("homepage preview: mobile limits and Show more (owner review §6)", () => {
  test("390px: initial counts, then Show more by keyboard reveals the rest", async ({ page }) => {
    await open(page, 390);
    await expect(items(page, "section[aria-labelledby=home-activity-title]", "ol")).toHaveCount(3);
    await expect(page.locator("section[aria-labelledby=home-title] h2 + ul").locator(":scope > li:visible")).toHaveCount(4); // store shortcuts
    const stores = page.locator("[data-home-section=home-stores]");
    await expect(items(page, "[data-home-section=home-stores]")).toHaveCount(4);
    await expect(items(page, "[data-home-section=home-coupons]")).toHaveCount(3);
    await expect(items(page, "[data-home-section=home-categories] [role=tabpanel]:visible")).toHaveCount(4);
    await expect(items(page, "[data-home-section=home-deals]", "ol")).toHaveCount(5);

    const more = stores.getByRole("button", { name: /^Show \d+ more stores$/ });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.focus();
    await page.keyboard.press("Enter");
    const fewer = stores.getByRole("button", { name: "Show fewer stores" });
    await expect(fewer).toHaveAttribute("aria-expanded", "true");
    await expect(fewer).toBeFocused();
    await expect(items(page, "[data-home-section=home-stores]")).toHaveCount(8);
    await page.keyboard.press("Space");
    await expect(items(page, "[data-home-section=home-stores]")).toHaveCount(4);
  });

  test("1440px: desktop shows everything, 5 activity rows, no Show more buttons", async ({ page }) => {
    await open(page, 1440);
    await expect(items(page, "section[aria-labelledby=home-activity-title]", "ol")).toHaveCount(5);
    await expect(items(page, "[data-home-section=home-stores]")).toHaveCount(8);
    await expect(page.getByRole("button", { name: /^Show \d+ more/ })).toHaveCount(0);
  });

  test("320px: the hero search placeholder is not clipped and long names stay inside their cards", async ({ page }) => {
    await open(page, 320);
    const fits = await page.locator("main form[role=search] input").evaluate((el) => {
      const input = el as HTMLInputElement;
      const cs = getComputedStyle(input);
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { room, text: ctx.measureText(input.placeholder).width };
    });
    expect(fits.text).toBeLessThanOrEqual(fits.room);
    await expect(page.getByRole("button", { name: "Find Codes" })).toBeVisible();
    const overflowing = await page.locator("[data-home-section=home-stores] h3").evaluateAll((hs) =>
      hs.filter((h) => h.getBoundingClientRect().right > (h.closest("li") as HTMLElement).getBoundingClientRect().right + 0.5).length,
    );
    expect(overflowing).toBe(0);
  });
});

test.describe("homepage preview: content and behaviour", () => {
  test("sections appear in the MASTER_PROMPT §8 order, each with one h2", async ({ page }) => {
    await open(page, 1440);
    const ids = await page.locator("main [data-home-section]").evaluateAll((els) => els.map((e) => e.getAttribute("data-home-section")));
    expect(ids).toEqual(["home-stores", "home-coupons", "home-categories", "home-picks", "home-deals", "home-reviews", "home-verify", "home-guides", "home-az"]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("main").getByText("Every cent counts.", { exact: true })).toBeVisible();
    await expect(page.getByRole("note").first()).toContainText("synthetic sample data");
  });

  test("category tabs work with the keyboard (manual activation)", async ({ page }) => {
    await open(page, 1440);
    const tabs = page.locator("[data-home-section=home-categories]").getByRole("tab");
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("Enter");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    const panel = page.locator("[data-home-section=home-categories]").getByRole("tabpanel");
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAttribute("aria-labelledby", (await tabs.nth(1).getAttribute("id"))!);
  });

  test("carousel buttons scroll and disable at the ends", async ({ page }) => {
    await open(page, 390);
    const section = page.locator("[data-home-section=home-picks]");
    const prev = section.getByRole("button", { name: /^Previous/ });
    const next = section.getByRole("button", { name: /^Next/ });
    await section.scrollIntoViewIfNeeded();
    await expect(prev).toBeDisabled();
    await next.click();
    await expect(prev).toBeEnabled();
  });

  test("one A–Z directory on the homepage: the footer copy is hidden there and kept on other pages", async ({ page }) => {
    await open(page, 1440);
    await expect(page.locator("[data-home-section=home-az]")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Browse stores by letter" })).toBeHidden();
    await page.goto("/dev/components/");
    await expect(page.getByRole("navigation", { name: "Browse stores by letter" }).first()).toBeVisible();
  });

  test("no console errors and no hydration warnings (full and empty states)", async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(m.text().slice(0, 200));
    });
    page.on("pageerror", (e) => problems.push(e.message.slice(0, 200)));
    for (const path of ["/dev/home/", "/dev/home/?state=empty"]) {
      for (const width of [390, 1440]) await open(page, width, path);
    }
    expect(problems).toEqual([]);
  });

  test("no coupon code is present in the page", async ({ page }) => {
    await open(page, 1440);
    const html = await page.content();
    expect(html).not.toMatch(/"code"\s*:|data-code=/);
  });

  test("axe WCAG 2.2 A/AA at 390px and 1440px (full and empty)", async ({ page }, info) => {
    const results: Record<string, unknown> = {};
    for (const path of ["/dev/home/", "/dev/home/?state=empty"]) {
      for (const width of [390, 1440]) {
        await open(page, width, path);
        results[`${path} wcag-${width}`] = await axe(page);
        results[`${path} bestPractice-${width}`] = await axeBestPractice(page);
      }
    }
    await info.attach("axe-dev-home", { body: JSON.stringify(results, null, 2), contentType: "application/json" });
    for (const [k, v] of Object.entries(results)) if (k.includes("wcag")) expect(v, k).toEqual([]);
  });
});
