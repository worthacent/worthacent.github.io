/**
 * Phase 8C (D-079): moderation in the admin shell, review reports, users and
 * staff, affiliate links. Runs ONLY against the isolated worthacent_e2e_test
 * database (accounts project); every record is a TEST FIXTURE on an .example
 * domain. Runs after admin.spec.ts (files run in name order, one worker).
 *
 * Two sessions for the whole file (sign-in is rate limited): the seeded super
 * administrator, who sets up two-factor authentication here, and the seeded
 * moderator. The setup key is masked in every screenshot.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { totp } from "../../support/totp";
import { axe, expectNoHorizontalOverflow, smallTargets, waitForHydration, WIDTHS } from "../helpers";

const SHOTS = "docs/screenshots/phase8";
const PASSWORD = process.env.E2E_MOD_PASSWORD ?? "";
const SUPER = "super@e2e-test.example";
const MODERATOR = "moderator@e2e-test.example";
const STORE = { name: "TEST FIXTURE Book Nook", slug: "test-fixture-book-nook", domain: "book-nook.example" };
const RUN = Date.now().toString(36);
const COUPON_TITLE = `TEST FIXTURE 8C ${RUN} tpyo`;
const COUPON_FIXED = `TEST FIXTURE 8C ${RUN} corrected`;
const REVIEW_TITLE = `TEST FIXTURE 8C review ${RUN}`;

test.describe.configure({ mode: "serial" });
// Each test runs several full accessibility and width checks plus screenshots against `next dev`.
test.setTimeout(180_000);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const L = (page: Page, label: string) => page.getByLabel(new RegExp(`^${escapeRe(label)}(?:\\s*\\*\\s*\\(required\\))?$`)).filter({ visible: true });
const adminNav = (page: Page) => page.getByRole("navigation", { name: "Admin" });

async function shot(page: Page, name: string) {
  const mask = ['[data-testid="setup-key"]', '[data-testid="setup-link"]', '[data-testid="recovery-codes"]'].map((s) => page.locator(s));
  for (const [label, width] of [["mobile", 390], ["desktop", 1440]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS}/${name}-${label}.png`, fullPage: true, caret: "initial", animations: "disabled", mask, maskColor: "#334155" });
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

async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/login/?next=${encodeURIComponent(next)}`);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /^Password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

let superPage: Page;
let modPage: Page;
async function open(browser: Browser): Promise<Page> {
  return (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
}

test.beforeAll(() => {
  if (PASSWORD.length < 16) throw new Error("E2E_MOD_PASSWORD is not set for the accounts project");
});

test.afterAll(async () => {
  await superPage?.context().close();
  await modPage?.context().close();
});

test("the super administrator sets up 2FA and then sees every 8C section", async ({ browser }) => {
  superPage = await open(browser);
  const page = superPage;
  await signIn(page, SUPER, "/admin/");
  await expect(page).toHaveURL(/\/admin\/security\/$/);
  await waitForHydration(page, "form button[type=submit]");
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Start setup" }).click();
  const keyEl = page.getByTestId("setup-key");
  await expect(keyEl).toBeVisible();
  const key = ((await keyEl.textContent()) ?? "").replace(/\s+/g, "");
  await page.getByLabel("Authentication code").fill(totp(key));
  await page.getByRole("button", { name: "Turn on two-factor authentication" }).click();
  await expect(page).toHaveURL(/\/admin\/security\/\?enabled=1$/);
  await expect(adminNav(page).getByRole("link")).toHaveText([
    "Dashboard", "Reports", "Moderation queue", "Submissions", "Reviews", "Verifications", "Merchants", "Categories", "Coupons", "Deals", "Articles", "Authors", "Media", "Homepage", "SEO", "Redirects", "Import and export", "Users", "Affiliate links", "Audit log", "Settings", "Security",
  ]);
});

test("members' contributions reach the new moderation pages", async ({ browser }) => {
  // The super administrator submits a coupon (staff are members too) ...
  await superPage.goto(`/submit-coupon/?store=${STORE.slug}`);
  await waitForHydration(superPage, "form button[type=submit]");
  await superPage.getByLabel("Offer link").fill(`https://www.${STORE.domain}/sale`);
  await superPage.getByLabel("Coupon code").fill(`E8C${RUN}`.toUpperCase().slice(0, 20));
  await superPage.getByLabel("Discount type").selectOption("percent");
  await superPage.getByLabel("Coupon title").fill(COUPON_TITLE);
  await superPage.getByRole("button", { name: "Submit coupon" }).click();
  await expect(superPage.getByText(/sent for review/)).toBeVisible();

  // ... and the moderator writes a review.
  modPage = await open(browser);
  await signIn(modPage, MODERATOR, `/submit-review/?store=${STORE.slug}`);
  await modPage.waitForURL((u) => u.pathname === "/submit-review/");
  await waitForHydration(modPage, "form button[type=submit]");
  await modPage.getByLabel("5 stars").check();
  await modPage.getByLabel("Review title").fill(REVIEW_TITLE);
  await modPage.getByLabel("Your review").fill("TEST FIXTURE review: quick delivery and the books were in good condition.");
  await modPage.getByRole("button", { name: "Submit review" }).click();
  await expect(modPage.getByText(/sent for review/)).toBeVisible();
});

test("a moderator corrects a submission before approving it, and the history shows it", async () => {
  const page = modPage;
  await page.goto("/admin/submissions/");
  await expect(page.getByRole("heading", { level: 1, name: "Submissions" })).toBeVisible();
  await check(page);
  await shot(page, "admin-submissions");
  await page.getByRole("link", { name: COUPON_TITLE }).click();
  await waitForHydration(page, "form button[type=submit]");
  await expect(page.getByTestId("contributor")).toContainText("Test Super Administrator");
  await check(page);
  await shot(page, "admin-submission-detail");

  // Rejecting needs a reason.
  await page.getByLabel(/^Reject/).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Reject submission" }).click();
  await expect(L(page, "Reason")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel(/^Approve and publish/).filter({ visible: true }).check();
  await L(page, "Title").fill(COUPON_FIXED);
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page).toHaveURL(/\?saved=approved$/);
  await expect(page.getByText("Approved and published. The contributor was notified.")).toBeVisible();
  await expect(page.getByTestId("history")).toContainText("Corrected before approval: title");
  await expect(page.getByTestId("submitted-values")).toContainText(COUPON_FIXED);
  await check(page);
  await shot(page, "admin-submission-approved");
});

test("a published review is reported by a member and removed with a reason", async () => {
  const page = superPage;
  await page.goto("/admin/reviews/");
  await page.getByRole("link", { name: REVIEW_TITLE }).click();
  await waitForHydration(page, "form button[type=submit]");
  await check(page);
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page).toHaveURL(/\?saved=approved$/);

  // The public page offers "Report" under each published review.
  await page.goto(`/store/${STORE.slug}/reviews/`);
  const review = page.locator("article", { has: page.getByRole("heading", { name: REVIEW_TITLE }) });
  await expect(review).toBeVisible();
  await waitForHydration(page, "summary");
  await review.locator("summary", { hasText: "Report" }).click();
  await review.getByLabel("Spam or advertising").check();
  await check(page);
  await shot(page, "review-report");
  await review.getByRole("button", { name: "Send report" }).click();
  await expect(review.getByText(/Thanks for the report/)).toBeVisible();

  await page.goto("/admin/reviews/?status=reported");
  await expect(page.getByRole("row", { name: new RegExp(REVIEW_TITLE) })).toContainText("1 open");
  await check(page);
  await shot(page, "admin-reviews-reported");
  await page.getByRole("link", { name: REVIEW_TITLE }).click();
  await waitForHydration(page, "form button[type=submit]");
  await expect(page.getByTestId("reports")).toContainText("Spam or advertising");
  await page.getByLabel(/^Remove from the site/).filter({ visible: true }).check();
  await L(page, "Reason").selectOption("spam");
  await check(page);
  await shot(page, "admin-review-detail");
  await page.getByRole("button", { name: "Remove review" }).click();
  await expect(page).toHaveURL(/\?saved=removed$/);
  await expect(page.getByTestId("reports")).toContainText("Review removed");

  await page.goto(`/store/${STORE.slug}/reviews/`);
  await expect(page.getByRole("heading", { name: REVIEW_TITLE })).toHaveCount(0);
});

test("affiliate links: validated destination, password, deactivation falls back to the merchant", async () => {
  const page = superPage;
  await page.goto("/admin/affiliate-links/");
  await expect(page.getByText(/No affiliate networks are approved yet/)).toBeVisible();
  await check(page);
  await shot(page, "admin-affiliate-links-empty");

  await page.getByRole("link", { name: "Add a link" }).click();
  await waitForHydration(page, "[data-testid=affiliate-form] select, [data-testid=affiliate-form] button[type=submit]");
  await L(page, "Store").selectOption({ label: STORE.name });
  await expect(L(page, "Store")).not.toHaveValue("");
  await L(page, "Network or program").fill("TEST FIXTURE merchant referral");
  await L(page, "Link").fill("https://tracker.example/click");
  await L(page, "Tracking parameters").fill("utm_source=worthacent");
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create link" }).click();
  await expect(page.getByText(/must be on the merchant's website/)).toBeVisible();
  await check(page);
  await shot(page, "admin-affiliate-link-new");

  await L(page, "Link").fill(`https://www.${STORE.domain}/partners`);
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create link" }).click();
  await expect(page).toHaveURL(/\/admin\/affiliate-links\/[0-9a-f]{24}\/\?saved=created$/);
  await expect(L(page, "Tracking parameters")).toHaveValue("utm_source=worthacent");
  await expect(page.getByText("Active, in use")).toBeVisible();
  await expect(page.getByTestId("affiliate-clicks")).toContainText("Last 30 days");
  await check(page);
  await shot(page, "admin-affiliate-link-detail");

  await page.getByTestId("affiliate-toggle").getByRole("button", { name: "Deactivate" }).click();
  await expect(page).toHaveURL(/\?saved=deactivated$/);
  await expect(page.getByText(/fall back to the merchant's own website/)).toBeVisible();
});

test("the moderator can view users but not manage them or affiliate links", async () => {
  const page = modPage;
  await page.goto("/admin/users/");
  await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();
  await page.getByRole("link", { name: "Test Super Administrator" }).click();
  await expect(page.getByTestId("account-summary")).toBeVisible();
  await expect(page.getByTestId("suspension")).toHaveCount(0);
  await expect(page.getByTestId("role")).toHaveCount(0);
  await page.goto("/admin/affiliate-links/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
});

test("the super administrator suspends the moderator: signed out at once, sign-in refused, then reinstated", async () => {
  const page = superPage;
  await page.goto("/admin/users/?q=moderator%40e2e");
  await page.setViewportSize({ width: 320, height: 900 });
  await check(page);
  await shot(page, "admin-users");
  await page.getByRole("link", { name: "Test Moderator" }).click();
  await waitForHydration(page, "form button[type=submit]");
  await expect(page.getByTestId("user-reviews")).toContainText(REVIEW_TITLE);
  await expect(page.getByTestId("role")).toBeVisible();
  await check(page);
  await shot(page, "admin-user-profile");

  await L(page, "Reason for the record").fill("TEST FIXTURE suspension for the end-to-end check");
  await page.getByRole("button", { name: /^Suspend Test Moderator/ }).click();
  await expect(page).toHaveURL(/\?saved=suspended$/);
  await expect(page.getByTestId("user-sessions")).toContainText("Not signed in anywhere.");
  await shot(page, "admin-user-suspended");

  // The moderator's open session no longer works, and signing in is refused.
  await modPage.goto("/admin/");
  await expect(modPage.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
  await modPage.context().clearCookies();
  await signIn(modPage, MODERATOR, "/admin/");
  await expect(modPage.getByText("This account is suspended, so it cannot sign in.")).toBeVisible();

  await page.getByRole("button", { name: /^Reinstate Test Moderator/ }).click();
  await expect(page).toHaveURL(/\?saved=reinstated$/);
  await expect(page.getByTestId("user-history")).toContainText("Reinstated by Test Super Administrator");
});

/* ------------------- Phase 8D close and 8E (D-080, D-081) ------------------- */
// Administrator-only steps reuse the super administrator's session above, so no extra
// sign-in is spent (sign-in is rate limited) and no limit is raised or bypassed.

