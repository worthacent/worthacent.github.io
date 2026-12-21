/**
 * Phase 8A (D-074) admin shell, role permissions and authenticator-app 2FA.
 * Runs ONLY against the isolated worthacent_e2e_test database (accounts
 * project, see playwright.config.ts). Staff accounts are TEST FIXTURES seeded
 * by scripts/e2e-accounts-seed.ts. Setup keys and recovery codes exist only
 * in this test run's memory and are masked in every screenshot.
 */
import { expect, test, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";
import { totp } from "../../support/totp";

const SHOTS = "docs/screenshots/phase8";
const PASSWORD = process.env.E2E_MOD_PASSWORD ?? "";
const MODERATOR = "moderator@e2e-test.example";
const EDITOR = "editor@e2e-test.example";
const ADMIN = "admin@e2e-test.example";
const SUPER = "super@e2e-test.example";
const STORE = { slug: "test-fixture-trail-shop", domain: "trail-shop.example" };

test.describe.configure({ mode: "serial" });

/** Anything secret on screen is covered before a screenshot is written. */
const SECRET_SELECTORS = ['[data-testid="setup-key"]', '[data-testid="setup-link"]', '[data-testid="recovery-codes"]'];

async function shot(page: Page, name: string) {
  const mask = SECRET_SELECTORS.map((s) => page.locator(s));
  for (const [label, width] of [["mobile", 390], ["desktop", 1440]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS}/${name}-${label}.png`, fullPage: true, caret: "initial", animations: "disabled", mask, maskColor: "#334155" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function expectAccessible(page: Page) {
  expect(await axe(page)).toEqual([]);
}

async function expectResponsive(page: Page) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function signIn(page: Page, email: string, next = "/admin/") {
  await page.context().clearCookies();
  await page.goto(`/login/?next=${encodeURIComponent(next)}`);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /^Password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function expectNotFound(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
  const html = await page.content();
  expect(html).not.toMatch(/Two-factor authentication for your staff account|Live figures from the database/);
  expect(html).toMatch(/<meta name="robots" content="noindex/);
}

const adminNav = (page: Page) => page.getByRole("navigation", { name: "Admin" });

let setupKey = "";
let recoveryCodes: string[] = [];
let signInCode = "";

test.beforeAll(() => {
  if (PASSWORD.length < 16) throw new Error("E2E_MOD_PASSWORD is not set for the accounts project");
});

test("guests get the not-found page for every admin page, with private headers", async ({ page, request }) => {
  for (const path of ["/admin/", "/admin/security/", "/admin/moderation/"]) await expectNotFound(page, path);
  const res = await request.get("/admin/");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
  const tfa = await request.get("/login/two-factor/");
  expect(tfa.headers()["cache-control"]).toContain("no-store");
});

test("the two-factor step without a challenge asks to sign in again", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login/two-factor/?next=/admin/");
  await expect(page.getByText("Sign in again")).toBeVisible();
  await expect(page.getByLabel("Authentication code")).toHaveCount(0);
  await expectAccessible(page);
});

test("moderators see moderation figures only, and 2FA is optional for them", async ({ page }) => {
  await signIn(page, MODERATOR);
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.getByTestId("stat-pending-submissions")).toHaveText(/^\d+$/);
  await expect(page.getByRole("heading", { name: "Catalog" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Recent staff activity" })).toHaveCount(0);
  await expect(adminNav(page).getByRole("link")).toHaveText(["Dashboard", "Moderation queue", "Submissions", "Reviews", "Verifications", "Users", "Audit log", "Security"]);
  await expect(adminNav(page).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await expectAccessible(page);
  await expectResponsive(page);
  expect(await smallTargets(page, "main", 24)).toEqual([]);
  await shot(page, "dashboard-moderator");

  // The header's account menu leads to the admin area.
  await page.goto("/admin/security/");
  await expect(page.getByTestId("tfa-status")).toHaveText("Off");
  await expect(page.getByText("It is optional for your role")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start setup" })).toBeVisible();
  await page.goto("/admin/moderation/");
  await expect(page.getByRole("heading", { level: 1, name: "Moderation queue" })).toBeVisible();
});

test("editors see catalog figures but not staff activity", async ({ page }) => {
  await signIn(page, EDITOR);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Catalog" })).toBeVisible();
  // The seeded fixture database has exactly two published TEST FIXTURE stores.
  await expect(page.getByTestId("stat-stores")).toHaveText("2");
  await expect(page.getByTestId("stat-verified-coupons")).toHaveText(/^\d+$/);
  await expect(page.getByRole("heading", { name: "Recent staff activity" })).toHaveCount(0);
  await expectAccessible(page);
  await expectResponsive(page);
  await shot(page, "dashboard-editor");
});

test("a crafted moderation request with an un-enrolled administrator session changes nothing", async ({ page, browser }) => {
  // 1. The editor submits a TEST FIXTURE coupon (staff can contribute; they cannot moderate their own).
  await signIn(page, EDITOR, "/submit-coupon/?store=" + STORE.slug);
  await expect(page.getByRole("heading", { level: 1, name: "Submit a coupon" })).toBeVisible();
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Offer link").fill(`https://www.${STORE.domain}/guard-test`);
  await page.getByLabel("Coupon code").fill("GUARDE2E");
  await page.getByLabel("Discount type").selectOption("percent");
  await page.getByLabel("Coupon title").fill("TEST FIXTURE guard check coupon");
  await page.getByRole("button", { name: "Submit coupon" }).click();
  await expect(page.getByText(/sent for review/)).toBeVisible();

  // 2. The moderator presses Approve; the real Server Action POST is captured and NOT sent.
  await signIn(page, MODERATOR, "/admin/moderation/");
  await waitForHydration(page, "form button[type=submit]");
  const item = page.locator("article", { has: page.getByRole("heading", { name: "TEST FIXTURE guard check coupon" }) });
  let captured: { headers: Record<string, string>; body: Buffer } | undefined;
  await page.route("**/admin/moderation/**", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    captured = { headers: route.request().headers(), body: route.request().postDataBuffer() ?? Buffer.alloc(0) };
    await route.abort();
  });
  await item.getByRole("button", { name: /^Approve/ }).click();
  await expect.poll(() => captured !== undefined).toBe(true);
  await page.unroute("**/admin/moderation/**");
  expect(captured!.headers["next-action"]).toBeTruthy();

  // 3. Replay it verbatim (same Origin and action) with a super administrator session that has no 2FA.
  const replay = async (email: string) => {
    const ctx = await browser.newContext({ baseURL: page.url() });
    const p = await ctx.newPage();
    await signIn(p, email, "/admin/security/");
    await p.waitForURL(/\/admin\/security\//);
    const res = await p.request.post("/admin/moderation/", {
      headers: { ...captured!.headers, cookie: (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ") },
      data: captured!.body,
    });
    const text = await res.text();
    await ctx.close();
    return text;
  };
  const refused = await replay(SUPER);
  expect(refused).toContain("You do not have permission to do that.");
  await page.reload();
  await expect(item).toBeVisible();

  // 4. Control: the moderator's own session replaying the same request does approve it.
  const accepted = await replay(MODERATOR);
  expect(accepted).toContain("Approved and published.");
  await page.reload();
  await expect(item).toHaveCount(0);
});

test("administrators must set up 2FA before anything else in the admin area", async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page).toHaveURL(/\/admin\/security\/$/);
  await expect(page.getByText("Set up two-factor authentication to continue")).toBeVisible();
  await expect(adminNav(page).getByRole("link")).toHaveText(["Security"]);
  await page.goto("/admin/moderation/");
  await expect(page).toHaveURL(/\/admin\/security\/$/);
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "security-required");

  // Wrong password first: nothing starts.
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill("not the right password at all");
  await page.getByRole("button", { name: "Start setup" }).click();
  await expect(page.getByText("The password is incorrect.")).toBeVisible();

  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Start setup" }).click();
  const keyEl = page.getByTestId("setup-key");
  await expect(keyEl).toBeVisible();
  setupKey = ((await keyEl.textContent()) ?? "").replace(/\s+/g, "");
  expect(setupKey).toMatch(/^[A-Z2-7]{16,}$/);
  await expect(page.getByTestId("setup-link")).toHaveAttribute("href", /^otpauth:\/\/totp\//);
  // Recovery codes are shown with the key, before the code is entered.
  const codes = page.getByTestId("recovery-codes").getByRole("listitem");
  await expect(codes).toHaveCount(10);
  recoveryCodes = (await codes.allTextContents()).map((c) => c.trim());
  for (const c of recoveryCodes) expect(c).toMatch(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/);
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "security-setup-key");

  await page.getByLabel("Authentication code").fill(totp(setupKey) === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Turn on two-factor authentication" }).click();
  await expect(page.getByText(/That code is not correct/)).toBeVisible();
  await expect(page.getByTestId("setup-key")).toBeVisible();

  await page.getByLabel("Authentication code").fill(totp(setupKey));
  await page.getByRole("button", { name: "Turn on two-factor authentication" }).click();
  // A fresh page with the replaced session: the key and codes are gone from the screen.
  await expect(page).toHaveURL(/\/admin\/security\/\?enabled=1$/);
  await expect(page.getByText("Two-factor authentication is on. Your other devices were signed out.")).toBeVisible();
  await expect(page.getByTestId("tfa-status")).toHaveText("On");
  await expect(page.getByTestId("setup-key")).toHaveCount(0);
  await expect(page.getByTestId("recovery-codes")).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, "security-enabled");

  // The rest of the admin area is open now.
  await adminNav(page).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(adminNav(page).getByRole("link")).toHaveText(["Dashboard", "Reports", "Moderation queue", "Submissions", "Reviews", "Verifications", "Merchants", "Categories", "Coupons", "Deals", "Articles", "Authors", "Media", "Homepage", "SEO", "Redirects", "Import and export", "Users", "Affiliate links", "Audit log", "Settings", "Security"]);
  const activity = page.getByRole("table", { name: /most recent audited actions/ });
  await expect(activity.getByRole("row", { name: /Test Administrator Turned on two-factor authentication/ })).toBeVisible();
  // Recovery codes never reach the audit log or the page again.
  for (const c of recoveryCodes) expect(await page.content()).not.toContain(c);
  await expectAccessible(page);
  await expectResponsive(page);
  await shot(page, "dashboard-admin");

  await page.goto("/admin/security/");
  await expect(page.getByTestId("tfa-status")).toHaveText("On");
  await expect(page.getByRole("button", { name: /Turn off/ })).toHaveCount(0);
  await expect(page.getByText("It is required for your role.")).toBeVisible();
});

