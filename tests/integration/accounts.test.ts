/**
 * Phase 7 (D-071): accounts, moderation and community data against the
 * isolated *_test database. Better Auth runs for real; emails go to the
 * in-memory outbox (EMAIL_TRANSPORT=outbox), so nothing is sent.
 * Every account and store here is a clearly fake TEST FIXTURE (*.example).
 */
import { ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { accountSchemaReady, resetReadinessForTests } from "@/lib/auth/readiness";
import { checkLimits } from "@/lib/auth/guards";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { authErrorCode } from "@/features/accounts/errors";
import { createStore } from "@/features/stores/repository";
import { createOfferSubmission, decideSubmission, listOwnSubmissions, loadModerationQueue } from "@/features/submissions/repository";
import { couponSubmissionSchema, dealSubmissionSchema, offerDedupeKey } from "@/features/submissions/schemas";
import { moderateReview, ratingSummary, saveOwnReview } from "@/features/reviews/repository";
import { listSavedItems, savedState, setSaved } from "@/features/saved/repository";
import { listDeviceSessions, revokeAllSessions, revokeDeviceSession } from "@/features/users/sessions";
import { listNotifications } from "@/features/notifications/repository";
import { listActiveOffersForStore } from "@/features/coupons/repository";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";
const ORIGIN = "http://127.0.0.1:3999";

function baseHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({ origin: ORIGIN, "user-agent": UA, "x-forwarded-for": "203.0.113.77", ...extra });
}

function lastMail(to: string, kind: string) {
  return listOutbox().find((m) => m.to === to && m.kind === kind);
}

function tokenOf(url: string | undefined): string {
  const t = new URLSearchParams(new URL(url!).hash.slice(1)).get("token");
  if (!t) throw new Error("no token in link");
  return t;
}

async function register(email: string, name = "Test Member") {
  const auth = await getAuth();
  await auth.api.signUpEmail({ body: { name, email, password: PASSWORD }, headers: baseHeaders() });
}

async function verify(email: string) {
  const auth = await getAuth();
  await auth.api.verifyEmail({ query: { token: tokenOf(lastMail(email, "verify-email")?.actionUrl) }, headers: baseHeaders() });
}

/** Signs in and returns request headers carrying the session cookie. */
async function signIn(email: string, password = PASSWORD): Promise<Headers> {
  const auth = await getAuth();
  const res = await auth.api.signInEmail({ body: { email, password }, headers: baseHeaders(), returnHeaders: true });
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return baseHeaders({ cookie });
}

