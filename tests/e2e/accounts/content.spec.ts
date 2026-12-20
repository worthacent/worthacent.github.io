/**
 * Phase 8D (D-080): media library, homepage settings, verification records,
 * import and export in the browser. Runs ONLY against the isolated
 * worthacent_e2e_test database (accounts project), after catalog.spec.ts
 * (files run in name order, one worker): it records a check on the coupon that
 * file created. Every record and image is a TEST FIXTURE generated here.
 *
 * One editor session for the whole file (sign-in is rate limited). Editors can
 * use all four areas except committing an import and editing the verification
 * rules, which are administrator-only: staff.spec.ts covers both in the
 * super administrator's session (and the integration tests cover them too).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

const SHOTS = "docs/screenshots/phase8";
const PASSWORD = process.env.E2E_MOD_PASSWORD ?? "";
const EDITOR = "editor@e2e-test.example";
const RUN = Date.now().toString(36);

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const L = (page: Page, label: string) => page.getByLabel(new RegExp(`^${escapeRe(label)}(?:\\s*\\*\\s*\\(required\\))?$`)).filter({ visible: true });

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

let editor: Page;
async function editorPage(browser: Browser, path: string): Promise<Page> {
  if (!editor) {
    editor = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
    await editor.goto(`/login/?next=${encodeURIComponent(path)}`);
    await waitForHydration(editor, "form button[type=submit]");
    await editor.getByLabel("Email").fill(EDITOR);
    await editor.getByRole("textbox", { name: /^Password\b/ }).fill(PASSWORD);
    await editor.getByRole("button", { name: "Sign in" }).click();
    await editor.waitForURL((u) => u.pathname === path);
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

let bannerId = "";

test("an editor uploads a banner image, previews it and publishes it", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/media/");
  await expect(page.getByRole("heading", { level: 1, name: "Media library" })).toBeVisible();
  await page.getByRole("link", { name: /Upload an image/ }).first().click();
  await waitForHydration(page, "form button[type=submit]");
  const png = await sharp({ create: { width: 1600, height: 400, channels: 3, background: { r: 14, g: 116, b: 144 } } })
    .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="400"><text x="80" y="230" font-size="120" fill="#fff" font-family="sans-serif">TEST FIXTURE banner</text></svg>') }])
    .png()
    .toBuffer();
  await L(page, "What it is for").selectOption("banner");
  await page.locator('input[type=file][name=file]').setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: png });
  await expect(page.getByTestId("media-preview")).toBeVisible();
  await L(page, "Name").fill(`TEST FIXTURE banner ${RUN}`);
  await L(page, "Alt text").fill("TEST FIXTURE teal banner");
  await page.getByRole("radio", { name: /^Created by WorthACent/ }).check();
  await page.getByRole("checkbox", { name: /right to use this image/ }).check();
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/media\/[A-Za-z0-9_-]{12}\/\?saved=uploaded$/);
  bannerId = new URL(page.url()).pathname.split("/")[3]!;
  await expect(page.getByRole("img", { name: "TEST FIXTURE teal banner" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page).toHaveURL(/saved=published/);
  await check(page);
  await shot(page, "admin-media-detail");

  await page.goto("/admin/media/?kind=banner");
  await expect(page.getByRole("link", { name: new RegExp(`TEST FIXTURE banner ${RUN}`) })).toBeVisible();
  await check(page);
  await shot(page, "admin-media-list");
});

test("an editor turns on the homepage banner; the homepage shows it", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/homepage/");
  await waitForHydration(page, "[data-testid=homepage-form] button[type=submit]");
  await page.getByRole("radio", { name: new RegExp(`TEST FIXTURE banner ${RUN}`) }).check();
  await L(page, "Banner text for screen readers").fill("TEST FIXTURE winter banner");
  await L(page, "Links to").fill("https://elsewhere.example/");
  await page.getByRole("checkbox", { name: "Show the banner" }).check();
  await page.getByRole("button", { name: "Save homepage settings" }).click();
  await expect(L(page, "Links to")).toHaveAttribute("aria-invalid", "true");
  await L(page, "Links to").fill("/deals/");
  await page.getByRole("button", { name: "Save homepage settings" }).click();
  await expect(page).toHaveURL(/\/admin\/homepage\/\?saved=updated$/);
  await check(page);
  await shot(page, "admin-homepage");

  await page.goto("/");
  const banner = page.locator('[data-home-section="home-banner"]');
  await expect(banner.getByRole("img", { name: "TEST FIXTURE winter banner" })).toBeVisible();
  await expect(banner.getByRole("link")).toHaveAttribute("href", "/deals/");
  const src = await banner.getByRole("img").getAttribute("src");
  expect(src).toBe(`/media/${bannerId}/full.webp`);
  const file = await page.request.get(src!);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toBe("image/webp");
});

test("an editor records a verification from the queue and sees it in the history", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/verifications/");
  await expect(page.getByRole("heading", { level: 1, name: "Verifications" })).toBeVisible();
  // The coupon catalog.spec.ts created has never been checked.
  const row = page.getByRole("row", { name: /TEST FIXTURE 15% off/ }).first();
  await expect(row).toContainText("Never verified");
  await check(page);
  await shot(page, "admin-verifications");
  await row.getByRole("link", { name: /Record a check/ }).click();
  await waitForHydration(page, "[data-testid=verification-form] button[type=submit]");
  await page.getByRole("button", { name: "Record verification" }).click();
  await expect(page.getByText("Choose how the coupon was checked.")).toBeVisible();
  await page.getByRole("radio", { name: /^Staff checkout test/ }).check();
  await page.getByRole("radio", { name: /^Worked/ }).check();
  await L(page, "Evidence note").fill(`TEST FIXTURE ${RUN}: the code took 15% off the cart total at checkout.`);
  await page.getByRole("checkbox", { name: /really happened as described/ }).check();
  await page.getByRole("button", { name: "Record verification" }).click();
  await expect(page).toHaveURL(/saved=recorded$/);
  await expect(page.getByTestId("verification-summary")).toContainText("Successful checks1");
  await expect(page.getByTestId("verification-history")).toContainText(`TEST FIXTURE ${RUN}`);
  await expect(page.getByTestId("verification-history")).toContainText("by Test Editor");
  await check(page);
  await shot(page, "admin-verification-record");
  // Editors see the rules but cannot change them.
  await page.goto("/admin/verifications/");
  await expect(page.getByTestId("rules-form")).toHaveCount(0);
});

test("an editor runs an import dry run (no commit) and downloads an export", async ({ browser }) => {
  const page = await editorPage(browser, "/admin/import/");
  await waitForHydration(page, "[data-testid=import-form] button[type=submit]");
  const csv = `name,website_url,status\nTEST FIXTURE Import ${RUN},https://www.import-${RUN}.example/,draft\n,http://bad.example/,live\n`;
  await page.locator('input[type=file][name=file]').setInputFiles({ name: "stores.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await L(page, "A CSV file contains").selectOption("stores");
  await page.getByRole("button", { name: "Run a dry run" }).click();
  const report = page.getByTestId("import-report");
  await expect(report).toContainText("Errors");
  await expect(report).toContainText("line 3");
  await expect(page.getByTestId("import-commit")).toHaveCount(0);
  // Fix the file and check again: the counts are shown; an editor still cannot commit.
  await page.locator('input[type=file][name=file]').setInputFiles({ name: "stores.csv", mimeType: "text/csv", buffer: Buffer.from(csv.split("\n").slice(0, 2).join("\n") + "\n") });
  await page.getByRole("button", { name: "Run a dry run" }).click();
  await expect(page.getByText(/Dry run complete\. Nothing was written/)).toBeVisible();
  await expect(report.getByRole("row", { name: /Stores/ })).toContainText("1");
  await expect(page.getByTestId("import-commit")).toHaveCount(0);
  await check(page);
  await shot(page, "admin-import");

  const res = await page.request.get("/admin/export/stores.csv");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("text/csv; charset=utf-8");
  const text = await res.text();
  expect(text.replace(/^\uFEFF/, "").split("\r\n")[0]).toBe("name,slug,website_url,status,aliases,category_slugs,description,featured_on_home,featured_order,logo_url");
  expect(text).not.toContain(`TEST FIXTURE Import ${RUN}`);
});
