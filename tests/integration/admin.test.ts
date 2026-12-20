/**
 * Phase 8A (D-074): staff roles, two-factor authentication, the dashboard
 * figures and the role CLI, against the isolated *_test database. Better Auth
 * runs for real; emails go to the in-memory outbox. Every account, store and
 * offer here is a clearly fake TEST FIXTURE (*.example).
 */
import { ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { col } from "@/lib/db/collections";
import { indexDefinitions } from "@/lib/db/indexes";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { resetReadinessForTests, twoFactorSchemaReady } from "@/lib/auth/readiness";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { authErrorCode } from "@/features/accounts/errors";
import { deleteCommunityDataForUser } from "@/features/accounts/cleanup";
import { loadDashboard } from "@/features/admin/dashboard";
import { setupKeyFromUri } from "@/features/security/totp";
import { changeRoleFromCli } from "@/features/users/role-change";
import { resetTwoFactorFromCli } from "@/features/users/two-factor-reset";
import { createStore } from "@/features/stores/repository";
import { createCoupon, type NewCoupon } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { createOfferSubmission } from "@/features/submissions/repository";
import { couponSubmissionSchema, offerDedupeKey } from "@/features/submissions/schemas";
import { totp } from "../support/totp";
import { claimOnce } from "@/lib/security/rate-limit";
import { CODE_ALREADY_USED, TOTP_CLAIM_SECONDS } from "@/lib/auth/totp-replay";
import { freshTestDb, isValidationError, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";
const DAY = 86_400_000;

function baseHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({ origin: "http://127.0.0.1:3999", "user-agent": UA, ...extra });
}

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !/=$/.test(c)) // expired (deleted) cookies
    .join("; ");
}

async function member(email: string, name = "Test Staff") {
  const auth = await getAuth();
  await auth.api.signUpEmail({ body: { name, email, password: PASSWORD }, headers: baseHeaders() });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")?.actionUrl;
  const token = new URLSearchParams(new URL(link!).hash.slice(1)).get("token")!;
  await auth.api.verifyEmail({ query: { token }, headers: baseHeaders() });
  const user = await col(db, "users").findOne({ email });
  return user!._id;
}

async function signIn(email: string) {
  const auth = await getAuth();
  const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: baseHeaders(), returnHeaders: true });
  return { body: res.response as Record<string, unknown>, headers: baseHeaders({ cookie: cookiesFrom(res) }) };
}

/**
 * A code that has not been used yet. The TOTP replay guard (D-077) refuses a
 * code that was already accepted, so each successful verification needs the
 * code of a new 30-second step. Only Date is faked (vi.useFakeTimers with
 * toFake: ["Date"]); database timers stay real.
 */
function freshCode(key: string): string {
  vi.setSystemTime(Date.now() + 30_000);
  return totp(key);
}
let lastCode = "";

/** Turns on 2FA for a signed-in account and returns its setup key and recovery codes. */
async function enable2fa(headers: Headers): Promise<{ key: string; codes: string[]; headers: Headers }> {
  const auth = await getAuth();
  const started = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
  const key = setupKeyFromUri("totpURI" in started ? started.totpURI : "")!;
  const res = await auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers, returnHeaders: true });
  return { key, codes: "backupCodes" in started ? started.backupCodes : [], headers: baseHeaders({ cookie: cookiesFrom(res) }) };
}

async function expectAuthError(p: Promise<unknown>, code: string) {
  let caught: unknown;
  try {
    await p;
  } catch (err) {
    caught = err;
  }
  expect(authErrorCode(caught)).toBe(code);
}

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
});

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => clearOutbox());