async function member(email: string, name?: string) {
  await register(email, name);
  await verify(email);
  const headers = await signIn(email);
  const user = await col(db, "users").findOne({ email });
  return { headers, id: user!._id };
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

describe("schema and readiness", () => {
  it("initDatabase creates the account and community collections with validators", async () => {
    expect(await accountSchemaReady(db)).toBe(true);
    const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
    for (const n of ["users", "sessions", "accounts", "verifications", "saved_items", "notifications"]) expect(names).toContain(n);
  });
});

describe("registration, verification and sign-in", () => {
  it("registers a member with the role 'user', a hashed password and a verification email", async () => {
    await register("reg1@test.example", "Reg One");
    const user = await col(db, "users").findOne({ email: "reg1@test.example" });
    expect(user).toMatchObject({ name: "Reg One", emailVerified: false, role: "user" });
    const account = await col(db, "accounts").findOne({ userId: user!._id });
    expect(account?.providerId).toBe("credential");
    expect(account?.password).not.toContain(PASSWORD);
    const mail = lastMail("reg1@test.example", "verify-email");
    expect(mail?.actionUrl).toMatch(/^http:\/\/127\.0\.0\.1:3999\/verify-email\/#token=/);
  });

  it("cannot assign a role through sign-up or a profile update (no privilege escalation)", async () => {
    const auth = await getAuth();
    // The extra field is either refused or ignored; either way the account is a plain member.
    await auth.api.signUpEmail({ body: { name: "Sneaky", email: "sneaky@test.example", password: PASSWORD, role: "admin" } as never, headers: baseHeaders() }).catch(() => undefined);
    const sneaky = await col(db, "users").findOne({ email: "sneaky@test.example" });
    expect(sneaky === null || sneaky.role === "user").toBe(true);

    const m = await member("climber@test.example", "Climber");
    await auth.api.updateUser({ body: { name: "Climber Two", role: "admin" } as never, headers: m.headers }).catch(() => undefined);
    const after = await col(db, "users").findOne({ _id: m.id });
    expect(after?.role).toBe("user");
  });

  it("answers a duplicate registration like a new one, and tells the real owner by email (no enumeration)", async () => {
    await register("dup@test.example", "First");
    clearOutbox();
    const auth = await getAuth();
    await auth.api.signUpEmail({ body: { name: "Second", email: "dup@test.example", password: "another long passphrase" }, headers: baseHeaders() });
    expect(await col(db, "users").countDocuments({ email: "dup@test.example" })).toBe(1);
    expect(lastMail("dup@test.example", "existing-account")).toBeTruthy();
  });

  it("refuses sign-in before verification, then accepts it after", async () => {
    await register("verify@test.example");
    const auth = await getAuth();
    const err = await auth.api.signInEmail({ body: { email: "verify@test.example", password: PASSWORD }, headers: baseHeaders() }).catch((e: unknown) => e);
    expect(authErrorCode(err)).toBe("EMAIL_NOT_VERIFIED");
    await verify("verify@test.example");
    expect((await col(db, "users").findOne({ email: "verify@test.example" }))?.emailVerified).toBe(true);
    const headers = await signIn("verify@test.example");
    expect(headers.get("cookie")).toMatch(/wac\.session_token=/);
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const auth = await getAuth();
    const wrong = await auth.api.signInEmail({ body: { email: "verify@test.example", password: "wrong password here" }, headers: baseHeaders() }).catch((e: unknown) => e);
    const unknown = await auth.api.signInEmail({ body: { email: "nobody@test.example", password: "wrong password here" }, headers: baseHeaders() }).catch((e: unknown) => e);
    expect(authErrorCode(wrong)).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(authErrorCode(unknown)).toBe(authErrorCode(wrong));
  });

  it("rejects tampered and expired verification tokens; a reused token changes nothing", async () => {
    await register("tokens@test.example");
    const token = tokenOf(lastMail("tokens@test.example", "verify-email")?.actionUrl);
    const auth = await getAuth();
    const tampered = await auth.api.verifyEmail({ query: { token: `${token.slice(0, -2)}xx` }, headers: baseHeaders() }).catch((e: unknown) => e);
    expect(authErrorCode(tampered)).toBe("INVALID_TOKEN");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 25 * 3600_000);
      const expired = await auth.api.verifyEmail({ query: { token }, headers: baseHeaders() }).catch((e: unknown) => e);
      expect(authErrorCode(expired)).toBe("TOKEN_EXPIRED");
    } finally {
      vi.useRealTimers();
    }
    await auth.api.verifyEmail({ query: { token }, headers: baseHeaders() });
    const before = await col(db, "users").findOne({ email: "tokens@test.example" });
    await auth.api.verifyEmail({ query: { token }, headers: baseHeaders() }).catch(() => undefined);
    const after = await col(db, "users").findOne({ email: "tokens@test.example" });
    expect(after?.emailVerified).toBe(true);
    expect(after?.updatedAt.getTime()).toBe(before?.updatedAt.getTime());
  });
});

