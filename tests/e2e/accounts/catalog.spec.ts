/**
 * Phase 8B (D-078): merchants, categories, coupons and deals in the admin.
 * Runs ONLY against the isolated worthacent_e2e_test database (accounts
 * project). Every record created here is a TEST FIXTURE on an .example domain.
 * Uses the seeded editor account (editors may use two-factor sign-in but are
 * not required to).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

const SHOTS = "docs/screenshots/phase8";
const PASSWORD = process.env.E2E_MOD_PASSWORD ?? "";
const EDITOR = "editor@e2e-test.example";
const MODERATOR = "moderator@e2e-test.example";
const RUN = Date.now().toString(36);
const NAME = `TEST FIXTURE Catalog ${RUN}`;
const SLUG = `test-fixture-catalog-${RUN}`;

test.describe.configure({ mode: "serial" });

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A form control by its visible label; required fields are announced as "Label (required)". */
const L = (page: Page, label: string) => page.getByLabel(new RegExp(`^${escapeRe(label)}(?:\\s*\\*\\s*\\(required\\))?$`)).filter({ visible: true });

async function signIn(page: Page, email: string, next = "/admin/") {
  await page.context().clearCookies();
  await page.goto(`/login/?next=${encodeURIComponent(next)}`);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /^Password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => u.pathname === next);
}

async function shot(page: Page, name: string) {
  for (const [label, width] of [["mobile", 390], ["desktop", 1440]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS}/${name}-${label}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function check(page: Page) {
  expect(await axe(page)).toEqual([]);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await smallTargets(page, "main", 24)).toEqual([]);
}

/**
 * One editor session for the whole file: sign-in is rate limited (10 per
 * address and 30 per network address in 15 minutes) and the accounts suite
 * already signs in many times, so the editor signs in once.
 */
let editor: Page;
async function editorPage(browser: Browser, path: string): Promise<Page> {
  if (!editor) {
    editor = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
    await signIn(editor, EDITOR, path);
  } else {
    await editor.goto(path);
  }
  return editor;
}

test.beforeAll(() => {
  if (PASSWORD.length < 16) throw new Error("E2E_MOD_PASSWORD is not set for the accounts project");
});

test.afterAll(async () => {
  await editor?.context().close();
});

test("a moderator cannot open or use the catalog pages", async ({ page }) => {
  await signIn(page, MODERATOR);
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Merchants" })).toHaveCount(0);
  for (const path of ["/admin/stores/", "/admin/stores/new/", "/admin/categories/", "/admin/coupons/new/", "/admin/deals/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
  }
});

test("an editor creates a store, sees field errors, renames it, and the old address redirects (301)", async ({ browser, request }) => {
  // The redirect table is reloaded at most once a minute (src/proxy.ts), so this test may wait up to 80 s.
  test.setTimeout(180_000);
  const page = await editorPage(browser, "/admin/");
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Merchants" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Merchants" })).toBeVisible();
  await check(page);
  await shot(page, "admin-stores");

  await page.getByRole("link", { name: "Add a store" }).click();
  await waitForHydration(page, "[data-testid=store-form] button[type=submit]");
  await L(page, "Name").fill(NAME);
  await L(page, "Website").fill("http://not-https.example/");
  await page.getByRole("radio", { name: /^Published/ }).check();
  await page.getByRole("button", { name: "Create store" }).click();
  const website = L(page, "Website");
  await expect(website).toHaveAttribute("aria-invalid", "true");
  await expect(website).toBeFocused();
  await expect(L(page, "Name")).toHaveValue(NAME);
  await check(page);
  await shot(page, "admin-store-errors");

  await website.fill(`https://www.catalog-${RUN}.example/`);
  await page.getByRole("button", { name: "Create store" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Created" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
  await check(page);
  await shot(page, "admin-store-edit");

  const live = await request.get(`/store/${SLUG}/`);
  expect(live.status()).toBe(200);
  expect(await live.text()).toContain(NAME);

  await L(page, "Slug").fill(`${SLUG}-renamed`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  // The proxy reloads its redirect table at most once a minute.
  await expect
    .poll(async () => {
      const res = await request.get(`/store/${SLUG}/`, { maxRedirects: 0 });
      return `${res.status()} ${res.headers().location ?? ""}`;
    }, { timeout: 80_000, intervals: [5_000] })
    .toMatch(new RegExp(`^301 .*/store/${SLUG}-renamed/$`));
});

test("an editor adds a subcategory and reorders categories with the keyboard", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/categories/");
  await check(page);
  await shot(page, "admin-categories");
  await page.getByRole("link", { name: "Add a category" }).click();
  await waitForHydration(page, "[data-testid=category-form] button[type=submit]");
  await L(page, "Name").fill(`TEST FIXTURE Cat ${RUN}`);
  await L(page, "Icon").selectOption("laptop");
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Created" })).toBeVisible();
  await check(page);
  await page.goto("/admin/categories/");
  await waitForHydration(page, "main form button");
  // The first sibling has no "up" (the button is disabled); move whichever way is possible.
  const up = page.getByRole("button", { name: `Move TEST FIXTURE Cat ${RUN} up` });
  const direction = (await up.isDisabled()) ? "down" : "up";
  const before = await page.getByTestId(/^category-row-/).allTextContents();
  await page.getByRole("button", { name: `Move TEST FIXTURE Cat ${RUN} ${direction}` }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: `Moved TEST FIXTURE Cat ${RUN} ${direction}` })).toBeAttached();
  await expect.poll(() => page.getByTestId(/^category-row-/).allTextContents()).not.toEqual(before);
});