describe("schema", () => {
  it("creates two_factors with its validator and a unique index per account", async () => {
    expect(await twoFactorSchemaReady(db)).toBe(true);
    const [info] = await db.listCollections({ name: "two_factors" }).toArray();
    expect((info as { options?: { validator?: unknown } }).options?.validator).toBeTruthy();
    const indexes = await col(db, "two_factors").indexes();
    expect(indexes.find((i) => i.name === "user_unique")).toMatchObject({ key: { userId: 1 }, unique: true });
    expect((await col(db, "audit_logs").indexes()).map((i) => i.name)).toContain("recent_activity");
  });

  it("the users validator accepts the five roles and refuses anything else", async () => {
    const base = { name: "TEST FIXTURE", emailVerified: true, createdAt: new Date(), updatedAt: new Date() };
    for (const role of ["user", "moderator", "editor", "admin", "super_admin"]) {
      await col(db, "users").insertOne({ ...base, _id: new ObjectId(), email: `role-${role}@test.example`, role: role as never });
    }
    await expect(col(db, "users").insertOne({ ...base, _id: new ObjectId(), email: "role-owner@test.example", role: "owner" as never })).rejects.toSatisfy(isValidationError);
    await expect(
      col(db, "users").insertOne({ ...base, _id: new ObjectId(), email: "tfa-str@test.example", twoFactorEnabled: "yes" as never }),
    ).rejects.toSatisfy(isValidationError);
    await col(db, "users").deleteMany({ email: /^role-/ });
  });

  it("refuses a two-factor record without an encrypted secret, and a second record for the same account", async () => {
    const userId = new ObjectId();
    await expect(col(db, "two_factors").insertOne({ _id: new ObjectId(), userId, secret: "", backupCodes: "x" })).rejects.toSatisfy(isValidationError);
    await col(db, "two_factors").insertOne({ _id: new ObjectId(), userId, secret: "s", backupCodes: "x" });
    await expect(col(db, "two_factors").insertOne({ _id: new ObjectId(), userId, secret: "s", backupCodes: "x" })).rejects.toMatchObject({ code: 11000 });
    await col(db, "two_factors").deleteMany({ userId });
  });
});