describe("sessions and privacy", () => {
  it("stores no IP address and only a coarse device label", async () => {
    const m = await member("privacy@test.example");
    const sessions = await col(db, "sessions").find({ userId: m.id }).toArray();
    expect(sessions.length).toBeGreaterThan(0);
    for (const s of sessions) {
      expect(s.ipAddress ?? "").toBe("");
      expect(s.userAgent).toBe("Edge on Windows");
      expect(JSON.stringify(s)).not.toContain("203.0.113.77");
    }
  });

  it("the database refuses a session document that carries an IP address", async () => {
    const now = new Date();
    await expect(
      col(db, "sessions").insertOne({ _id: new ObjectId(), userId: new ObjectId(), token: "x".repeat(32), expiresAt: now, ipAddress: "203.0.113.5", createdAt: now, updatedAt: now }),
    ).rejects.toMatchObject({ code: 121 });
  });

  it("lists devices without tokens, revokes only the user's own sessions, and signs out everywhere", async () => {
    const m = await member("devices@test.example");
    const second = await signIn("devices@test.example");
    const other = await member("otheruser@test.example");
    const auth = await getAuth();
    const current = await auth.api.getSession({ headers: m.headers });
    const list = await listDeviceSessions(db, m.id, current!.session.id);
    expect(list).toHaveLength(2);
    expect(JSON.stringify(list)).not.toMatch(/token/i);

    // Another user's session id cannot be revoked by this user.
    const otherSession = await col(db, "sessions").findOne({ userId: other.id });
    expect(await revokeDeviceSession(db, m.id, otherSession!._id.toHexString())).toBe(false);
    expect(await auth.api.getSession({ headers: other.headers })).not.toBeNull();

    const secondSession = await auth.api.getSession({ headers: second });
    expect(await revokeDeviceSession(db, m.id, secondSession!.session.id)).toBe(true);
    expect(await auth.api.getSession({ headers: second })).toBeNull();

    await revokeAllSessions(db, m.id);
    expect(await auth.api.getSession({ headers: m.headers })).toBeNull();
  });

  it("sign-out invalidates the session immediately", async () => {
    const m = await member("signout@test.example");
    const auth = await getAuth();
    await auth.api.signOut({ headers: m.headers });
    expect(await auth.api.getSession({ headers: m.headers })).toBeNull();
  });
});

describe("password recovery", () => {
  it("stores reset tokens hashed, resets once, revokes every session and rejects reuse and expiry", async () => {
    const m = await member("reset@test.example");
    const auth = await getAuth();
    await auth.api.requestPasswordReset({ body: { email: "reset@test.example" }, headers: baseHeaders() });
    const token = tokenOf(lastMail("reset@test.example", "reset-password")?.actionUrl);
    const stored = await col(db, "verifications").find({}).toArray();
    expect(stored.some((v) => v.identifier.includes(token))).toBe(false);

    await auth.api.resetPassword({ body: { token, newPassword: "a brand new passphrase" }, headers: baseHeaders() });
    expect(await auth.api.getSession({ headers: m.headers })).toBeNull();
    expect(lastMail("reset@test.example", "password-changed")).toBeTruthy();

    const reused = await auth.api.resetPassword({ body: { token, newPassword: "yet another passphrase" }, headers: baseHeaders() }).catch((e: unknown) => e);
    expect(authErrorCode(reused)).toBe("INVALID_TOKEN");
    await signIn("reset@test.example", "a brand new passphrase");

    await auth.api.requestPasswordReset({ body: { email: "reset@test.example" }, headers: baseHeaders() });
    const later = tokenOf(lastMail("reset@test.example", "reset-password")?.actionUrl);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 2 * 3600_000);
      const expired = await auth.api.resetPassword({ body: { token: later, newPassword: "expired attempt pass" }, headers: baseHeaders() }).catch((e: unknown) => e);
      expect(authErrorCode(expired)).toBe("INVALID_TOKEN");
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers a reset request for an unknown address without sending anything", async () => {
    const auth = await getAuth();
    await auth.api.requestPasswordReset({ body: { email: "ghost@test.example" }, headers: baseHeaders() });
    expect(listOutbox()).toHaveLength(0);
  });
});