test("an editor adds a coupon; a duplicate code is refused; verification is not editable", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/coupons/");
  await check(page);
  await page.getByRole("link", { name: "Add a coupon" }).click();
  await waitForHydration(page, "[data-testid=coupon-form] button[type=submit]");
  const fill = async (title: string) => {
    await L(page, "Store").selectOption(`${SLUG}-renamed`);
    await L(page, "Title").fill(title);
    await L(page, "Offer type").selectOption("percent");
    await L(page, "Coupon code").fill(`E2E${RUN}`.toUpperCase());
    await L(page, "Percent off").fill("15");
    await page.getByRole("radio", { name: /^Published/ }).check();
  };
  await fill("TEST FIXTURE 15% off");
  await L(page, "Expires (Eastern time)").fill("2030-12-31T23:59");
  await page.getByRole("button", { name: "Create coupon" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Created" })).toBeVisible();
  await expect(page.getByTestId("verification-summary")).toContainText("Not verified yet");
  await expect(L(page, "Expires (Eastern time)")).toHaveValue("2030-12-31T23:59");
  await check(page);
  await shot(page, "admin-coupon-edit");

  await page.goto("/admin/coupons/new/");
  await waitForHydration(page, "[data-testid=coupon-form] button[type=submit]");
  await fill("TEST FIXTURE copy");
  await page.getByRole("button", { name: "Create coupon" }).click();
  await expect(L(page, "Coupon code")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/already used by a live coupon/)).toBeVisible();
});

test("an editor adds a deal; the percentage is calculated from the prices", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/deals/new/");
  await waitForHydration(page, "[data-testid=deal-form] button[type=submit]");
  await L(page, "Store").selectOption(`${SLUG}-renamed`);
  await L(page, "Title").fill("TEST FIXTURE Deal");
  await L(page, "Product name").fill("TEST FIXTURE Product");
  await L(page, "Product page").fill(`https://www.catalog-${RUN}.example/product`);
  await L(page, "Original price ($)").fill("80");
  await L(page, "Sale price ($)").fill("60");
  await page.getByRole("checkbox", { name: /^Hot/ }).check();
  await page.getByRole("button", { name: "Create deal" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Created" })).toBeVisible();
  await expect(page.getByText("25% off (calculated)")).toBeVisible();
  await check(page);
  await shot(page, "admin-deal-edit");
  await page.goto("/admin/deals/");
  await expect(page.getByRole("link", { name: "TEST FIXTURE Deal" })).toBeVisible();
  await check(page);
});