const ARTICLE = { title: `TEST FIXTURE Research ${RUN}`, slug: `test-fixture-research-${RUN}` };
const AUTHOR = { name: `TEST FIXTURE Author ${RUN}`, slug: `test-fixture-author-${RUN}` };
const BODY = [
  "## What this TEST FIXTURE measured",
  "",
  "This is a **TEST FIXTURE** article used only by the end-to-end tests on the isolated database. It is not real research and never reaches the development or production database.",
  "",
  "- First TEST FIXTURE point, with a [link to the stores page](/stores/)",
  "- Second TEST FIXTURE point",
  "",
  "<b>raw HTML is shown as text</b> and [a script link](javascript:alert(1)) is not a link.",
].join("\n");

test("an administrator commits a reviewed import with the password, and the record is created as a draft", async () => {
  const page = superPage;
  await page.goto("/admin/import/");
  await waitForHydration(page, "[data-testid=import-form] button[type=submit]");
  const name = `TEST FIXTURE Committed ${RUN}`;
  const csv = `name,website_url,status\n${name},https://www.committed-${RUN}.example/,draft\n`;
  await page.locator("input[type=file][name=file]").setInputFiles({ name: "stores.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await L(page, "A CSV file contains").selectOption("stores");
  await page.getByRole("button", { name: "Run a dry run" }).click();
  await expect(page.getByText(/Dry run complete\. Nothing was written/)).toBeVisible();
  const commit = page.getByTestId("import-commit");
  await expect(commit).toBeVisible();
  // A wrong password writes nothing.
  await commit.getByRole("textbox", { name: /^Your password\b/ }).fill("not the password at all");
  await commit.getByRole("button", { name: "Commit import" }).click();
  await expect(page.getByText("Your password is incorrect.")).toBeVisible();
  await commit.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await commit.getByRole("button", { name: "Commit import" }).click();
  await expect(page.getByText(/Import committed: 1 created, 0 updated, 0 skipped/)).toBeVisible();
  await check(page);
  await shot(page, "admin-import-committed");
  await page.goto(`/admin/stores/?q=${encodeURIComponent(name)}`);
  const row = page.getByRole("row", { name: new RegExp(escapeRe(name)) });
  await expect(row).toContainText("Draft");
  // A draft is not public: its address shows the not-found page (`next dev` streams it with status 200; production answers 404).
  await page.goto(`/store/test-fixture-committed-${RUN}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not found/i);
  await expect(page.getByText(name).filter({ visible: true })).toHaveCount(0);
});

test("an administrator edits the verification rules in Settings, with an audit entry", async () => {
  const page = superPage;
  await page.goto("/admin/settings/");
  await waitForHydration(page, "[data-testid=rules-form] button[type=submit]");
  await expect(page.getByTestId("click-retention")).toContainText("days");
  const field = L(page, "“Did not work” reports before a recheck");
  const before = await field.inputValue();
  await field.fill("0");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText("Enter a whole number from 1 to 1000.")).toBeVisible();
  await L(page, "“Did not work” reports before a recheck").fill(String(Number(before) + 1));
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/\?saved=settings_saved$/);
  await expect(L(page, "“Did not work” reports before a recheck")).toHaveValue(String(Number(before) + 1));
  await check(page);
  await shot(page, "admin-settings");
  // The verifications page shows the new values read-only and links here.
  await page.goto("/admin/verifications/");
  await expect(page.getByText(new RegExp(`${Number(before) + 1} reports start a recheck`))).toBeVisible();
  await expect(page.getByRole("link", { name: "Change them in Settings" })).toBeVisible();
  // Put the approved value back.
  await page.goto("/admin/settings/");
  await waitForHydration(page, "[data-testid=rules-form] button[type=submit]");
  await L(page, "“Did not work” reports before a recheck").fill(before);
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page).toHaveURL(/saved=settings_saved$/);
  await page.goto("/admin/audit-logs/?action=settings.");
  await expect(page.getByTestId("audit-row").first()).toContainText("settings.update");
});

test("content: an author with recorded consent, a research article, and its public pages", async () => {
  const page = superPage;
  // "No article, no page" is checked by production.spec.ts against the empty dev database; here the
  // dev server's page cache can outlive a reseed done outside the app, so it is not asserted.

  await page.goto("/admin/authors/new/");
  await waitForHydration(page, "[data-testid=author-form] button[type=submit]");
  await L(page, "Name").fill(AUTHOR.name);
  await L(page, "Biography").fill("TEST FIXTURE biography for the end-to-end tests.");
  await page.getByRole("radio", { name: /^Published/ }).check();
  await page.getByRole("button", { name: "Create author" }).click();
  await expect(page.getByText("Record the person's consent before publishing their profile.")).toBeVisible();
  // The error moved focus down the form; under the fixed site header a side-navigation link counts as
  // "obscured" for axe at that scroll position. Check the page from the top, as it first appears.
  await page.evaluate(() => window.scrollTo(0, 0));
  await check(page);
  await shot(page, "admin-author-new");
  await page.getByRole("checkbox", { name: /agreed to a public author profile/ }).check();
  await L(page, "How consent was given").fill("TEST FIXTURE: agreed in writing; kept in the editorial records.");
  await page.getByRole("button", { name: "Create author" }).click();
  await expect(page).toHaveURL(/\/admin\/authors\/[0-9a-f]{24}\/\?saved=created$/);
  await expect(page.getByTestId("consent-recorded")).toContainText("Consent recorded by Test Super Administrator");
  await check(page);
  await shot(page, "admin-author-edit");

  await page.goto("/admin/articles/new/");
  await waitForHydration(page, "[data-testid=article-form] button[type=submit]");
  await page.getByRole("radio", { name: /^Research/ }).check();
  await L(page, "Title").fill(ARTICLE.title);
  await L(page, "Summary").fill("TEST FIXTURE summary of the research article.");
  await L(page, "Article text").fill("Too short to publish.");
  await page.getByRole("checkbox", { name: new RegExp(`^${escapeRe(AUTHOR.name)}`) }).check();
  await L(page, "Source links").fill("TEST FIXTURE source | https://example.com/source");
  await page.getByRole("radio", { name: /^Published/ }).check();
  await page.getByRole("button", { name: "Create article" }).click();
  await expect(page.getByText(/Write the article before publishing it/)).toBeVisible();
  await L(page, "Article text").fill(BODY);
  await page.getByRole("button", { name: "Create article" }).click();
  await expect(page).toHaveURL(/\/admin\/articles\/[0-9a-f]{24}\/\?saved=created$/);
  await expect(page.getByRole("link", { name: "View the article" })).toBeVisible();
  await check(page);
  await shot(page, "admin-article-edit");
  await page.getByRole("link", { name: "Preview" }).click();
  await expect(page.getByTestId("article-preview").getByRole("heading", { level: 1 })).toHaveText(ARTICLE.title);
  await page.goto("/admin/articles/");
  await expect(page.getByTestId(`article-row-${ARTICLE.slug}`)).toContainText("Published");
  await check(page);
  await shot(page, "admin-articles");

  // The public article: safe Markdown, byline, sources; no structured data before launch.
  await page.goto(`/blog/${ARTICLE.slug}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTICLE.title);
  // The innermost visible main (hidden Activity routes stay mounted).
  const main = page.locator("main").filter({ visible: true }).last();
  await expect(main.getByText("<b>raw HTML is shown as text</b>", { exact: false })).toBeVisible();
  await expect(main.locator("b")).toHaveCount(0);
  await expect(main.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(main.getByRole("link", { name: AUTHOR.name }).first()).toHaveAttribute("href", `/author/${AUTHOR.slug}/`);
  await expect(main.getByRole("link", { name: "TEST FIXTURE source" })).toHaveAttribute("rel", /nofollow/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await check(page);
  await shot(page, "public-article");

  await page.goto("/research/");
  await expect(page.getByRole("link", { name: ARTICLE.title })).toBeVisible();
  await check(page);
  await shot(page, "public-research");
  await page.goto("/blog/");
  await expect(page.getByRole("link", { name: ARTICLE.title })).toBeVisible();
  await page.goto(`/author/${AUTHOR.slug}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(AUTHOR.name);
  await expect(page.getByRole("link", { name: ARTICLE.title })).toBeVisible();
  await check(page);
  await shot(page, "public-author");
  // The homepage guides band switches on with the first genuine article (here, a test fixture on the isolated database).
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Shopping guides and research" }).getByRole("link", { name: ARTICLE.title })).toBeVisible();
});

test("SEO settings apply to the page; a redirect needs the password and then answers 301; the audit log shows both", async () => {
  const page = superPage;
  await page.goto("/admin/seo/");
  await check(page);
  await shot(page, "admin-seo");
  await page.getByRole("link", { name: "Articles (blog)" }).click();
  await waitForHydration(page, "[data-testid=seo-form] button[type=submit]");
  const title = `TEST FIXTURE Articles ${RUN}`;
  await L(page, "Title").fill(title);
  await expect(page.getByTestId("seo-snippet")).toContainText(title);
  await L(page, "Canonical path").fill("https://evil.example/");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText(/Other websites cannot be used/)).toBeVisible();
  await L(page, "Canonical path").fill("/blog/");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page).toHaveURL(/\/admin\/seo\/blog\/\?saved=seo_saved$/);
  await check(page);
  await shot(page, "admin-seo-page");
  await page.goto("/blog/");
  await expect(page).toHaveTitle(new RegExp(escapeRe(title)));

  const from = `/store/test-fixture-moved-${RUN}/`;
  await page.goto("/admin/redirects/new/");
  await waitForHydration(page, "[data-testid=redirect-form] button[type=submit]");
  await L(page, "Old address").fill(`/store/${STORE.slug}/`);
  await L(page, "New address").fill("/stores/");
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create redirect" }).click();
  await expect(page.getByText(/A published page lives at this address/)).toBeVisible();
  await L(page, "Old address").fill(from);
  await page.getByRole("textbox", { name: /^Your password\b/ }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create redirect" }).click();
  await expect(page).toHaveURL(/\/admin\/redirects\/[0-9a-f]{24}\/\?saved=redirect_saved$/);
  await check(page);
  await shot(page, "admin-redirect");
  // The proxy reloads its table at most once a minute.
  await expect
    .poll(async () => {
      const res = await page.request.get(from, { maxRedirects: 0 });
      return `${res.status()} ${res.headers().location ?? ""}`;
    }, { timeout: 75_000, intervals: [2_000, 5_000] })
    .toMatch(/^301 (?:http:\/\/127\.0\.0\.1:3002)?\/stores\/$/);

  await page.goto("/admin/audit-logs/");
  await expect(page.getByTestId("audit-row").filter({ hasText: "redirect.create" }).first()).toBeVisible();
  await expect(page.getByTestId("audit-row").filter({ hasText: "seo.update" }).first()).toBeVisible();
  await page.getByTestId("audit-row").filter({ hasText: "seo.update" }).first().getByText(/fields?$/).click();
  await check(page);
  await shot(page, "admin-audit-log");
  const csv = await page.request.get("/admin/audit-logs/export/?action=seo.update");
  expect(csv.status()).toBe(200);
  expect((await csv.text()).replace(/^\uFEFF/, "").split("\r\n")[0]).toBe("created_at,actor_id,action,entity,entity_id,before,after");
});

/* ------------------------------------------------------------------ */
/* Phase 9 (D-082): vote moderation and reports                        */
/* ------------------------------------------------------------------ */

const SHOTS9 = "docs/screenshots/phase9";
async function shot9(page: Page, name: string) {
  for (const [label, width] of [["mobile", 390], ["desktop", 1440]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SHOTS9}/${name}-${label}.png`, fullPage: true, caret: "initial", animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

test("a shopper's vote is listed as feedback, set aside with a reason and restored; the coupon's status never changes", async () => {
  const page = superPage;
  // The coupon approved earlier in this file is live and has never been checked.
  await page.goto("/admin/verifications/");
  await page.getByRole("link", { name: COUPON_FIXED }).click();
  await expect(page).toHaveURL(/\/admin\/verifications\/[0-9A-Za-z]{12}\/$/);
  const offerId = /\/admin\/verifications\/([0-9A-Za-z]{12})\//.exec(page.url())![1]!;

  // A real vote from this browser's session. Votes are keyed to the anonymous browser session (D-017),
  // also when signed in, so it is listed as "Guest" and the session key is never shown.
  const status = await page.evaluate(async (id) => (await fetch(`/api/offers/${id}/vote/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vote: "failed" }) })).status, offerId);
  expect(status).toBe(200);
  // And a real outbound click (Show code), so the reports have a record to count.
  // Headless browsers are not counted as clicks (bot rule), so this request says it is a desktop browser.
  const out = await page.request.get(`/out/c/${offerId}/`, { maxRedirects: 0, headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0" } });
  expect([302, 303, 307]).toContain(out.status());

  await page.reload();
  await waitForHydration(page, "[data-testid=vote-flag-form] button[type=submit]");
  const section = page.getByTestId("vote-moderation");
  await expect(section.getByTestId("vote-counts")).toHaveText("Counting: 0 worked, 1 did not work. Set aside: 0.");
  await expect(section.getByRole("listitem").filter({ hasText: "Guest" })).toContainText("Did not work");
  await expect(section).not.toContainText("a:");
  await expect(page.getByTestId("verification-summary")).toContainText("Successful checks0");
  await check(page);
  await shot9(page, "admin-vote-moderation");

  // A reason is required.
  await section.getByRole("button", { name: /^Set aside/ }).click();
  await expect(section.getByText("Choose why this vote should not count.")).toBeVisible();
  await section.getByLabel(/^Reason/).selectOption("conflict_of_interest");
  await section.getByRole("button", { name: /^Set aside/ }).click();
  await expect(page).toHaveURL(/\?saved=vote_flagged#v-votes$/);
  await expect(page.getByText("Vote set aside. It no longer counts in the public tallies or the recheck queue.")).toBeVisible();
  await expect(page.getByTestId("vote-counts")).toHaveText("Counting: 0 worked, 0 did not work. Set aside: 1.");
  await check(page);
  await shot9(page, "admin-vote-set-aside");
  await waitForHydration(page, "[data-testid=vote-flag-form] button[type=submit]");
  await page.getByTestId("vote-moderation").getByRole("button", { name: /^Restore/ }).click();
  await expect(page).toHaveURL(/\?saved=vote_restored#v-votes$/);
  await expect(page.getByTestId("vote-counts")).toHaveText("Counting: 0 worked, 1 did not work. Set aside: 0.");
  // Feedback never changed the coupon's verification.
  await expect(page.getByTestId("verification-summary")).toContainText("Successful checks0");
  await expect(page.getByTestId("verification-summary")).toContainText("Failed checks0");

  await page.goto("/admin/audit-logs/?action=vote.");
  await expect(page.getByTestId("audit-row").filter({ hasText: "vote.flag" }).first()).toBeVisible();
  await expect(page.getByTestId("audit-row").filter({ hasText: "vote.restore" }).first()).toBeVisible();
});

test("reports count the real records, switch periods, and an administrator updates the daily statistics", async () => {
  const page = superPage;
  await page.goto("/admin/reports/");
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expect(adminNav(page).getByRole("link", { name: "Reports" })).toBeVisible();
  // The click recorded in the previous test is counted; nothing is estimated.
  expect(Number((await page.getByTestId("clicks-coupon").innerText()).replace(/,/g, ""))).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId("top-coupons")).toContainText(COUPON_FIXED);
  expect(Number(await page.getByTestId("feedback-failed").innerText())).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId("report-clicks")).toContainText("It is not a purchase");
  await expect(page.getByText(/revenue|conversion rate|commission earned/i)).toHaveCount(0);
  await check(page);
  await shot9(page, "admin-reports");

  await page.getByLabel("Period", { exact: true }).selectOption("7");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/\/admin\/reports\/\?period=7$/);
  await expect(page.getByText("Daily numbers (7 days)")).toBeVisible();

  await waitForHydration(page, "[data-testid=rollup-form] button[type=submit]");
  await page.getByRole("button", { name: "Update daily statistics now" }).click();
  await expect(page).toHaveURL(/\/admin\/reports\/\?saved=stats_updated$/);
  await expect(page.getByText("Daily statistics updated.")).toBeVisible();
  await expect(page.getByTestId("history-months")).toBeVisible();
  await check(page);
  await shot9(page, "admin-reports-history");
});