describe("two-factor authentication", () => {
  const email = "admin-2fa@test.example";
  let userId: ObjectId;
  let key: string;
  let codes: string[];

  afterAll(() => {
    vi.useRealTimers();
  });

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date() });
    userId = await member(email, "TFA Admin");
    await col(db, "users").updateOne({ _id: userId }, { $set: { role: "admin" } });
  });

  it("setup stores the secret and recovery codes encrypted, and only a correct code turns it on", async () => {
    const { headers } = await signIn(email);
    const auth = await getAuth();
    await expectAuthError(auth.api.enableTwoFactor({ body: { password: "wrong password here" }, headers }), "INVALID_PASSWORD");
    const started = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    key = setupKeyFromUri("totpURI" in started ? started.totpURI : "")!;
    codes = "backupCodes" in started ? started.backupCodes : [];
    expect(key).toMatch(/^[A-Z2-7]{16,}$/);
    expect(codes).toHaveLength(10);
    for (const c of codes) expect(c).toMatch(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/);

    const record = await col(db, "two_factors").findOne({ userId });
    expect(record).toMatchObject({ verified: false });
    // Neither the base32 key, the raw secret nor any recovery code is stored readable.
    const stored = JSON.stringify(record);
    expect(stored).not.toContain(key);
    for (const c of codes) expect(stored).not.toContain(c);
    expect((await col(db, "users").findOne({ _id: userId }))?.twoFactorEnabled).not.toBe(true);

    await expectAuthError(auth.api.verifyTOTP({ body: { code: "000000" === totp(key) ? "111111" : "000000" }, headers }), "INVALID_CODE");
    expect((await col(db, "users").findOne({ _id: userId }))?.twoFactorEnabled).not.toBe(true);

    await auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers });
    expect((await col(db, "users").findOne({ _id: userId }))?.twoFactorEnabled).toBe(true);
    expect(await col(db, "two_factors").findOne({ userId })).toMatchObject({ verified: true });
  });

  it("sign-in with the right password creates NO session until a code is entered", async () => {
    const before = await col(db, "sessions").countDocuments({ userId });
    const { body, headers } = await signIn(email);
    expect(body).toMatchObject({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect(await col(db, "sessions").countDocuments({ userId })).toBe(before);
    expect(headers.get("cookie")).toMatch(/wac\.two_factor=/);
    expect(headers.get("cookie")).not.toMatch(/wac\.session_token=/);

    const auth = await getAuth();
    const res = await auth.api.verifyTOTP({ body: { code: (lastCode = freshCode(key)) }, headers, returnHeaders: true });
    expect(cookiesFrom(res)).toMatch(/wac\.session_token=/);
    const sessions = await col(db, "sessions").find({ userId }).sort({ createdAt: -1 }).toArray();
    expect(sessions).toHaveLength(before + 1);
    expect(sessions[0].ipAddress).toBe("");
    // The challenge is single-use.
    await expectAuthError(auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers }), "INVALID_TWO_FACTOR_COOKIE");
  });

  it("a TOTP code is accepted only once: a replay at the next sign-in is refused and creates no session", async () => {
    const auth = await getAuth();
    const before = await col(db, "sessions").countDocuments({ userId });
    const { headers } = await signIn(email);
    // lastCode signed in during the previous test and is still inside the 90-second validity window.
    vi.setSystemTime(Date.now() + 5_000);
    await expectAuthError(auth.api.verifyTOTP({ body: { code: lastCode }, headers }), CODE_ALREADY_USED);
    expect(await col(db, "sessions").countDocuments({ userId })).toBe(before);
    // The same challenge still accepts a new code.
    await auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers });
    expect(await col(db, "sessions").countDocuments({ userId })).toBe(before + 1);
  });

  it("two concurrent sign-ins with the same code: exactly one succeeds", async () => {
    const auth = await getAuth();
    const [a, b] = [await signIn(email), await signIn(email)];
    const code = freshCode(key);
    const results = await Promise.allSettled([
      auth.api.verifyTOTP({ body: { code }, headers: a.headers }),
      auth.api.verifyTOTP({ body: { code }, headers: b.headers }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(authErrorCode(rejected.reason)).toBe(CODE_ALREADY_USED);
  });

  it("stores replay claims as HMAC keys only, never the code or the account id", async () => {
    const claims = await col(db, "rate_limits").find({ _id: /^totp-used:/ }).toArray();
    expect(claims.length).toBeGreaterThan(0);
    for (const c of claims) {
      expect(c._id).toMatch(/^totp-used:[A-Za-z0-9_-]{43}:once$/);
      expect(c._id).not.toContain(userId.toHexString());
      expect(c.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + TOTP_CLAIM_SECONDS * 1000);
    }
  });

  it("a sign-in challenge allows 5 wrong codes, then must be restarted", async () => {
    const { headers } = await signIn(email);
    const auth = await getAuth();
    const wrong = totp(key) === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i++) await expectAuthError(auth.api.verifyTOTP({ body: { code: wrong }, headers }), "INVALID_CODE");
    await expectAuthError(auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers }), "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE");
  });

  it("a recovery code signs in once and cannot be reused", async () => {
    // The previous test left 5 consecutive failures; a success resets the counter.
    const auth = await getAuth();
    const first = await signIn(email);
    await auth.api.verifyBackupCode({ body: { code: codes[0] }, headers: first.headers });
    const second = await signIn(email);
    await expectAuthError(auth.api.verifyBackupCode({ body: { code: codes[0] }, headers: second.headers }), "INVALID_BACKUP_CODE");
    await auth.api.verifyBackupCode({ body: { code: codes[1] }, headers: second.headers });
  });

  it("the same recovery code used concurrently signs in exactly once", async () => {
    const auth = await getAuth();
    const [a, b] = [await signIn(email), await signIn(email)];
    const results = await Promise.allSettled([
      auth.api.verifyBackupCode({ body: { code: codes[3] }, headers: a.headers }),
      auth.api.verifyBackupCode({ body: { code: codes[3] }, headers: b.headers }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const third = await signIn(email);
    await expectAuthError(auth.api.verifyBackupCode({ body: { code: codes[3] }, headers: third.headers }), "INVALID_BACKUP_CODE");
    await auth.api.verifyBackupCode({ body: { code: codes[4] }, headers: third.headers });
  });

  it("10 consecutive wrong codes lock two-factor sign-in for the account", async () => {
    const auth = await getAuth();
    const wrong = totp(key) === "123456" ? "654321" : "123456";
    for (let round = 0; round < 2; round++) {
      const { headers } = await signIn(email);
      for (let i = 0; i < 5; i++) await expectAuthError(auth.api.verifyTOTP({ body: { code: wrong }, headers }), "INVALID_CODE");
    }
    const { headers } = await signIn(email);
    await expectAuthError(auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers }), "ACCOUNT_TEMPORARILY_LOCKED");
    const record = await col(db, "two_factors").findOne({ userId });
    expect(record?.lockedUntil?.getTime()).toBeGreaterThan(Date.now() + 10 * 60_000);
    // Test cleanup only: lift the lock so later tests can sign in.
    await col(db, "two_factors").updateOne({ userId }, { $set: { lockedUntil: null, failedVerificationCount: 0 } });
  });

  it("new recovery codes replace the old ones; disabling removes the record", async () => {
    const auth = await getAuth();
    const { headers: challenge } = await signIn(email);
    const res = await auth.api.verifyTOTP({ body: { code: freshCode(key) }, headers: challenge, returnHeaders: true });
    const headers = baseHeaders({ cookie: cookiesFrom(res) });
    const regenerated = await auth.api.generateBackupCodes({ body: { password: PASSWORD }, headers });
    expect(regenerated.backupCodes).toHaveLength(10);
    const next = await signIn(email);
    await expectAuthError(auth.api.verifyBackupCode({ body: { code: codes[2] }, headers: next.headers }), "INVALID_BACKUP_CODE");

    await auth.api.disableTwoFactor({ body: { password: PASSWORD }, headers });
    expect(await col(db, "two_factors").countDocuments({ userId })).toBe(0);
    expect((await col(db, "users").findOne({ _id: userId }))?.twoFactorEnabled).toBe(false);
    expect((await signIn(email)).body).not.toHaveProperty("twoFactorRedirect");
  });

  it("the CLI reset (lost device) removes 2FA, signs out everywhere, is audited, and allows a fresh enrolment", async () => {
    const resetEmail = "tfa-reset@test.example";
    const id = await member(resetEmail, "TFA Reset");
    await col(db, "users").updateOne({ _id: id }, { $set: { role: "admin" } });
    const { headers } = await signIn(resetEmail);
    const enrolled = await enable2fa(headers);
    expect(await col(db, "sessions").countDocuments({ userId: id })).toBeGreaterThan(0);

    expect(await resetTwoFactorFromCli(db, "nobody@test.example", true)).toEqual({ status: "refused", reason: "not_found" });
    expect(await resetTwoFactorFromCli(db, resetEmail, false)).toMatchObject({ status: "dry_run", hadRecord: true });
    expect(await col(db, "two_factors").countDocuments({ userId: id })).toBe(1);

    expect(await resetTwoFactorFromCli(db, resetEmail, true)).toMatchObject({ status: "applied", hadRecord: true });
    expect(await col(db, "two_factors").countDocuments({ userId: id })).toBe(0);
    expect((await col(db, "users").findOne({ _id: id }))?.twoFactorEnabled).toBe(false);
    expect(await col(db, "sessions").countDocuments({ userId: id })).toBe(0);
    expect(await col(db, "audit_logs").findOne({ action: "twofactor.reset", entityId: id.toHexString() })).toMatchObject({ actorId: "system:cli", after: { twoFactorEnabled: false } });
    expect(await resetTwoFactorFromCli(db, resetEmail, true)).toMatchObject({ status: "no_change" });

    // Old recovery codes are gone with the record; the next sign-in has no 2FA step and can enrol again.
    const after = await signIn(resetEmail);
    expect(after.body).not.toHaveProperty("twoFactorRedirect");
    expect(enrolled.codes).toHaveLength(10);
    await enable2fa(after.headers);
    expect((await col(db, "users").findOne({ _id: id }))?.twoFactorEnabled).toBe(true);
  });

  it("account deletion cleanup removes two-factor settings", async () => {
    const otherId = await member("tfa-leaver@test.example", "TFA Leaver");
    const { headers } = await signIn("tfa-leaver@test.example");
    await enable2fa(headers);
    expect(await col(db, "two_factors").countDocuments({ userId: otherId })).toBe(1);
    await deleteCommunityDataForUser(db, otherId.toHexString());
    expect(await col(db, "two_factors").countDocuments({ userId: otherId })).toBe(0);
  });
});