test("an administrator's sign-in asks for an authenticator code", async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page).toHaveURL(/\/login\/two-factor\/\?next=%2Fadmin%2F$/);
  // No session yet: the admin area is still closed.
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name.endsWith("session_token"))).toBe(false);
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "sign-in-two-factor");

  await page.getByLabel("Authentication code").fill("12345");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText("Enter the 6-digit code from your authenticator app.")).toBeVisible();
  await page.getByLabel("Authentication code").fill(totp(setupKey) === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText(/That code is not correct/)).toBeVisible();

  // The setup code was used moments ago and is refused as a replay (D-077); the
  // next 30-second step's code is accepted (Better Auth allows one step of drift).
  signInCode = totp(setupKey, Date.now() + 30_000);
  await page.getByLabel("Authentication code").fill(signInCode);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
});

test("a code that already signed in cannot be replayed", async ({ page }) => {
  expect(signInCode).toMatch(/^\d{6}$/);
  await signIn(page, ADMIN);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Authentication code").fill(signInCode);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText("That code was already used. Wait for the next code in your authenticator app.")).toBeVisible();
  await expect(page).toHaveURL(/\/login\/two-factor\//);
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name.endsWith("session_token"))).toBe(false);
  await expectAccessible(page);
});

test("a recovery code signs in once", async ({ page }) => {
  expect(recoveryCodes).toHaveLength(10);
  await signIn(page, ADMIN);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("button", { name: "Use a recovery code instead" }).click();
  await page.getByLabel("Recovery code").fill(recoveryCodes[0]);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/$/);

  await signIn(page, ADMIN);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("button", { name: "Use a recovery code instead" }).click();
  await page.getByLabel("Recovery code").fill(recoveryCodes[0]);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText("That recovery code is not correct or was already used.")).toBeVisible();
});

test("the 2FA code step refuses a forged Origin", async ({ page }) => {
  await signIn(page, ADMIN);
  await waitForHydration(page, "form button[type=submit]");
  await page.route("**/login/two-factor/**", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const res = await route.fetch({ headers: { ...route.request().headers(), origin: "https://attacker.example" } });
    await route.fulfill({ response: res });
  });
  await page.getByLabel("Authentication code").fill(totp(setupKey));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  // Next.js's own Server Action check or ours refuses it; either way no session is created.
  await page.waitForTimeout(1500);
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name.endsWith("session_token"))).toBe(false);
  await page.unroute("**/login/two-factor/**");
});
