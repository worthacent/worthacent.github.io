import { expect, test, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

/**
 * Development-only store page preview (/dev/store/, Phase 4): the production
 * store page components with a FICTIONAL merchant and labelled sample offers
 * (never in MongoDB). Covers the whole coupon journey.
 */
const PATH = "/dev/store/";
const SHOTS = "docs/screenshots/phase4";

async function open(page: Page, width = 1440, path = PATH) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await waitForHydration(page, "h1, [data-show-code]");
}

test.describe("store page preview", () => {
  for (const width of WIDTHS) {
    test(`${width}px: no overflow, touch targets, axe, screenshot`, async ({ page }) => {
      await open(page, width);
      await expectNoHorizontalOverflow(page);
      expect(await smallTargets(page, "main", 44)).toEqual([]);
      expect(await axe(page, "main")).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/store-preview-${width}.png`, fullPage: true, caret: "initial", animations: "disabled" });
    });
  }

  test("H1, direct answer and sections follow the records", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^A-Sample Store Coupon Codes & Promo Codes — [A-Z][a-z]+ \d{4}$/);
    await expect(page.locator("[data-direct-answer]")).toContainText("WorthACent lists 9 active offers for A-Sample Store: 6 coupon codes and 3 deals.");
    await expect(page.locator("main h2")).toContainText([
      "Today's best A-Sample Store offer",
      "Verified A-Sample Store coupon codes",
      "More A-Sample Store coupon codes",
      "A-Sample Store deals",
      "Recently expired A-Sample Store offers",
      "Recent A-Sample Store coupon checks",
      "How to use A-Sample Store coupon codes",
      "About A-Sample Store",
      "A-Sample Store coupon FAQ",
    ], { ignoreCase: true });
    // No code is in the page until a reveal.
    expect(await page.content()).not.toMatch(/SAMPLE20|SAMPLE15OFF75|SAMPLESHIP/);
    // Expired offers have no action.
    await expect(page.locator("section[aria-labelledby=expired-title] [data-show-code]")).toHaveCount(0);
  });

  test("Show Code: reveal in a new tab, this tab to the merchant redirect; copy only on click; feedback; Esc", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.evaluate(() => navigator.clipboard.writeText("untouched"));
    const [popup] = await Promise.all([context.waitForEvent("page"), page.locator("[data-show-code]").first().click()]);
    await expect(page).toHaveURL(/\/dev\/store\/out\/\?offer=SmplOffer001$/);
    await expect(page.locator("[data-preview-redirect]")).toBeVisible();
    await expect(popup).toHaveURL(/\/dev\/store\/\?offer=SmplOffer001$/);
    const dialog = popup.getByRole("dialog", { name: "Sample: 20% off sitewide" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Coupon code")).toHaveValue("SAMPLE20");
    await expect(dialog.getByRole("button", { name: "Copy" })).toBeFocused();
    expect(await popup.evaluate(() => navigator.clipboard.readText())).toBe("untouched"); // no auto-copy
    await dialog.getByRole("button", { name: "Copy" }).click();
    await expect(dialog.getByText("Code copied to clipboard.")).toBeVisible();
    expect(await popup.evaluate(() => navigator.clipboard.readText())).toBe("SAMPLE20");
    await dialog.getByRole("button", { name: "Yes" }).click();
    await expect(dialog.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText(/Preview: not saved\./)).toBeVisible();
    await expect(dialog.getByRole("link", { name: /Shop at A-Sample Store/ })).toHaveAttribute("target", "_blank");
    expect(await axe(popup)).toEqual([]);
    await popup.screenshot({ path: `${SHOTS}/store-reveal-1440.png`, caret: "initial", animations: "disabled" });
    // Tab stays inside the dialog.
    for (let i = 0; i < 12; i++) await popup.keyboard.press("Tab");
    expect(await popup.evaluate(() => !!document.activeElement?.closest("dialog"))).toBe(true);
    await popup.keyboard.press("Escape");
    await expect(popup).toHaveURL(/\/dev\/store\/$/);
    await expect(popup.getByRole("dialog")).toHaveCount(0);
  });

  test("popup blocked: the code opens in this tab with a merchant link; clipboard failure selects the code", async ({ page }) => {
    await page.addInitScript(() => {
      window.open = () => null;
    });
    await open(page);
    await page.locator("[data-show-code]").nth(1).click();
    await expect(page).toHaveURL(/\?offer=SmplOffer002$/);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Coupon code")).toHaveValue("SAMPLE15OFF75");
    await expect(dialog.locator("[data-shop-link]")).toHaveAttribute("href", "/dev/store/out/?offer=SmplOffer002");
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) } }));
    await dialog.getByRole("button", { name: "Copy" }).click();
    await expect(dialog.getByText(/Copying did not work in this browser/)).toBeVisible();
    expect(await page.evaluate(() => {
      const i = document.querySelector<HTMLInputElement>("[data-coupon-code]")!;
      return i.value.substring(i.selectionStart!, i.selectionEnd!);
    })).toBe("SAMPLE15OFF75");
  });

  test("mobile reveal (390px): full dialog usable, screenshot", async ({ page }) => {
    await open(page, 390, `${PATH}?offer=SmplOffer002`);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Coupon code")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Copy" })).toBeInViewport();
    await page.screenshot({ path: `${SHOTS}/store-reveal-390.png`, caret: "initial", animations: "disabled" });
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(page).toHaveURL(/\/dev\/store\/$/);
  });

  test("Get Deal opens the redirect in a new tab and keeps this page", async ({ page, context }) => {
    await open(page);
    const deal = page.locator("[data-get-deal]").first();
    await expect(deal).toHaveAttribute("target", "_blank");
    const [tab] = await Promise.all([context.waitForEvent("page"), deal.click()]);
    await expect(tab).toHaveURL(/\/dev\/store\/out\/\?offer=SmplOffer00[78]$/);
    await expect(page).toHaveURL(/\/dev\/store\/$/);
  });

  test("filters and sorting", async ({ page }) => {
    await open(page);
    const listed = () => page.locator("#verified-codes, #other-codes, #deals").locator("article");
    await expect(listed()).toHaveCount(8);
    await page.getByLabel("Coupon type").selectOption("deals");
    await expect(listed()).toHaveCount(3);
    await page.getByLabel("Coupon type").selectOption("all");
    await page.getByLabel("Discount type").selectOption("amount");
    await expect(listed()).toHaveCount(2);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByLabel("Sort by").selectOption("newest");
    await expect(page.locator("#other-codes article").first()).toHaveAttribute("data-offer-id", "SmplOffer005");
  });

  test("empty store state", async ({ page }) => {
    await open(page, 1440, `${PATH}?state=empty`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("A-Sample Store Coupon Codes & Promo Codes");
    await expect(page.getByRole("heading", { name: "No active A-Sample Store offers right now" })).toBeVisible();
    await expect(page.locator("[data-show-code], [data-get-deal]")).toHaveCount(0);
  });
});
