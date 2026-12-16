/**
 * Phase 7 (D-071) end-to-end account and community flows. Runs ONLY against
 * the isolated worthacent_e2e_test database (see playwright.config.ts) with
 * the development email outbox. All accounts and stores are TEST FIXTURES.
 */
import { expect, test, type Page } from "@playwright/test";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration } from "../helpers";

const SHOTS = "docs/screenshots/phase7";
const RUN = Date.now().toString(36);
const MEMBER = { name: "Test Member", email: `member-${RUN}@e2e-test.example`, password: "a long test passphrase 1" };
const NEW_PASSWORD = "another long test passphrase 2";
const MODERATOR = { email: "moderator@e2e-test.example", password: process.env.E2E_MOD_PASSWORD ?? "" };
const STORE = { name: "TEST FIXTURE Trail Shop", slug: "test-fixture-trail-shop", domain: "trail-shop.example" };

test.describe.configure({ mode: "serial" });

async function shot(page: Page, name: string) {
  for (const [label, width] of [["mobile", 390], ["desktop", 1440]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS}/${name}-${label}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function expectAccessible(page: Page) {
  expect(await axe(page)).toEqual([]);
}

async function outboxLink(page: Page, to: string, kind: string): Promise<string> {
  await page.goto("/dev/outbox/");
  const link = page.locator(`li[data-to="${to}"][data-kind="${kind}"] a[data-action-link]`).first();
  await expect(link).toBeVisible();
  return (await link.getAttribute("href"))!;
}

async function signIn(page: Page, email: string, password: string, next?: string) {
  await page.goto(next ? `/login/?next=${encodeURIComponent(next)}` : "/login/");
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /^Password\b/ }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * Staff pages answer everyone else with the not-found page. Under
 * cacheComponents the role check runs inside Suspense, so the 404 is streamed
 * with status 200 (a soft 404, noindex); no queue data is sent.
 */
async function expectNotFoundQueue(page: Page) {
  await page.goto("/admin/moderation/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
  await expect(page.getByRole("heading", { name: "Moderation queue" })).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toMatch(/Nothing to review|waiting, oldest first/);
  expect(html).toMatch(/<meta name="robots" content="noindex/);
}

/**
 * Reuses the member's session from the sign-in test. Signing in for every test
 * would trip the real sign-in limit (10 per address per 15 minutes), which the
 * tests must respect, not raise.
 */
let memberCookies: Awaited<ReturnType<import("@playwright/test").BrowserContext["cookies"]>> = [];
async function asMember(page: Page, path: string) {
  expect(memberCookies.length).toBeGreaterThan(0);
  await page.context().addCookies(memberCookies);
  await page.goto(path);
}

async function signOut(page: Page) {
  await page.context().clearCookies();
}

test.beforeAll(() => {
  if (MODERATOR.password.length < 16) throw new Error("E2E_MOD_PASSWORD is not set for the accounts project");
});

test("guests: sign-in pages work, protected pages do not open, contributing asks for an account", async ({ page, request }) => {
  await page.goto("/login/");
  await waitForHydration(page, "form button[type=submit]");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "login");

  await page.goto("/register/");
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "register");

  await page.goto("/forgot-password/");
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "forgot-password");

  await page.goto("/account/");
  await expect(page).toHaveURL(/\/login\/\?next=%2Faccount%2F/);

  await expectNotFoundQueue(page);

  await page.goto("/submit-coupon/");
  await expect(page.getByRole("main").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login/?next=%2Fsubmit-coupon%2F");
  await shot(page, "submit-coupon-guest");

  const me = await (await request.get("/api/account/me/")).json();
  expect(me).toEqual({ user: null });
  const head = await request.get("/login/");
  expect(head.headers()["cache-control"]).toContain("no-store");
  expect(head.headers()["x-robots-tag"]).toContain("noindex");
});

test("registration shows the same answer for a new and an existing address", async ({ page }) => {
  // The second attempt uses the address that now has an account.
  for (const email of [MEMBER.email, MEMBER.email]) {
    await page.goto("/register/");
    await waitForHydration(page, "form button[type=submit]");
    await page.getByLabel("Display name").fill(MEMBER.name);
    await page.getByLabel("Email").fill(email);
    await page.getByRole("textbox", { name: /^Password\b/ }).fill(MEMBER.password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Check your email", { exact: true })).toBeVisible();
  }
  await shot(page, "register-done");
});

test("form errors are announced and tied to their fields", async ({ page }) => {
  await page.goto("/register/");
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("button", { name: "Create account" }).click();
  const name = page.getByLabel("Display name");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expectAccessible(page);
  await shot(page, "register-errors");
});

test("an unconfirmed account cannot sign in; the emailed link confirms it", async ({ page }) => {
  await signIn(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText(/confirm your email address first/i)).toBeVisible();

  const link = await outboxLink(page, MEMBER.email, "verify-email");
  expect(new URL(link).search).toBe("");
  expect(new URL(link).hash).toMatch(/^#token=/);
  await page.goto(link);
  await expect(page.getByText("Email confirmed")).toBeVisible();
  // The token is removed from the address bar.
  expect(new URL(page.url()).hash).toBe("");
  await expectAccessible(page);
  await shot(page, "verify-email");

  await page.goto("/verify-email/#token=not-a-real-token-at-all");
  await expect(page.getByText(/not valid/i)).toBeVisible();
});

test("sign-in rejects a wrong password with a generic message, then signs in", async ({ page }) => {
  await signIn(page, MEMBER.email, "not the right password");
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await signIn(page, MEMBER.email, MEMBER.password, "/account/");
  await expect(page).toHaveURL(/\/account\/$/);
  await expect(page.getByRole("heading", { level: 1, name: `Hi, ${MEMBER.name}` })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "account-overview");
  // The header shows the member (fetched from /api/account/me/).
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("banner").getByRole("button", { name: MEMBER.name })).toBeVisible();
  memberCookies = await page.context().cookies();
});

test("a member cannot open the moderation queue", async ({ page }) => {
  await asMember(page, "/account/");
  await expectNotFoundQueue(page);
});

test("a Server Action sent with a forged Origin header changes nothing", async ({ page }) => {
  await asMember(page, "/account/profile/");
  await waitForHydration(page, "form button[type=submit]");
  let forged = 0;
  let seenOrigin: string | undefined;
  await page.route("**/account/profile/", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    forged++;
    // Sent by Playwright's request client (same cookies), so the header really is forged.
    const response = await route.fetch({ headers: { ...route.request().headers(), origin: "https://evil.example" } });
    await route.fulfill({ response });
    seenOrigin = "https://evil.example";
  });
  await page.getByLabel("Display name").fill("Forged Name");
  await page.getByRole("button", { name: "Save display name" }).click();
  await expect.poll(() => forged).toBeGreaterThan(0);
  await expect.poll(() => seenOrigin).toBe("https://evil.example");
  await page.unroute("**/account/profile/");
  await page.goto("/account/profile/");
  await expect(page.getByLabel("Display name")).toHaveValue(MEMBER.name);
});

test("members submit a coupon and a review, and save a store", async ({ page }) => {
  await asMember(page, `/submit-coupon/?store=${STORE.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: "Submit a coupon" })).toBeVisible();
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "submit-coupon");

  // A link on another website is refused.
  await page.getByLabel("Offer link").fill("https://other-site.example/sale");
  await page.getByLabel("Coupon code").fill(`E2E${RUN}`.toUpperCase().slice(0, 20));
  await page.getByLabel("Discount type").selectOption("percent");
  await page.getByLabel("Coupon title").fill("TEST FIXTURE 15% off trail gear");
  await page.getByRole("button", { name: "Submit coupon" }).click();
  await expect(page.getByText(/must be on TEST FIXTURE Trail Shop's website/)).toBeVisible();

  await page.getByLabel("Offer link").fill(`https://www.${STORE.domain}/sale`);
  await page.getByRole("button", { name: "Submit coupon" }).click();
  await expect(page.getByText(/sent for review/)).toBeVisible();

  await page.goto("/account/coupons/");
  await expect(page.getByText("TEST FIXTURE 15% off trail gear")).toBeVisible();
  await expect(page.getByText("Waiting for review")).toBeVisible();
  await expectAccessible(page);
  await shot(page, "account-coupons");

  await page.goto(`/submit-review/?store=${STORE.slug}`);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("4 stars").check();
  await page.getByLabel("Review title").fill("TEST FIXTURE helpful staff");
  await page.getByLabel("Your review").fill("TEST FIXTURE review: the order arrived on time and was packed well.");
  await expectAccessible(page);
  await shot(page, "submit-review");
  await page.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByText(/sent for review/)).toBeVisible();

  // Nothing is public before a moderator approves it.
  await page.goto(`/store/${STORE.slug}/reviews/`);
  await expect(page.getByText("TEST FIXTURE helpful staff")).toHaveCount(0);
  await page.goto(`/store/${STORE.slug}/`);
  await expect(page.getByText("TEST FIXTURE 15% off trail gear")).toHaveCount(0);
  await waitForHydration(page, "button[aria-pressed]");
  await page.getByRole("button", { name: `Save: ${STORE.name}` }).click();
  await expect(page.getByRole("button", { name: `Saved: ${STORE.name}` })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/account/saved/");
  await expect(page.getByRole("link", { name: STORE.name })).toBeVisible();
  await shot(page, "account-saved");

  await page.goto("/submit-deal/");
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "submit-deal");
});

test("moderators approve and reject with a reason; the member is notified", async ({ page }) => {
  await signIn(page, MODERATOR.email, MODERATOR.password, "/admin/moderation/");
  await expect(page.getByRole("heading", { level: 1, name: "Moderation queue" })).toBeVisible();
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  await shot(page, "moderation-queue");

  const coupon = page.locator("article", { has: page.getByRole("heading", { name: "TEST FIXTURE 15% off trail gear" }) });
  await coupon.getByRole("button", { name: /^Approve/ }).click();
  // A decided item leaves the queue; the live summary announces the new counts.
  await expect(coupon).toHaveCount(0);
  await expect(page.getByTestId("queue-summary")).toContainText("0 coupon and deal submissions and 1 review waiting");

  const review = page.locator("article", { has: page.getByRole("heading", { name: "TEST FIXTURE helpful staff" }) });
  await review.getByLabel("Reject").check();
  await review.getByRole("button", { name: /^Reject/ }).click();
  await expect(review.getByLabel("Reason for the submitter")).toHaveAttribute("aria-invalid", "true");
  await review.getByLabel("Reason for the submitter").fill("TEST FIXTURE reason: please describe your own experience.");
  await review.getByRole("button", { name: /^Reject/ }).click();
  await expect(review).toHaveCount(0);
  await expect(page.getByText("Nothing to review")).toBeVisible();

  await signOut(page);
  await asMember(page, "/account/notifications/");
  await expect(page.getByText(/is published/)).toBeVisible();
  await expect(page.getByText(/please describe your own experience/)).toBeVisible();
  await expectAccessible(page);
  await shot(page, "account-notifications");

  await page.goto(`/store/${STORE.slug}/`);
  await expect(page.locator("[data-offer-id]").getByText("TEST FIXTURE 15% off trail gear").first()).toBeVisible();
  await page.goto("/account/reviews/");
  await expect(page.getByText("Not published")).toBeVisible();
  await shot(page, "account-reviews");
});

test("profile and security page: devices, accessible at every width", async ({ page }) => {
  await asMember(page, "/account/profile/");
  await expect(page.getByText("This device")).toBeVisible();
  await waitForHydration(page, "form button[type=submit]");
  await expectAccessible(page);
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  expect(await smallTargets(page, "main", 24)).toEqual([]);
  await shot(page, "account-profile");
});

test("password reset: one-time link, every session ends, the old password stops working", async ({ page, browser }) => {
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, MEMBER.email, MEMBER.password, "/account/");
  await expect(otherPage).toHaveURL(/\/account\/$/);

  await page.goto("/forgot-password/");
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Email").fill(MEMBER.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/we sent a link to reset the password/)).toBeVisible();

  const link = await outboxLink(page, MEMBER.email, "reset-password");
  await page.goto(link);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("textbox", { name: /^New password/ }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
  await expectAccessible(page);
  await shot(page, "reset-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();

  // The other device was signed out.
  await otherPage.goto("/account/");
  await expect(otherPage).toHaveURL(/\/login\//);
  await other.close();

  // The same link cannot be used twice (opened afresh, as from the email).
  await page.goto("about:blank");
  await page.goto(link);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("textbox", { name: /^New password/ }).fill("third long passphrase 3");
  await page.getByLabel("Confirm new password").fill("third long passphrase 3");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/expired or was already used/)).toBeVisible();

  await signIn(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await signIn(page, MEMBER.email, NEW_PASSWORD, "/account/");
  await expect(page).toHaveURL(/\/account\/$/);
});

test("a member can delete their account", async ({ page }) => {
  await signIn(page, MEMBER.email, NEW_PASSWORD, "/account/profile/");
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("button", { name: "Delete my account…" }).click();
  // With both password forms open, every label must still point at its own field.
  await expectAccessible(page);
  expect(await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  })).toEqual([]);
  await shot(page, "delete-account");
  await page.getByLabel("Your password").fill(NEW_PASSWORD);
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(page).toHaveURL(/\/login\/\?deleted=1/);
  await expect(page.getByText(/account and its personal data were deleted/)).toBeVisible();
  await signIn(page, MEMBER.email, NEW_PASSWORD);
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
});