describe("role CLI", () => {
  it("creates the first super administrator, then protects the last one and the last administrator", async () => {
    const a = "cli-a@test.example";
    const b = "cli-b@test.example";
    await member(a, "CLI A");
    await member(b, "CLI B");
    await col(db, "users").updateMany({ role: { $in: ["admin", "super_admin"] } }, { $set: { role: "user" } });

    expect(await changeRoleFromCli(db, "nobody@test.example", "admin", true)).toEqual({ status: "refused", reason: "not_found" });
    const dry = await changeRoleFromCli(db, a, "super_admin", false);
    expect(dry).toMatchObject({ status: "dry_run", from: "user", to: "super_admin", needsTwoFactor: true });
    expect((await col(db, "users").findOne({ email: a }))?.role).toBe("user");

    const applied = await changeRoleFromCli(db, a, "super_admin", true);
    expect(applied).toMatchObject({ status: "applied", to: "super_admin" });
    const aUser = await col(db, "users").findOne({ email: a });
    expect(aUser?.role).toBe("super_admin");
    expect(await col(db, "sessions").countDocuments({ userId: aUser!._id })).toBe(0);
    expect(await col(db, "audit_logs").findOne({ action: "user.role_change", entityId: aUser!._id.toHexString() })).toMatchObject({
      actorId: "system:cli",
      before: { role: "user" },
      after: { role: "super_admin" },
    });

    expect(await changeRoleFromCli(db, a, "admin", true)).toEqual({ status: "refused", reason: "last_super_admin" });
    await changeRoleFromCli(db, b, "admin", true);
    // a is still the only super administrator, so it cannot step down yet.
    expect(await changeRoleFromCli(db, a, "editor", true)).toEqual({ status: "refused", reason: "last_super_admin" });
    await changeRoleFromCli(db, b, "super_admin", true);
    expect(await changeRoleFromCli(db, a, "editor", true)).toMatchObject({ status: "applied" });
    expect(await changeRoleFromCli(db, b, "user", true)).toEqual({ status: "refused", reason: "last_super_admin" });
    expect(await changeRoleFromCli(db, b, "super_admin", true)).toMatchObject({ status: "no_change" });
  });

  it("refuses removing the last administrator-tier account even when it is an administrator", async () => {
    await col(db, "users").updateMany({ role: { $in: ["admin", "super_admin"] } }, { $set: { role: "user" } });
    await col(db, "users").updateOne({ email: "cli-a@test.example" }, { $set: { role: "admin" } });
    expect(await changeRoleFromCli(db, "cli-a@test.example", "moderator", true)).toEqual({ status: "refused", reason: "last_administrator" });
  });
});