describe("rate limits", () => {
  it("limits sign-in attempts per email address and stores only HMAC keys", async () => {
    const h = new Headers();
    for (let i = 0; i < 10; i++) expect((await checkLimits(db, h, "sign-in", { email: "limit@test.example" })).allowed).toBe(true);
    expect((await checkLimits(db, h, "sign-in", { email: "limit@test.example" })).allowed).toBe(false);
    expect((await checkLimits(db, h, "sign-in", { email: "other-limit@test.example" })).allowed).toBe(true);
    const keys = (await col(db, "rate_limits").find({}).toArray()).map((d) => d._id);
    expect(keys.join(" ")).not.toMatch(/limit@test\.example|203\.0\.113/);
  });
});

describe("community submissions and moderation", () => {
  let storeId: ObjectId;
  let storeSlug: string;
  let submitter: { id: ObjectId };
  let moderator: { id: ObjectId; headers: Headers };

  beforeAll(async () => {
    const store = await createStore(db, { name: "TEST FIXTURE Gear Shop", slug: "test-fixture-gear", websiteUrl: "https://www.gear-shop.example/", status: "published", categoryIds: [] });
    storeId = store._id;
    storeSlug = store.slug;
    submitter = await member("submitter@test.example", "Submitter");
    moderator = await member("mod@test.example", "Mod Person");
    await col(db, "users").updateOne({ _id: moderator.id }, { $set: { role: "moderator" } });
  });

  const couponRaw = { store: "test-fixture-gear", offerUrl: "https://www.gear-shop.example/sale", code: "TESTSAVE15", discountType: "percent", title: "TEST FIXTURE 15% off", expiresAt: "", description: "", minSpend: "", restrictions: "", products: "", evidence: "" };
  const couponInput = () => couponSubmissionSchema().parse(couponRaw);

  it("queues a coupon as pending and blocks a duplicate while it waits", async () => {
    const data = couponInput();
    const key = offerDedupeKey("coupon", storeId.toHexString(), { code: data.code, url: data.offerUrl });
    const first = await createOfferSubmission(db, { type: "coupon", submitterId: submitter.id, storeId, dedupeKey: key, data });
    expect(first.ok).toBe(true);
    const again = await createOfferSubmission(db, { type: "coupon", submitterId: moderator.id, storeId, dedupeKey: key, data });
    expect(again).toEqual({ ok: false, reason: "duplicate_pending" });
    const rows = await listOwnSubmissions(db, submitter.id, "coupon");
    expect(rows[0]).toMatchObject({ status: "pending", title: "TEST FIXTURE 15% off" });
    expect(await listOwnSubmissions(db, moderator.id, "coupon")).toHaveLength(0);
    // Unapproved: no coupon record exists and the store's public offers are unchanged.
    expect(await col(db, "coupons").countDocuments({ storeId, code: data.code })).toBe(0);
    expect(await listActiveOffersForStore(db, storeId)).toHaveLength(0);
  });

  it("a moderator cannot decide their own submission", async () => {
    const data = dealSubmissionSchema().parse({ store: "test-fixture-gear", title: "TEST FIXTURE tent deal", reasons: "Test fixture reasons", link: "https://www.gear-shop.example/tent", productName: "Fixture Tent", introduction: "A test fixture tent.", discountType: "sale", originalPrice: "200", salePrice: "150", promoCode: "", startsAt: "", expiresAt: "", details: "", labels: ["Clearance"], customLabels: "" });
    const own = await createOfferSubmission(db, { type: "deal", submitterId: moderator.id, storeId, dedupeKey: offerDedupeKey("deal", storeId.toHexString(), { url: data.link }), data });
    if (!own.ok) throw new Error("setup");
    expect(await decideSubmission(db, own.id, { userId: moderator.id }, { decision: "approve" })).toEqual({ ok: false, reason: "own_content" });
    const queue = await loadModerationQueue(db, moderator.id);
    expect(queue.items.find((i) => i.id === own.id.toHexString())?.ownContent).toBe(true);
  });

  it("approval publishes an UNVERIFIED community coupon once, with audit log and notification", async () => {
    const sub = await col(db, "submissions").findOne({ submitterId: submitter.id, type: "coupon", status: "pending" });
    const result = await decideSubmission(db, sub!._id, { userId: moderator.id }, { decision: "approve" });
    expect(result).toMatchObject({ ok: true, type: "coupon", storeSlug });
    const decided = await col(db, "submissions").findOne({ _id: sub!._id });
    const coupon = await col(db, "coupons").findOne({ _id: decided!.resultId });
    expect(coupon).toMatchObject({ status: "published", source: "submission", code: "TESTSAVE15", verification: { status: "unverified" }, featured: false, staffPick: false });
    expect(await decideSubmission(db, sub!._id, { userId: moderator.id }, { decision: "approve" })).toEqual({ ok: false, reason: "not_pending" });
    expect(await col(db, "coupons").countDocuments({ submissionId: sub!._id })).toBe(1);
    expect(await col(db, "audit_logs").findOne({ entityId: sub!._id.toHexString(), action: "submission.approve" })).toBeTruthy();
    expect((await listNotifications(db, submitter.id))[0]?.type).toBe("submission_approved");
    // The same code is now live: a new submission is refused as a duplicate.
    const again = await createOfferSubmission(db, { type: "coupon", submitterId: submitter.id, storeId, dedupeKey: "fresh-key", data: couponInput() });
    expect(again).toEqual({ ok: false, reason: "duplicate_live" });
  });

  it("rejection stores the reason and shows it to the submitter only", async () => {
    const data = couponSubmissionSchema().parse({ ...couponRaw, code: "TESTNOPE" });
    const sub = await createOfferSubmission(db, { type: "coupon", submitterId: submitter.id, storeId, dedupeKey: "reject-key", data });
    if (!sub.ok) throw new Error("setup");
    await decideSubmission(db, sub.id, { userId: moderator.id }, { decision: "reject", reason: "The code did not work at checkout." });
    const row = (await listOwnSubmissions(db, submitter.id, "coupon")).find((r) => r.id === sub.id.toHexString());
    expect(row).toMatchObject({ status: "rejected", reason: "The code did not work at checkout." });
    expect(await col(db, "coupons").countDocuments({ code: "TESTNOPE" })).toBe(0);
  });

  it("reviews: one per member per store, hidden until approved, editing returns to moderation, rating from approved only", async () => {
    const first = await saveOwnReview(db, { userId: submitter.id, authorName: "Submitter", storeId, rating: 4, title: "Good fixture store", body: "TEST FIXTURE review body, long enough." });
    expect(first).toMatchObject({ ok: true, created: true });
    expect((await ratingSummary(db, storeId)).count).toBe(0);
    if (!first.ok) throw new Error("setup");
    expect(await moderateReview(db, first.reviewId, { userId: submitter.id }, { decision: "approve" })).toEqual({ ok: false, reason: "own_content" });
    await moderateReview(db, first.reviewId, { userId: moderator.id }, { decision: "approve" });
    expect(await ratingSummary(db, storeId)).toMatchObject({ count: 1, average: 4 });
    expect((await col(db, "stores").findOne({ _id: storeId }))?.stats).toMatchObject({ ratingCount: 1, ratingAvg: 4 });

    const edit = await saveOwnReview(db, { userId: submitter.id, authorName: "Submitter", storeId, rating: 2, title: "Changed my mind", body: "TEST FIXTURE edited review body text." });
    expect(edit).toMatchObject({ ok: true, created: false });
    expect(await col(db, "reviews").countDocuments({ storeId, userId: submitter.id })).toBe(1);
    expect((await col(db, "reviews").findOne({ storeId, userId: submitter.id }))?.status).toBe("pending");
    expect((await ratingSummary(db, storeId)).count).toBe(0);
    expect((await col(db, "stores").findOne({ _id: storeId }))?.stats.ratingAvg).toBeUndefined();

    await expect(
      col(db, "reviews").insertOne({ _id: new ObjectId(), storeId, userId: submitter.id, rating: 5, title: "x", body: "y", status: "pending", reportCount: 0, createdAt: new Date(), updatedAt: new Date() }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("saved items: only live records, per user, idempotent", async () => {
    expect(await setSaved(db, submitter.id, { kind: "store", id: storeSlug }, true)).toEqual({ ok: true, saved: true });
    expect(await setSaved(db, submitter.id, { kind: "store", id: storeSlug }, true)).toEqual({ ok: true, saved: true });
    expect(await setSaved(db, submitter.id, { kind: "store", id: "no-such-store" }, true)).toEqual({ ok: false, reason: "not_found" });
    expect(await savedState(db, submitter.id, [{ kind: "store", id: storeSlug }])).toEqual([`store:${storeSlug}`]);
    expect(await savedState(db, moderator.id, [{ kind: "store", id: storeSlug }])).toEqual([]);
    expect((await listSavedItems(db, submitter.id)).map((i) => i.kind)).toEqual(["store"]);
    await setSaved(db, submitter.id, { kind: "store", id: storeSlug }, false);
    expect(await listSavedItems(db, submitter.id)).toEqual([]);
  });
});

describe("account deletion", () => {
  it("deletes the account and its personal data, keeps published content unlinked, and refuses staff", async () => {
    const m = await member("leaver@test.example", "Leaver");
    const store = await createStore(db, { name: "TEST FIXTURE Leaver Store", slug: "test-fixture-leaver", websiteUrl: "https://www.leaver-store.example/", status: "published", categoryIds: [] });
    await saveOwnReview(db, { userId: m.id, authorName: "Leaver", storeId: store._id, rating: 5, title: "Fixture", body: "TEST FIXTURE review to be deleted." });
    await setSaved(db, m.id, { kind: "store", id: store.slug }, true);
    const auth = await getAuth();

    const wrong = await auth.api.deleteUser({ body: { password: "not my password" }, headers: m.headers }).catch((e: unknown) => e);
    expect(authErrorCode(wrong)).toBe("INVALID_PASSWORD");

    await auth.api.deleteUser({ body: { password: PASSWORD }, headers: m.headers });
    expect(await col(db, "users").findOne({ _id: m.id })).toBeNull();
    expect(await col(db, "sessions").countDocuments({ userId: m.id })).toBe(0);
    expect(await col(db, "accounts").countDocuments({ userId: m.id })).toBe(0);
    expect(await col(db, "reviews").countDocuments({ userId: m.id })).toBe(0);
    expect(await col(db, "saved_items").countDocuments({ userId: m.id })).toBe(0);
    expect(await col(db, "audit_logs").findOne({ action: "account.delete", entityId: m.id.toHexString() })).toBeTruthy();

    const staff = await member("staffer@test.example", "Staffer");
    await col(db, "users").updateOne({ _id: staff.id }, { $set: { role: "moderator" } });
    await expect(auth.api.deleteUser({ body: { password: PASSWORD }, headers: staff.headers })).rejects.toBeTruthy();
    expect(await col(db, "users").findOne({ _id: staff.id })).not.toBeNull();
  });
});

describe("schema ownership", () => {
  it("Better Auth never builds indexes of its own: only the app schema's indexes exist", async () => {
    // Runs after every flow above, so the adapter has done all its writes.
    await new Promise((r) => setTimeout(r, 200));
    const { indexDefinitions } = await import("@/lib/db/indexes");
    const specs = indexDefinitions({ clickRetentionDays: 90 });
    for (const name of ["users", "sessions", "accounts", "verifications"] as const) {
      const actual = (await db.collection(name).indexes()).map((i) => i.name).filter((n) => n !== "_id_").sort();
      const expected = specs[name].map((s) => s.name).sort();
      expect(actual, name).toEqual(expected);
    }
  });
});
