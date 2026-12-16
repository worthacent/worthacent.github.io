import { expect, test, type Page } from "@playwright/test";
import { axe, axeBestPractice, expectNoHorizontalOverflow, SHOTS, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development showcase (/dev/components/): labelled sample data only, no database.
 * Screenshots are written to docs/screenshots/phase2/ for the Phase 2 report.
 */
const URL = "/dev/components/";
const signedOut = '[data-testid="header-signed-out"]';
const signedIn = '[data-testid="header-signed-in"]';

async function open(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto(URL);
  await expect(page.getByRole("heading", { level: 1, name: "Component showcase" })).toBeVisible();
  await waitForHydration(page);
}

test.describe("showcase: responsive layout", () => {
  for (const width of WIDTHS) {
    test(`${width}px: no horizontal overflow, correct header layout, screenshots`, async ({ page }) => {
      await open(page, width);
      await expectNoHorizontalOverflow(page);
      const header = page.locator(signedOut);
      const desktop = width >= 1024;
      await expect(header.getByRole("navigation", { name: "Main" })).toBeVisible({ visible: desktop });
      await expect(header.getByRole("button", { name: "Open menu" })).toBeVisible({ visible: !desktop });
      const inlineSearch = width >= 1280;
      await expect(header.getByRole("button", { name: "Search stores" })).toBeVisible({ visible: !inlineSearch });
      await expect(header.getByRole("combobox", { name: "Search stores" })).toBeVisible({ visible: inlineSearch });
      await header.screenshot({ path: `${SHOTS}/showcase-header-${width}.png`, caret: "initial", animations: "disabled" });
      await page.locator("#footer").screenshot({ path: `${SHOTS}/showcase-footer-${width}.png`, caret: "initial", animations: "disabled" });
    });
  }

  test("1440px full showcase page", async ({ page }) => {
    await open(page, 1440);
    await page.screenshot({ path: `${SHOTS}/showcase-full-1440.png`, fullPage: true, caret: "initial", animations: "disabled" });
  });

  test("390px full showcase page", async ({ page }) => {
    await open(page, 390);
    await page.screenshot({ path: `${SHOTS}/showcase-full-390.png`, fullPage: true, caret: "initial", animations: "disabled" });
  });
});

test.describe("showcase: desktop menus (1440px)", () => {
  test.beforeEach(async ({ page }) => open(page, 1440));

  test("menus do not open on hover", async ({ page }) => {
    const stores = page.locator(signedOut).getByRole("button", { name: "Stores" });
    await stores.hover();
    await page.waitForTimeout(400);
    await expect(stores).toHaveAttribute("aria-expanded", "false");
  });

  test("Stores: click opens, letter tabs work with the keyboard, Esc closes and returns focus", async ({ page }) => {
    const header = page.locator(signedOut);
    const stores = header.getByRole("button", { name: "Stores" });
    await stores.click();
    await expect(stores).toHaveAttribute("aria-expanded", "true");
    const tabs = header.getByRole("tab");
    await expect(tabs).toHaveCount(27);
    await expect(header.getByRole("link", { name: "A-Sample Store 1", exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/desktop-stores-menu-1440.png`, caret: "initial", animations: "disabled" });

    await header.getByRole("tab", { name: "Stores starting with A" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(header.getByRole("tab", { name: "Stores starting with B" })).toBeFocused();
    await expect(header.getByRole("tab", { name: "Stores starting with B" })).toHaveAttribute("aria-selected", "true");
    await expect(header.getByRole("link", { name: "B-Sample Store 1", exact: true })).toBeVisible();
    await page.keyboard.press("End");
    await expect(header.getByRole("link", { name: "1-Sample Store" })).toBeVisible();

    await header.getByRole("tab", { name: "Stores starting with Q" }).click();
    await expect(header.getByText("No published stores under “Q” yet.")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(stores).toHaveAttribute("aria-expanded", "false");
    await expect(stores).toBeFocused();
  });

  test("keyboard only: Tab to Categories, Enter opens, ArrowDown moves, Esc closes", async ({ page }) => {
    const header = page.locator(signedOut);
    const categories = header.getByRole("button", { name: "Categories" });
    await categories.focus();
    await page.keyboard.press("Enter");
    await expect(categories).toHaveAttribute("aria-expanded", "true");
    await page.screenshot({ path: `${SHOTS}/desktop-categories-menu-1440.png`, caret: "initial", animations: "disabled" });
    await page.keyboard.press("Tab");
    await expect(header.getByRole("link", { name: "Sample Category 1", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(header.getByRole("link", { name: "Sample Subcategory 1.1" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(categories).toHaveAttribute("aria-expanded", "false");
    await expect(categories).toBeFocused();
  });

  test("ArrowDown on Holidays opens it and focuses the first event; outside click closes", async ({ page }) => {
    const header = page.locator(signedOut);
    const holidays = header.getByRole("button", { name: "Holidays" });
    await holidays.focus();
    await page.keyboard.press("ArrowDown");
    await expect(header.getByRole("link", { name: "Sample Event 1" })).toBeFocused();
    await page.screenshot({ path: `${SHOTS}/desktop-holidays-menu-1440.png`, caret: "initial", animations: "disabled" });
    await page.mouse.click(5, 600);
    await expect(holidays).toHaveAttribute("aria-expanded", "false");
  });

  test("focus leaving a menu closes it", async ({ page }) => {
    const header = page.locator(signedOut);
    const holidays = header.getByRole("button", { name: "Holidays" });
    await holidays.click();
    await page.keyboard.press("Shift+Tab");
    await expect(holidays).toHaveAttribute("aria-expanded", "false");
  });

  test("Submit + menu lists the three actions", async ({ page }) => {
    const header = page.locator(signedOut);
    await header.getByRole("button", { name: "Submit" }).click();
    for (const [name, href] of [
      ["Add a Hot Deal", "/submit-deal/"],
      ["Write a Review", "/submit-review/"],
      ["Submit a Coupon", "/submit-coupon/"],
    ]) {
      await expect(header.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await page.screenshot({ path: `${SHOTS}/desktop-submit-menu-1440.png`, caret: "initial", animations: "disabled" });
  });

  test("signed-in account menu", async ({ page }) => {
    const header = page.locator(signedIn);
    await header.scrollIntoViewIfNeeded();
    await header.getByRole("button", { name: /Sample User/ }).click();
    await expect(header.getByRole("link", { name: "My account" })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/desktop-account-menu-1440.png`, caret: "initial", animations: "disabled" });
  });

  test("search suggestions: prefix match, arrow keys, Enter navigates", async ({ page }) => {
    const input = page.locator(signedOut).getByRole("combobox", { name: "Search stores" });
    await input.fill("b-sa");
    await expect(page.locator(signedOut).getByRole("option")).toHaveCount(5); // 4 stores + "See all results"
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await page.screenshot({ path: `${SHOTS}/desktop-search-suggestions-1440.png`, caret: "initial", animations: "disabled" });
    await page.keyboard.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", /opt-0$/);
    await page.keyboard.press("Enter");
    // Sample stores open the store preview (Phase 6), never a production URL with a sample slug.
    await page.waitForURL("**/dev/store/");
  });

  test("search: honest no-match state", async ({ page }) => {
    const input = page.locator(signedOut).getByRole("combobox", { name: "Search stores" });
    await input.fill("zzqsv");
    await expect(page.locator(signedOut).getByText("No stores match “zzqsv”.")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/desktop-search-no-match-1440.png`, caret: "initial", animations: "disabled" });
  });
});

test.describe("showcase: mobile header (390px and 320px)", () => {
  for (const width of [390, 320]) {
    test(`${width}px: full-screen menu traps focus, Esc closes and returns focus`, async ({ page }) => {
      await open(page, width, 844);
      const burger = page.locator(signedOut).getByRole("button", { name: "Open menu" });
      await burger.click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link", { name: "Add a Hot Deal" })).toBeVisible();
      await expect(dialog.getByRole("link", { name: "Holidays" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: `${SHOTS}/mobile-menu-${width}.png`, caret: "initial", animations: "disabled" });
      expect(await smallTargets(page, "dialog[open]", 44)).toEqual([]);

      for (let i = 0; i < 15; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("dialog[open]"))).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(burger).toBeFocused();
    });
  }

  test("390px: full-screen search with results and close button", async ({ page }) => {
    await open(page, 390, 844);
    await page.locator(signedOut).getByRole("button", { name: "Search stores" }).click();
    const dialog = page.getByRole("dialog", { name: "Search stores" });
    const input = dialog.getByRole("combobox", { name: "Search stores" });
    await expect(input).toBeFocused();
    await input.fill("a-sample store 1");
    await expect(dialog.getByRole("option").first()).toContainText("A-Sample Store 1");
    await page.screenshot({ path: `${SHOTS}/mobile-search-390.png`, caret: "initial", animations: "disabled" });
    await dialog.getByRole("button", { name: "Close search" }).click();
    await expect(dialog).toBeHidden();
  });

  test("390px: signed-in mobile menu", async ({ page }) => {
    await open(page, 390, 844);
    await page.locator(signedIn).getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog", { name: "Menu" }).getByText("Sample User")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/mobile-menu-signed-in-390.png`, caret: "initial", animations: "disabled" });
  });

  test("390px: footer accordions", async ({ page }) => {
    await open(page, 390, 844);
    const footer = page.locator("#footer");
    const savings = footer.getByRole("button", { name: "Savings" });
    await expect(footer.getByRole("link", { name: "Hot deals" })).toBeHidden();
    await savings.click();
    await expect(savings).toHaveAttribute("aria-expanded", "true");
    await expect(footer.getByRole("link", { name: "Hot deals" })).toBeVisible();
    expect(await smallTargets(page, "#footer footer", 44)).toEqual([]);
    await footer.screenshot({ path: `${SHOTS}/mobile-footer-accordion-390.png`, caret: "initial", animations: "disabled" });
  });

  test("touch targets in the mobile header are at least 44px", async ({ page }) => {
    await open(page, 390, 844);
    expect(await smallTargets(page, `${signedOut} header`, 44)).toEqual([]);
  });
});

test.describe("showcase: accessibility (axe, WCAG 2.2 A/AA)", () => {
  test("1440px, page and open Stores menu", async ({ page }, info) => {
    await open(page, 1440);
    const closed = await axe(page);
    await page.locator(signedOut).getByRole("button", { name: "Stores" }).click();
    const storesOpen = await axe(page, signedOut);
    await page.keyboard.press("Escape");
    await page.locator(signedOut).getByRole("combobox", { name: "Search stores" }).fill("a-s");
    await expect(page.locator(signedOut).getByRole("option").first()).toBeVisible();
    const searchOpen = await axe(page, signedOut);
    const bestPractice = await axeBestPractice(page);
    await info.attach("axe-1440", { body: JSON.stringify({ closed, storesOpen, searchOpen, bestPractice }, null, 2), contentType: "application/json" });
    expect(closed).toEqual([]);
    expect(storesOpen).toEqual([]);
    expect(searchOpen).toEqual([]);
  });

  test("390px, page and open mobile menu", async ({ page }, info) => {
    await open(page, 390, 844);
    const closed = await axe(page);
    await page.locator(signedOut).getByRole("button", { name: "Open menu" }).click();
    const menuOpen = await axe(page);
    await info.attach("axe-390", { body: JSON.stringify({ closed, menuOpen }, null, 2), contentType: "application/json" });
    expect(closed).toEqual([]);
    expect(menuOpen).toEqual([]);
  });

  test("dialog demo: opens, Esc closes, focus returns", async ({ page }) => {
    await open(page, 1024);
    const opener = page.getByRole("button", { name: "Open dialog" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Sample dialog" });
    await expect(dialog).toBeVisible();
    expect(await axe(page, "dialog[open]")).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("toast is announced in a polite live region", async ({ page }) => {
    await open(page, 1024);
    await page.getByRole("button", { name: "Success toast" }).click();
    const toast = page.getByText("Sample success message");
    await expect(toast).toBeVisible();
    expect(await toast.evaluate((el) => el.closest("[aria-live]")?.getAttribute("aria-live"))).toBe("polite");
  });

  test("skip link moves focus to the main content", async ({ page }) => {
    await open(page, 1024);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to/i });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#content")).toBeFocused();
  });
});

test.describe("Phase 2 review changes", () => {
  test("no hydration warnings when the page is loaded, used and screenshotted", async ({ page }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (/hydrat|didn.t match|did not match/i.test(m.text())) warnings.push(m.text().split("\n").filter((l) => /^\s*[-+] /.test(l)).join(" | ").slice(0, 400));
    });
    await open(page, 1440);
    await page.screenshot({ path: "test-results/e2e/hydration-probe.png" }); // default caret: "hide"
    await page.locator(signedOut).getByRole("combobox", { name: "Search stores" }).fill("a-s");
    await page.reload();
    await waitForHydration(page);
    expect(warnings).toEqual([]);
  });

  for (const width of [768, 1023]) {
    test(`footer ${width}px: brand above a two-column link grid, always expanded`, async ({ page }) => {
      await open(page, width);
      const footer = page.locator("#footer footer");
      const headings = footer.locator("section h2 span");
      await expect(headings).toHaveCount(4);
      const xs = await headings.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
      expect(new Set(xs).size, `column x positions: ${xs.join(",")}`).toBe(2);
      const brandBottom = await footer.getByText("Every cent counts.").evaluate((e) => e.getBoundingClientRect().bottom);
      const firstGroupTop = await headings.first().evaluate((e) => e.getBoundingClientRect().top);
      expect(firstGroupTop).toBeGreaterThan(brandBottom);
      await expect(footer.getByRole("link", { name: "Hot deals" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.locator("#footer").screenshot({ path: `${SHOTS}/tablet-footer-${width}.png`, caret: "initial", animations: "disabled" });
    });
  }

  test("footer 1024px: brand beside four columns", async ({ page }) => {
    await open(page, 1024);
    const xs = await page.locator("#footer footer section h2 span").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(4);
  });

  test("mobile menu order: account, Stores, Categories, Deals, Holidays, divider, Submit actions", async ({ page }) => {
    await open(page, 390, 844);
    await page.locator(signedOut).getByRole("button", { name: "Open menu" }).click();
    const dialog = page.getByRole("dialog", { name: "Menu" });
    const order = await dialog
      .locator("a[href], h2")
      .evaluateAll((els) => els.filter((e) => !e.closest(".sr-only")).map((e) => e.textContent?.trim()));
    expect(order.slice(1)).toEqual([
      "Sign in", "Stores", "Categories", "Deals", "Holidays", "Submit", "Add a Hot Deal", "Write a Review", "Submit a Coupon",
    ]);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/mobile-navigation-390.png`, caret: "initial", animations: "disabled" });
  });

  test("Stores menu: letter link plus a separate View all stores link", async ({ page }) => {
    await open(page, 1440);
    const header = page.locator(signedOut);
    await header.getByRole("button", { name: "Stores" }).click();
    await expect(header.getByRole("link", { name: "All stores starting with “A”" })).toHaveAttribute("href", "/stores/a/");
    await expect(header.getByRole("link", { name: "View all stores" })).toHaveAttribute("href", "/stores/");
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/desktop-stores-dropdown-1440.png`, caret: "initial", animations: "disabled" });
  });

  for (const [w, h] of [[1280, 420], [1440, 900]] as const) {
    test(`account menu ${w}x${h}: fits the viewport, scrolls, Sign out reachable by keyboard`, async ({ page }) => {
      await open(page, w, h);
      // The showcase's own sticky section tabs would cover the preview header; production has no such bar,
      // so it is made static here and the header placed at the top of the viewport, as the sticky site header is.
      await page.addStyleTag({ content: ".sticky.top-0.z-30 { position: static !important; }" });
      const header = page.locator(signedIn);
      await header.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const trigger = header.getByRole("button", { name: /Sample User/ });
      await trigger.focus();
      await page.keyboard.press("ArrowDown");
      const panel = header.getByTestId("account-panel");
      await expect(panel).toBeVisible();
      const box = (await panel.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(h);
      const scrolls = await panel.evaluate((e) => e.scrollHeight > e.clientHeight);
      expect(scrolls).toBe(h < 600); // the list scrolls only when the viewport is too short for it
      await page.keyboard.press("End");
      const signOut = header.getByRole("button", { name: "Sign out" });
      await expect(signOut).toBeFocused();
      await expect(signOut).toBeInViewport();
      await page.mouse.move(0, 0);
      await page.screenshot({ path: `${SHOTS}/desktop-account-dropdown-${w}x${h}.png`, caret: "initial", animations: "disabled" });
    });
  }

  for (const width of [1280, 1440]) {
    test(`${width}px: search width is the same signed in and signed out; long name truncates without overflow`, async ({ page }) => {
      await open(page, width);
      const outW = (await page.locator(signedOut).getByRole("combobox", { name: "Search stores" }).boundingBox())!.width;
      const inW = (await page.locator(signedIn).getByRole("combobox", { name: "Search stores" }).boundingBox())!.width;
      expect(Math.abs(outW - inW), `signed out ${outW}px, signed in ${inW}px`).toBeLessThanOrEqual(1);
      const name = page.locator(signedIn).getByRole("button", { name: /Sample User/ }).locator("span[title]");
      const { scrollW, clientW } = await name.evaluate((e) => ({ scrollW: e.scrollWidth, clientW: e.clientWidth }));
      expect(scrollW).toBeGreaterThan(clientW); // visibly truncated with an ellipsis
      await expectNoHorizontalOverflow(page);
      const headerBox = (await page.locator(`${signedIn} header`).boundingBox())!;
      const submitBox = (await page.locator(signedIn).getByRole("button", { name: "Submit" }).boundingBox())!;
      expect(submitBox.x + submitBox.width).toBeLessThanOrEqual(headerBox.x + headerBox.width);
    });
  }

  test("390px: signed-in mobile menu truncates the long name and offers Sign out", async ({ page }) => {
    await open(page, 390, 844);
    await page.locator(signedIn).getByRole("button", { name: "Open menu" }).click();
    const dialog = page.getByRole("dialog", { name: "Menu" });
    await expect(dialog.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(await smallTargets(page, "dialog[open]", 44)).toEqual([]);
  });
});