describe("dashboard figures", () => {
  it("counts only real records, with the public verification rule, and hides content figures from moderators", async () => {
    // Clean slate for the counted collections (test database only).
    for (const name of ["stores", "coupons", "deals", "submissions", "reviews", "click_events"] as const) await col(db, name).deleteMany({});
    const now = new Date();
    const store = await createStore(db, { name: "TEST FIXTURE Dash Store", slug: "test-fixture-dash", websiteUrl: "https://www.dash-store.example/", status: "published", categoryIds: [] });
    await createStore(db, { name: "TEST FIXTURE Draft Store", slug: "test-fixture-dash-draft", websiteUrl: "https://www.dash-draft.example/", status: "draft", categoryIds: [] });
    const coupon = (title: string, extra: Partial<NewCoupon> = {}) =>
      createCoupon(db, {
        storeId: store._id,
        offerType: "percent",
        title,
        discount: { unit: "percent", value: 10 },
        appliesTo: "storewide",
        stacking: "unknown",
        status: "published",
        source: "admin",
        ...extra,
      });
    const fresh = await coupon("TEST FIXTURE fresh");
    const stale = await coupon("TEST FIXTURE stale");
    await coupon("TEST FIXTURE never verified", { expiresAt: new Date(now.getTime() + 3 * DAY) });
    await coupon("TEST FIXTURE expired", { expiresAt: new Date(now.getTime() - DAY) });
    await coupon("TEST FIXTURE draft", { status: "draft" });
    // Verification summaries set directly in the TEST database (the record-writing path is tested elsewhere).
    await col(db, "coupons").updateOne({ _id: fresh._id }, { $set: { "verification.status": "verified", "verification.lastSuccessAt": new Date(now.getTime() - 2 * DAY) } });
    await col(db, "coupons").updateOne({ _id: stale._id }, { $set: { "verification.status": "verified", "verification.lastSuccessAt": new Date(now.getTime() - 45 * DAY) } });
    await createDeal(db, {
      storeId: store._id,
      categoryIds: [],
      slug: "test-fixture-dash-deal",
      title: "TEST FIXTURE dash deal",
      productName: "Fixture product",
      destinationUrl: "https://www.dash-store.example/deal",
      images: [],
      labels: [],
      status: "published",
      expiresAt: new Date(now.getTime() + 2 * DAY),
    });
    const submitter = await col(db, "users").findOne({ email: "cli-b@test.example" });
    const data = couponSubmissionSchema().parse({ store: "test-fixture-dash", offerUrl: "https://www.dash-store.example/x", code: "DASHTEST", discountType: "percent", title: "TEST FIXTURE pending", expiresAt: "", description: "", minSpend: "", restrictions: "", products: "", evidence: "" });
    await createOfferSubmission(db, { type: "coupon", submitterId: submitter!._id, storeId: store._id, dedupeKey: offerDedupeKey("coupon", store._id.toHexString(), { code: data.code, url: data.offerUrl }), data });
    await col(db, "click_events").insertMany([
      { _id: new ObjectId(), type: "store_visit", storeId: store._id, destinationKind: "store_url", createdAt: new Date(now.getTime() - DAY) },
      { _id: new ObjectId(), type: "coupon_reveal", storeId: store._id, couponId: fresh._id, destinationKind: "offer_url", createdAt: new Date(now.getTime() - 10 * DAY) },
    ]);

    const admin = await loadDashboard(db, "admin", now);
    expect(admin.moderation).toMatchObject({ pendingSubmissions: 1, pendingReviews: 0 });
    expect(admin.moderation.oldest).toEqual([expect.objectContaining({ kind: "coupon", title: "TEST FIXTURE pending", storeName: "TEST FIXTURE Dash Store" })]);
    expect(admin.content).toMatchObject({
      publishedStores: 1,
      activeCoupons: 3,
      verifiedCoupons: 1,
      staleVerifications: 1,
      expiredCoupons: 1,
      activeDeals: 1,
      approvedReviews: 0,
      outboundClicks: 2,
      staleAfterDays: 30,
    });
    expect(admin.content!.registeredMembers).toBe(await col(db, "users").countDocuments({ emailVerified: true }));
    expect(admin.content!.expiring.map((e) => [e.kind, e.title])).toEqual([
      ["deal", "TEST FIXTURE dash deal"],
      ["coupon", "TEST FIXTURE never verified"],
    ]);
    expect(admin.activity?.length).toBeGreaterThan(0);
    expect(admin.activity!.find((a) => a.action === "user.role_change")?.actor).toBe("Command line");

    const moderator = await loadDashboard(db, "moderator", now);
    expect(moderator.moderation.pendingSubmissions).toBe(1);
    expect(moderator.content).toBeNull();
    expect(moderator.activity).toBeNull();
    const editor = await loadDashboard(db, "editor", now);
    expect(editor.content).not.toBeNull();
    expect(editor.activity).toBeNull();
  });

  it("shows zeros, not invented figures, for an empty catalog", async () => {
    for (const name of ["stores", "coupons", "deals", "submissions", "reviews", "click_events"] as const) await col(db, name).deleteMany({});
    const d = await loadDashboard(db, "super_admin");
    expect(d.moderation).toEqual({ pendingSubmissions: 0, pendingReviews: 0, oldest: [] });
    expect(d.content).toMatchObject({ publishedStores: 0, activeCoupons: 0, verifiedCoupons: 0, outboundClicks: 0, expiring: [] });
  });
});

describe("one-time claims (TOTP replay guard storage)", () => {
  it("claims a key once, refuses repeats until it expires, and lets exactly one of concurrent claims win", async () => {
    const t0 = new Date("2026-12-18T12:00:00Z");
    const key = "totp-used:test-only-claim-key";
    expect(await claimOnce(db, key, 180, t0)).toBe(true);
    expect(await claimOnce(db, key, 180, new Date(t0.getTime() + 179_000))).toBe(false);
    // Lifetime runs from the claim, not from a fixed window boundary.
    expect(await claimOnce(db, key, 180, new Date(t0.getTime() + 180_001))).toBe(true);
    const race = await Promise.all(Array.from({ length: 8 }, () => claimOnce(db, "totp-used:test-only-race-key", 180, t0)));
    expect(race.filter(Boolean)).toHaveLength(1);
    await expect(claimOnce(db, "raw code 123456", 180)).rejects.toThrow(/key format/);
  });
});

describe("schema ownership", () => {
  it("the two-factor plugin builds no indexes of its own", async () => {
    const specs = indexDefinitions({ clickRetentionDays: 90 });
    const actual = (await col(db, "two_factors").indexes()).map((i) => i.name).filter((n) => n !== "_id_").sort();
    expect(actual).toEqual(specs.two_factors.map((s) => s.name).sort());
  });
});
