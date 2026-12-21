/**
 * Phase 8C (D-079): moderation, users and staff, affiliate links, and the
 * merge-atomicity checks. The real Server Actions run against the isolated
 * worthacent_test database with real Better Auth sessions (TEST FIXTURE
 * accounts, records and example.* domains only). `next/headers` is a
 * request double, so every call below is a direct request to the action.
 *
 * Administrators sign in first and then get twoFactorEnabled in the test
 * database: the real two-factor flow is covered in admin-guards.test.ts.
 */
import { ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const req = vi.hoisted(() => ({ headers: new Headers(), jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  headers: async () => req.headers,
  cookies: async () => ({
    get: (name: string) => (req.jar.has(name) ? { name, value: req.jar.get(name)! } : undefined),
    getAll: () => [...req.jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => req.jar.has(name),
    set: () => undefined,
    delete: (name: string) => req.jar.delete(name),
    toString: () => [...req.jar].map(([k, v]) => `${k}=${v}`).join("; "),
  }),
}));
const tags = vi.hoisted(() => ({ updated: [] as string[] }));
vi.mock("next/cache", async (orig) => ({ ...(await orig<object>()), updateTag: (t: string) => tags.updated.push(t), revalidateTag: vi.fn() }));

// Fault injection for the merge-atomicity test: recordMove runs inside the
// merge transaction, after every other write.
const fault = vi.hoisted(() => ({ failRecordMove: false }));
vi.mock("@/features/redirects/repository", async (orig) => {
  const real = await orig<typeof import("@/features/redirects/repository")>();
  return {
    ...real,
    recordMove: async (...args: Parameters<typeof real.recordMove>) => {
      if (fault.failRecordMove) throw new Error("TEST FIXTURE injected failure");
      return real.recordMove(...args);
    },
  };
});

import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { resetReadinessForTests, reviewReportsReady, userStatusSchemaReady } from "@/lib/auth/readiness";
import { getViewerFromHeaders } from "@/lib/auth/viewer";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { decideReviewAction, decideSubmissionAction } from "@/features/admin/moderation/actions";
import { loadSubmissionDetail, listReviews, listSubmissions } from "@/features/admin/moderation/repository";
import { changeUserRoleAction, reinstateUserAction, revokeUserSessionsAction, suspendUserAction } from "@/features/admin/users/actions";
import { assignableRoles, listUsers } from "@/features/admin/users/repository";
import { saveAffiliateLinkAction, setAffiliateLinkActiveAction } from "@/features/admin/affiliates/actions";
import { checkAffiliateDestination, listAffiliateLinks } from "@/features/admin/affiliates/repository";
import { mergeStoreAction } from "@/features/admin/catalog/actions";
import { reportReviewAction } from "@/features/community/actions";
import { createCoupon } from "@/features/coupons/repository";
import { createStore } from "@/features/stores/repository";
import { mergeStores } from "@/features/admin/catalog/stores";
import { initDatabase } from "@/lib/db/init";
import { resolveCouponOutbound, resolveStoreOutbound } from "@/features/outbound/service";
import { createOfferSubmission } from "@/features/submissions/repository";
import { couponSubmissionSchema, offerDedupeKey } from "@/features/submissions/schemas";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const ORIGIN = "http://127.0.0.1:3999";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

type Account = { email: string; cookie: string; id: ObjectId; role: Role };
type Label = "member" | "member2" | "moderator" | "moderator2" | "editor" | "adminNo2fa" | "admin" | "admin2" | "super" | "super2";
const acc = {} as Record<Label, Account>;

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c)).join("; ");
}

function as(account: Account | null, origin: string | null = ORIGIN): void {
  req.headers = new Headers({ "user-agent": UA, ...(origin ? { origin } : {}), ...(account ? { cookie: account.cookie } : {}) });
  req.jar = new Map((account?.cookie ?? "").split("; ").filter(Boolean).map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as [string, string]));
}

function form(values: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

type Result = { redirect?: string; state?: { status: string; message?: string; fieldErrors?: Record<string, string> } };
async function run(action: (p: never, f: FormData) => Promise<unknown>, values: Record<string, string | string[]>): Promise<Result> {
  try {
    return { state: (await action({ status: "idle" } as never, form(values))) as never };
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw err;
  }
}

async function signIn(email: string): Promise<string> {
  const res = await (await getAuth()).api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
  return cookiesFrom(res);
}

async function makeAccount(label: Label, role: Role, opts: { twoFactor?: boolean; verified?: boolean } = {}): Promise<Account> {
  const email = `p8c-${label.toLowerCase()}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `P8C ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  if (opts.verified === false) {
    const u = (await col(db, "users").findOne({ email }))!;
    return { email, cookie: "", id: u._id, role };
  }
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const cookie = await signIn(email);
  if (opts.twoFactor) await col(db, "users").updateOne({ email }, { $set: { twoFactorEnabled: true } });
  return { email, cookie, id: user!._id, role };
}

let shop: Awaited<ReturnType<typeof createStore>>;
let other: Awaited<ReturnType<typeof createStore>>;

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.member2 = await makeAccount("member2", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.moderator2 = await makeAccount("moderator2", "moderator");
  acc.editor = await makeAccount("editor", "editor");
  acc.adminNo2fa = await makeAccount("adminNo2fa", "admin");
  acc.admin = await makeAccount("admin", "admin", { twoFactor: true });
  acc.admin2 = await makeAccount("admin2", "admin", { twoFactor: true });
  acc.super = await makeAccount("super", "super_admin", { twoFactor: true });
  acc.super2 = await makeAccount("super2", "super_admin", { twoFactor: true });
  shop = await createStore(db, { name: "TEST FIXTURE Shop", slug: "test-fixture-shop", websiteUrl: "https://www.shop-fixture.example/", status: "published", categoryIds: [] });
  other = await createStore(db, { name: "TEST FIXTURE Other", slug: "test-fixture-other", websiteUrl: "https://www.other-fixture.example/", status: "published", categoryIds: [] });
}, 240_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
  fault.failRecordMove = false;
});

async function couponSubmission(submitter: Account, values: Partial<Record<string, string>> = {}) {
  const data = couponSubmissionSchema().parse({
    store: shop.slug, offerUrl: "https://www.shop-fixture.example/sale", code: "TESTFIX10", discountType: "percent", title: "TEST FIXTURE 10% off", minSpend: "", ...values,
  });
  const r = await createOfferSubmission(db, {
    type: "coupon", submitterId: submitter.id, storeId: shop._id, dedupeKey: offerDedupeKey("coupon", shop._id.toHexString(), { code: data.code, url: data.offerUrl, title: data.title }), data,
  });
  if (!r.ok) throw new Error(r.reason);
  return r.id;
}

const couponForm = (id: ObjectId, extra: Record<string, string> = {}) => ({
  id: id.toHexString(), decision: "approve", title: "TEST FIXTURE 10% off", code: "TESTFIX10", discountType: "percent", offerUrl: "https://www.shop-fixture.example/sale", expiresAt: "", minSpend: "", description: "", restrictions: "", products: "", evidence: "", ...extra,
});

describe("schema readiness (worthacent_test has the Phase 8C validators)", () => {
  it("reports the users status fields and the review_reports collection", async () => {
    expect(await userStatusSchemaReady(db)).toBe(true);
    expect(await reviewReportsReady(db)).toBe(true);
  });
});

describe("permissions through direct requests", () => {
  it("refuses guests, members and forged Origins on every 8C action, with nothing written", async () => {
    const sub = await couponSubmission(acc.member2, { code: "PERMCHECK", title: "TEST FIXTURE permission check" });
    const calls: [(p: never, f: FormData) => Promise<unknown>, Record<string, string>][] = [
      [decideSubmissionAction, couponForm(sub, { code: "PERMCHECK", title: "TEST FIXTURE permission check" })],
      [decideReviewAction, { id: new ObjectId().toHexString(), decision: "approve" }],
      [suspendUserAction, { id: acc.member2.id.toHexString(), reason: "TEST FIXTURE reason text" }],
      [reinstateUserAction, { id: acc.member2.id.toHexString() }],
      [revokeUserSessionsAction, { id: acc.member2.id.toHexString() }],
      [changeUserRoleAction, { id: acc.member2.id.toHexString(), role: "admin", password: PASSWORD }],
      [saveAffiliateLinkAction, { store: shop.publicId, scope: "store", network: "TEST", base_url: "https://www.shop-fixture.example/r", password: PASSWORD, active: "true" }],
    ];
    for (const [who, origin] of [[null, ORIGIN], [acc.member, ORIGIN], [acc.super, "https://attacker.example"], [acc.super, null]] as const) {
      as(who, origin);
      for (const [action, values] of calls) {
        const r = await run(action, values);
        expect(r.redirect).toBeUndefined();
        expect(r.state?.status).toBe("error");
      }
    }
    expect((await col(db, "submissions").findOne({ _id: sub }))!.status).toBe("pending");
    expect((await col(db, "users").findOne({ _id: acc.member2.id }))!.role).toBe("user");
    expect((await col(db, "users").findOne({ _id: acc.member2.id }))!.status).toBeUndefined();
    expect(await col(db, "affiliate_links").countDocuments({})).toBe(0);
  });

  it("follows the §2 matrix for staff roles", async () => {
    // Moderators: moderation yes; user management, roles and affiliate links no.
    as(acc.moderator);
    expect((await run(suspendUserAction, { id: acc.member2.id.toHexString(), reason: "TEST FIXTURE reason text" })).state).toMatchObject(ADMIN_DENIED);
    expect((await run(changeUserRoleAction, { id: acc.member2.id.toHexString(), role: "editor", password: PASSWORD })).state).toMatchObject(ADMIN_DENIED);
    expect((await run(saveAffiliateLinkAction, { store: shop.publicId, scope: "store" })).state).toEqual(ADMIN_DENIED);
    // Editors: no users at all, no affiliate links.
    as(acc.editor);
    expect((await run(revokeUserSessionsAction, { id: acc.member2.id.toHexString() })).state).toEqual(ADMIN_DENIED);
    expect((await run(saveAffiliateLinkAction, { store: shop.publicId, scope: "store" })).state).toEqual(ADMIN_DENIED);
    // An administrator without two-factor authentication: refused everywhere but Security.
    as(acc.adminNo2fa);
    for (const [action, values] of [
      [revokeUserSessionsAction, { id: acc.member2.id.toHexString() }],
      [saveAffiliateLinkAction, { store: shop.publicId, scope: "store" }],
      [decideReviewAction, { id: new ObjectId().toHexString(), decision: "approve" }],
    ] as const) {
      expect((await run(action as never, values)).state?.message).toMatch(/two-factor/);
    }
  });
});

describe("submission moderation", () => {
  it("lists and filters submissions; waiting items come oldest first", async () => {
    const list = await listSubmissions(db, { status: "pending", type: "coupon", store: shop.slug, q: "permission" });
    expect(list.rows.map((r) => r.title)).toEqual(["TEST FIXTURE permission check"]);
    expect(list.rows[0].submittedBy).toBe("P8C member2");
  });

  it("approves a corrected coupon: the corrected values are published and the originals stay in the audit log", async () => {
    const id = await couponSubmission(acc.member, { code: "TYPO10", title: "TEST FIXTURE ten percnt" });
    as(acc.moderator);
    const r = await run(decideSubmissionAction, couponForm(id, { code: "FIXED10", title: "TEST FIXTURE 10% off everything" }));
    expect(r.redirect).toBe(`/admin/submissions/${id.toHexString()}/?saved=approved`);
    const sub = (await col(db, "submissions").findOne({ _id: id }))!;
    expect(sub.status).toBe("approved");
    expect(sub.payload).toMatchObject({ code: "FIXED10", title: "TEST FIXTURE 10% off everything" });
    const coupon = (await col(db, "coupons").findOne({ _id: sub.resultId }))!;
    expect(coupon).toMatchObject({ code: "FIXED10", title: "TEST FIXTURE 10% off everything", source: "submission", status: "published" });
    expect(coupon.verification.status).toBe("unverified");
    const audit = (await col(db, "audit_logs").findOne({ action: "submission.approve", entityId: id.toHexString() }))!;
    expect(audit.before).toMatchObject({ status: "pending", edited: { code: "TYPO10", title: "TEST FIXTURE ten percnt" } });
    expect(audit.after).toMatchObject({ status: "approved", edited: { code: "FIXED10", title: "TEST FIXTURE 10% off everything" } });
    expect(tags.updated).toEqual(expect.arrayContaining([`store:${shop.slug}`, "coupons", "home"]));
    const detail = (await loadSubmissionDetail(db, id.toHexString()))!;
    expect(detail.history[0]).toMatchObject({ action: "submission.approve", actorName: "P8C moderator", edited: ["code", "title"] });
    expect(detail.result?.href).toBe(`/admin/coupons/${coupon.offerId}/`);
  });

  it("checks corrections with the public rules (link on the store's domain, valid code)", async () => {
    const id = await couponSubmission(acc.member, { code: "RULES10", title: "TEST FIXTURE rules check" });
    as(acc.moderator);
    const r = await run(decideSubmissionAction, couponForm(id, { code: "RULES10", title: "TEST FIXTURE rules check", offerUrl: "https://elsewhere.example/sale" }));
    expect(r.state?.fieldErrors?.offerUrl).toMatch(/website/);
    const bad = await run(decideSubmissionAction, couponForm(id, { code: "BAD CODE!", title: "TEST FIXTURE rules check" }));
    expect(bad.state?.fieldErrors?.code).toBeDefined();
    expect((await col(db, "submissions").findOne({ _id: id }))!.status).toBe("pending");
  });

  it("refuses a moderator's own submission and a second decision", async () => {
    const id = await couponSubmission(acc.moderator2, { code: "OWN10", title: "TEST FIXTURE own submission" });
    as(acc.moderator2);
    expect((await run(decideSubmissionAction, couponForm(id, { code: "OWN10", title: "TEST FIXTURE own submission" }))).state?.message).toMatch(/your own/);
    as(acc.moderator);
    expect((await run(decideSubmissionAction, couponForm(id, { code: "OWN10", title: "TEST FIXTURE own submission" }))).redirect).toMatch(/saved=approved/);
    expect((await run(decideSubmissionAction, couponForm(id, { code: "OWN10", title: "TEST FIXTURE own submission" }))).state?.message).toMatch(/already decided/);
  });

  it("rejects with a preset reason plus details, shown to the submitter", async () => {
    const id = await couponSubmission(acc.member, { code: "REJ10", title: "TEST FIXTURE reject me" });
    as(acc.moderator);
    expect((await run(decideSubmissionAction, { id: id.toHexString(), decision: "reject", reason_preset: "", reason: "" })).state?.fieldErrors?.reason_preset).toBeDefined();
    expect((await run(decideSubmissionAction, { id: id.toHexString(), decision: "reject", reason_preset: "other", reason: "short" })).state?.fieldErrors?.reason).toBeDefined();
    const r = await run(decideSubmissionAction, { id: id.toHexString(), decision: "reject", reason_preset: "unconfirmed", reason: "The checkout refused it." });
    expect(r.redirect).toMatch(/saved=rejected/);
    const sub = (await col(db, "submissions").findOne({ _id: id }))!;
    expect(sub.moderationNotes).toBe("We could not confirm this offer on the store's website. The checkout refused it.");
    const note = await col(db, "notifications").findOne({ userId: acc.member.id, type: "submission_rejected" });
    expect(note?.body).toBe(sub.moderationNotes);
  });

  it("shows duplicate warnings and spam signals from real records", async () => {
    // The code approved above (FIXED10) is live: a new submission of it is a duplicate.
    await col(db, "submissions").insertOne({
      _id: new ObjectId(), type: "coupon", submitterId: acc.member2.id, storeId: shop._id, dedupeKey: "c:test:dupe", status: "pending", createdAt: new Date(), updatedAt: new Date(),
      payload: { title: "TEST FIXTURE dupe", code: "FIXED10", discountType: "percent", offerUrl: "https://unrelated.example/x" },
    });
    const sub = (await col(db, "submissions").findOne({ dedupeKey: "c:test:dupe" }))!;
    const detail = (await loadSubmissionDetail(db, sub._id.toHexString()))!;
    expect(detail.duplicates.join(" ")).toMatch(/already live/);
    expect(detail.signals).toEqual(expect.arrayContaining(["Submitted less than a day after the account was created.", "The link is not on the store's own website."]));
  });
});

describe("review moderation and reports", () => {
  let reviewId: ObjectId;
  beforeAll(async () => {
    const now = new Date();
    reviewId = new ObjectId();
    await col(db, "reviews").insertOne({ _id: reviewId, storeId: shop._id, userId: acc.member.id, rating: 2, title: "TEST FIXTURE review", body: "TEST FIXTURE review body text", status: "pending", reportCount: 0, authorName: "P8C member", createdAt: now, updatedAt: now });
  });

  it("approves a pending review, then members report it once each (not their own)", async () => {
    as(acc.moderator);
    expect((await run(decideReviewAction, { id: reviewId.toHexString(), decision: "approve" })).redirect).toMatch(/saved=approved/);
    as(acc.member2);
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "spam", note: "" })).state?.status).toBe("success");
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "fake", note: "" })).state?.message).toMatch(/already reported/);
    as(acc.member);
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "spam", note: "" })).state?.message).toMatch(/your own/);
    as(null);
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "spam", note: "" })).state?.message).toMatch(/sign in/i);
    as(acc.moderator2);
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "other", note: "" })).state?.fieldErrors?.note).toBeDefined();
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "offensive", note: "TEST FIXTURE note" })).state?.status).toBe("success");
    expect((await col(db, "reviews").findOne({ _id: reviewId }))!.reportCount).toBe(2);
    const reported = await listReviews(db, { status: "approved", reported: true });
    expect(reported.rows.map((r) => r.id)).toContain(reviewId.toHexString());
    expect(JSON.stringify(await col(db, "review_reports").find({}).toArray())).not.toMatch(/ipAddress|"ip"/);
  });

  it("dismissing reports keeps the review; removing needs a reason, notifies and recomputes the rating", async () => {
    as(acc.moderator);
    expect((await run(decideReviewAction, { id: reviewId.toHexString(), decision: "dismiss_reports" })).redirect).toMatch(/saved=dismissed/);
    expect((await col(db, "reviews").findOne({ _id: reviewId }))!).toMatchObject({ status: "approved", reportCount: 0 });
    as(acc.member2);
    // A dismissed report counts as this member's one report.
    expect((await run(reportReviewAction, { reviewId: reviewId.toHexString(), reason: "spam", note: "" })).state?.message).toMatch(/already reported/);
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.stats.ratingCount).toBe(1);
    as(acc.moderator);
    expect((await run(decideReviewAction, { id: reviewId.toHexString(), decision: "remove", reason_preset: "" })).state?.fieldErrors?.reason_preset).toBeDefined();
    expect((await run(decideReviewAction, { id: reviewId.toHexString(), decision: "remove", reason_preset: "language" })).redirect).toMatch(/saved=removed/);
    const review = (await col(db, "reviews").findOne({ _id: reviewId }))!;
    expect(review).toMatchObject({ status: "removed", moderationNotes: "The review contains offensive or abusive language." });
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.stats.ratingCount).toBe(0);
    expect(await col(db, "notifications").findOne({ userId: acc.member.id, title: /was removed/ })).not.toBeNull();
    expect(await col(db, "audit_logs").countDocuments({ action: "review.remove", entityId: reviewId.toHexString() })).toBe(1);
    expect((await run(decideReviewAction, { id: reviewId.toHexString(), decision: "remove", reason_preset: "spam" })).state?.message).toMatch(/Only published/);
  });
});

describe("users and staff", () => {
  it("searches and filters the directory", async () => {
    expect((await listUsers(db, { q: "p8c-moderator" })).rows.map((u) => u.name).sort()).toEqual(["P8C moderator", "P8C moderator2"]);
    expect((await listUsers(db, { role: "super_admin" })).total).toBe(2);
    expect((await listUsers(db, { role: "user", q: "P8C member" })).total).toBe(2);
    // The search pattern is escaped.
    expect((await listUsers(db, { q: ".*" })).total).toBe(0);
  });

  it("suspends a member: sessions end, sign-in is refused and the account is treated as signed out", async () => {
    as(acc.admin);
    expect((await run(suspendUserAction, { id: acc.member2.id.toHexString(), reason: "short" })).state?.fieldErrors?.reason).toBeDefined();
    const r = await run(suspendUserAction, { id: acc.member2.id.toHexString(), reason: "TEST FIXTURE repeated spam submissions" });
    expect(r.redirect).toMatch(/saved=suspended/);
    expect(await col(db, "sessions").countDocuments({ userId: acc.member2.id })).toBe(0);
    expect(await getViewerFromHeaders(new Headers({ cookie: acc.member2.cookie }))).toBeNull();
    await expect(signIn(acc.member2.email)).rejects.toMatchObject({ body: { code: "ACCOUNT_SUSPENDED" } });
    expect((await col(db, "users").findOne({ _id: acc.member2.id }))!).toMatchObject({ status: "suspended", suspensionReason: "TEST FIXTURE repeated spam submissions", suspendedBy: acc.admin.id });
    // A suspended account cannot get a staff role.
    as(acc.admin);
    expect((await run(changeUserRoleAction, { id: acc.member2.id.toHexString(), role: "moderator", password: PASSWORD })).state?.message).toMatch(/Reinstate/);
    expect((await run(reinstateUserAction, { id: acc.member2.id.toHexString() })).redirect).toMatch(/saved=reinstated/);
    acc.member2.cookie = await signIn(acc.member2.email);
    expect(await getViewerFromHeaders(new Headers({ cookie: acc.member2.cookie }))).not.toBeNull();
    expect(await col(db, "audit_logs").countDocuments({ action: { $in: ["user.suspend", "user.reinstate"] }, entityId: acc.member2.id.toHexString() })).toBe(2);
  });

  it("only acts on lower-ranked accounts, never on itself or a super administrator", async () => {
    as(acc.admin);
    for (const target of [acc.admin2, acc.super, acc.admin]) {
      const r = await run(suspendUserAction, { id: target.id.toHexString(), reason: "TEST FIXTURE not allowed" });
      expect(r.redirect).toBeUndefined();
    }
    expect((await run(revokeUserSessionsAction, { id: acc.super.id.toHexString() })).state).toEqual(ADMIN_DENIED);
    as(acc.super);
    expect((await run(suspendUserAction, { id: acc.super2.id.toHexString(), reason: "TEST FIXTURE not allowed" })).state).toMatchObject(ADMIN_DENIED);
    // A super administrator may end an administrator's sessions.
    expect((await run(revokeUserSessionsAction, { id: acc.admin2.id.toHexString() })).redirect).toMatch(/saved=signed_out/);
    expect(await col(db, "sessions").countDocuments({ userId: acc.admin2.id })).toBe(0);
    acc.admin2.cookie = await signIn(acc.admin2.email);
    expect(await col(db, "users").countDocuments({ status: "suspended" })).toBe(0);
  });

  it("changes roles by the matrix, with the password, ending the account's sessions", async () => {
    expect(assignableRoles({ userId: acc.admin.id.toHexString(), role: "admin" }, acc.member.id.toHexString(), "user")).toEqual(["moderator", "editor"]);
    expect(assignableRoles({ userId: acc.super.id.toHexString(), role: "super_admin" }, acc.member.id.toHexString(), "user")).toEqual(["moderator", "editor", "admin", "super_admin"]);
    expect(assignableRoles({ userId: acc.admin.id.toHexString(), role: "admin" }, acc.admin2.id.toHexString(), "admin")).toEqual([]);

    as(acc.admin);
    expect((await run(changeUserRoleAction, { id: acc.member.id.toHexString(), role: "moderator", password: "wrong password here" })).state?.fieldErrors?.password).toMatch(/incorrect/);
    expect((await run(changeUserRoleAction, { id: acc.member.id.toHexString(), role: "admin", password: PASSWORD })).state).toMatchObject(ADMIN_DENIED);
    expect((await run(changeUserRoleAction, { id: acc.admin.id.toHexString(), role: "editor", password: PASSWORD })).state?.message).toMatch(/your own/);
    expect((await run(changeUserRoleAction, { id: acc.member.id.toHexString(), role: "moderator", password: PASSWORD })).redirect).toMatch(/saved=role$/);
    expect((await col(db, "users").findOne({ _id: acc.member.id }))!.role).toBe("moderator");
    expect(await col(db, "sessions").countDocuments({ userId: acc.member.id })).toBe(0);

    as(acc.super);
    const r = await run(changeUserRoleAction, { id: acc.member.id.toHexString(), role: "admin", password: PASSWORD });
    expect(r.redirect).toMatch(/saved=role_2fa$/);
    // Back to a member; the audit trail has every step.
    expect((await run(changeUserRoleAction, { id: acc.member.id.toHexString(), role: "user", password: PASSWORD })).redirect).toMatch(/saved=role$/);
    const audits = await col(db, "audit_logs").find({ action: "user.role_change", entityId: acc.member.id.toHexString() }).sort({ createdAt: 1 }).toArray();
    expect(audits.map((a) => a.after?.role)).toEqual(["moderator", "admin", "user"]);
    expect(JSON.stringify(audits)).not.toMatch(/correct horse/);
    acc.member.cookie = await signIn(acc.member.email);
  });

  it("refuses staff roles for unconfirmed emails, and demoting a super administrator only by another one", async () => {
    const unverified = await makeAccount("unverified" as Label, "user", { verified: false });
    as(acc.super);
    expect((await run(changeUserRoleAction, { id: unverified.id.toHexString(), role: "moderator", password: PASSWORD })).state?.message).toMatch(/confirmed email/);
    as(acc.admin);
    expect((await run(changeUserRoleAction, { id: acc.super2.id.toHexString(), role: "admin", password: PASSWORD })).state).toMatchObject(ADMIN_DENIED);
    as(acc.super);
    expect((await run(changeUserRoleAction, { id: acc.super2.id.toHexString(), role: "admin", password: PASSWORD })).redirect).toMatch(/saved=role/);
    expect(await col(db, "users").countDocuments({ role: "super_admin" })).toBe(1);
    // super2 (now an administrator) cannot touch the remaining super administrator.
    acc.super2.cookie = await signIn(acc.super2.email);
    as(acc.super2);
    expect((await run(changeUserRoleAction, { id: acc.super.id.toHexString(), role: "admin", password: PASSWORD })).state).toMatchObject(ADMIN_DENIED);
    expect(await col(db, "users").countDocuments({ role: "super_admin" })).toBe(1);
  });
});

describe("affiliate links", () => {
  const save = (values: Record<string, string>) => run(saveAffiliateLinkAction, { network: "TEST FIXTURE program", password: PASSWORD, active: "true", params: "", campaign: "", notes: "", ...values });

  it("validates destinations: https, public host, the merchant's domain (no network hosts approved)", () => {
    expect(checkAffiliateDestination("https://go.shop-fixture.example/r?x=1", "shop-fixture.example").ok).toBe(true);
    expect(checkAffiliateDestination("http://www.shop-fixture.example/", "shop-fixture.example").ok).toBe(false);
    expect(checkAffiliateDestination("https://10.0.0.1/", "shop-fixture.example").ok).toBe(false);
    expect(checkAffiliateDestination("https://user:pw@www.shop-fixture.example/", "shop-fixture.example").ok).toBe(false);
    expect(checkAffiliateDestination("https://shop-fixture.example.attacker.example/", "shop-fixture.example").ok).toBe(false);
    expect(checkAffiliateDestination("https://track.network.example/c", "shop-fixture.example").ok).toBe(false);
    expect(checkAffiliateDestination("https://track.network.example/c", "shop-fixture.example", ["track.network.example"]).ok).toBe(true);
  });

  it("creates a store-level link with tracking parameters (password needed) and outbound clicks use it", async () => {
    as(acc.admin);
    expect((await save({ store: shop.publicId, scope: "store", base_url: "https://www.other-fixture.example/r" })).state?.fieldErrors?.base_url).toMatch(/merchant/);
    expect((await save({ store: shop.publicId, scope: "store", base_url: "https://www.shop-fixture.example/r", params: "bad key=1" })).state?.fieldErrors?.params).toBeDefined();
    expect((await save({ store: shop.publicId, scope: "store", base_url: "https://www.shop-fixture.example/r", password: "" })).state?.fieldErrors?.password).toBeDefined();
    const r = await save({ store: shop.publicId, scope: "store", base_url: "https://www.shop-fixture.example/r?ref=1", params: "utm_source=worthacent\nref=2" });
    expect(r.redirect).toMatch(/^\/admin\/affiliate-links\/[0-9a-f]{24}\/\?saved=created$/);
    const link = (await col(db, "affiliate_links").findOne({ storeId: shop._id }))!;
    expect(link.url).toBe("https://www.shop-fixture.example/r?ref=2&utm_source=worthacent");
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.affiliateLinkId).toEqual(link._id);
    const out = await resolveStoreOutbound(db, shop.publicId);
    expect(out.ok && out.target).toMatchObject({ url: link.url, destinationKind: "store_affiliate", affiliateLinkId: link._id });
  });

  it("keeps one active link per scope, falls back to the merchant site when deactivated, and counts only real clicks", async () => {
    as(acc.admin);
    const first = (await col(db, "affiliate_links").findOne({ storeId: shop._id }))!;
    const r = await save({ store: shop.publicId, scope: "store", base_url: "https://www.shop-fixture.example/second" });
    const secondId = new ObjectId(r.redirect!.split("/")[3]);
    expect((await col(db, "affiliate_links").findOne({ _id: first._id }))!.active).toBe(false);
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.affiliateLinkId).toEqual(secondId);
    const second = (await col(db, "affiliate_links").findOne({ _id: secondId }))!;
    expect((await run(setAffiliateLinkActiveAction, { id: secondId.toHexString(), updated_at: second.updatedAt.toISOString(), active: "" })).redirect).toMatch(/saved=deactivated/);
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.affiliateLinkId).toBeUndefined();
    const out = await resolveStoreOutbound(db, shop.publicId);
    expect(out.ok && out.target).toMatchObject({ url: "https://www.shop-fixture.example/", destinationKind: "store_url" });

    // Two real click records for the first link, one outside the 30-day window.
    const now = Date.now();
    await col(db, "click_events").insertMany([
      { _id: new ObjectId(), type: "store_visit", storeId: shop._id, affiliateLinkId: first._id, destinationKind: "store_affiliate", createdAt: new Date(now - 86_400_000) },
      { _id: new ObjectId(), type: "store_visit", storeId: shop._id, affiliateLinkId: first._id, destinationKind: "store_affiliate", createdAt: new Date(now - 40 * 86_400_000) },
    ] as never);
    const list = await listAffiliateLinks(db, { store: shop.slug });
    const row = list.rows.find((x) => x.id === first._id.toHexString())!;
    expect(row).toMatchObject({ clicks30: 1, clicksRetained: 2, active: false, inUse: false });
    expect(list.rows.find((x) => x.id === secondId.toHexString())).toMatchObject({ clicks30: 0, clicksRetained: 0 });
  });

  it("scopes offer-level links to an offer of the same store, and a conflicting edit is refused", async () => {
    const base = { offerType: "percent" as const, discount: { unit: "percent" as const, value: 10 }, appliesTo: "unknown" as const, stacking: "unknown" as const, status: "published" as const, source: "admin" as const };
    const coupon = await createCoupon(db, { ...base, storeId: shop._id, title: "TEST FIXTURE coupon for a link", code: "LINKED10", destinationUrl: "https://www.shop-fixture.example/c" });
    const foreign = await createCoupon(db, { ...base, storeId: other._id, title: "TEST FIXTURE other coupon", code: "OTHER10" });
    as(acc.admin);
    expect((await save({ store: shop.publicId, scope: "coupon", offer: foreign.offerId, base_url: "https://www.shop-fixture.example/x" })).state?.fieldErrors?.offer).toBeDefined();
    const r = await save({ store: shop.publicId, scope: "coupon", offer: coupon.offerId, base_url: "https://www.shop-fixture.example/coupon-link" });
    const id = r.redirect!.split("/")[3];
    const out = await resolveCouponOutbound(db, coupon.offerId);
    expect(out.ok && out.target).toMatchObject({ destinationKind: "offer_affiliate", url: "https://www.shop-fixture.example/coupon-link" });
    // Edit with a stale version: refused, nothing changed.
    const stale = await save({ id, updated_at: new Date(0).toISOString(), base_url: "https://www.shop-fixture.example/coupon-link", network: "Changed" });
    expect(stale.state?.message).toMatch(/Someone else changed/);
    // Changing only the label needs no password; changing the destination does.
    const doc = (await col(db, "affiliate_links").findOne({ _id: new ObjectId(id) }))!;
    expect((await save({ id, updated_at: doc.updatedAt.toISOString(), base_url: "https://www.shop-fixture.example/coupon-link", network: "Renamed", password: "" })).redirect).toMatch(/saved=updated/);
    const doc2 = (await col(db, "affiliate_links").findOne({ _id: new ObjectId(id) }))!;
    expect((await save({ id, updated_at: doc2.updatedAt.toISOString(), base_url: "https://www.shop-fixture.example/new-dest", password: "" })).state?.fieldErrors?.password).toBeDefined();
    const audits = await col(db, "audit_logs").find({ entity: "affiliate_links", entityId: id }).sort({ _id: 1 }).toArray();
    expect(audits.map((a) => a.action)).toEqual(["affiliate.create", "affiliate.update"]);
    expect(audits[1].before).toEqual({ network: "TEST FIXTURE program" });
  });
});

describe("merge atomicity", () => {
  let keep: Awaited<ReturnType<typeof createStore>>;
  let dupe: Awaited<ReturnType<typeof createStore>>;
  const base = { offerType: "percent" as const, discount: { unit: "percent" as const, value: 10 }, appliesTo: "unknown" as const, stacking: "unknown" as const, status: "published" as const, source: "admin" as const };

  beforeAll(async () => {
    keep = await createStore(db, { name: "TEST FIXTURE Merge Keep", slug: "test-fixture-merge-keep", websiteUrl: "https://www.merge-keep.example/", status: "published", categoryIds: [] });
    dupe = await createStore(db, { name: "TEST FIXTURE Merge Dupe", slug: "test-fixture-merge-dupe", websiteUrl: "https://www.merge-dupe.example/", status: "published", categoryIds: [] });
    await createCoupon(db, { ...base, storeId: dupe._id, title: "TEST FIXTURE dupe coupon A", code: "MERGEA" });
    await createCoupon(db, { ...base, storeId: dupe._id, title: "TEST FIXTURE dupe coupon B", code: "MERGEB" });
    await createCoupon(db, { ...base, storeId: keep._id, title: "TEST FIXTURE keep coupon", code: "MERGEC" });
    const now = new Date();
    const review = (storeId: ObjectId, userId: ObjectId) => ({ _id: new ObjectId(), storeId, userId, rating: 5, title: "TEST FIXTURE", body: "TEST FIXTURE merge review", status: "approved" as const, reportCount: 0, createdAt: now, updatedAt: now });
    await col(db, "reviews").insertMany([review(dupe._id, acc.member.id), review(keep._id, acc.member.id), review(dupe._id, acc.member2.id)]);
    await col(db, "saved_items").insertMany([
      { _id: new ObjectId(), userId: acc.member.id, kind: "store", targetId: dupe._id, createdAt: now },
      { _id: new ObjectId(), userId: acc.member.id, kind: "store", targetId: keep._id, createdAt: now },
      { _id: new ObjectId(), userId: acc.member2.id, kind: "store", targetId: dupe._id, createdAt: now },
    ]);
    // Per-store daily statistics (D-082), TEST FIXTURE values. Day A overlaps on
    // both stores; day B is only on the duplicate, day C only on the store that
    // stays. One site-wide row, which a merge must not touch.
    const stat = (day: string, metric: string, value: number, storeId?: ObjectId) => ({ _id: new ObjectId(), day, metric: metric as never, value, computedAt: now, ...(storeId ? { storeId } : {}) });
    await col(db, "daily_statistics").insertMany([
      stat("2026-11-02", "clicks.coupon_reveal", 4, dupe._id),
      stat("2026-11-02", "clicks.affiliate", 1, dupe._id),
      stat("2026-11-03", "clicks.store_visit", 2, dupe._id),
      stat("2026-11-02", "clicks.coupon_reveal", 5, keep._id),
      stat("2026-11-04", "clicks.deal_out", 3, keep._id),
      stat("2026-11-02", "clicks.coupon_reveal", 9),
    ]);
    // Each store has an active store-level affiliate link.
    for (const s of [keep, dupe]) {
      const id = new ObjectId();
      await col(db, "affiliate_links").insertOne({ _id: id, storeId: s._id, network: "TEST FIXTURE", url: `https://www.${s.slug === keep.slug ? "merge-keep" : "merge-dupe"}.example/aff`, active: true, createdAt: now, updatedAt: now });
      await col(db, "stores").updateOne({ _id: s._id }, { $set: { affiliateLinkId: id } });
    }
  });

  async function snapshot() {
    const ids = [keep._id, dupe._id];
    const [stores, coupons, reviews, saved, links, redirects, audits, stats] = await Promise.all([
      col(db, "stores").find({ _id: { $in: ids } }).sort({ _id: 1 }).toArray(),
      col(db, "coupons").find({ storeId: { $in: ids } }).sort({ _id: 1 }).toArray(),
      col(db, "reviews").find({ storeId: { $in: ids } }).sort({ _id: 1 }).toArray(),
      col(db, "saved_items").find({ targetId: { $in: ids } }).sort({ _id: 1 }).toArray(),
      col(db, "affiliate_links").find({ storeId: { $in: ids } }).sort({ _id: 1 }).toArray(),
      col(db, "redirects").find({ fromPath: "/store/test-fixture-merge-dupe/" }).toArray(),
      col(db, "audit_logs").countDocuments({ action: "store.merge" }),
      col(db, "daily_statistics").find({ $or: [{ storeId: { $in: ids } }, { storeId: { $exists: false }, day: "2026-11-02" }] }).sort({ _id: 1 }).toArray(),
    ]);
    return JSON.stringify({ stores, coupons, reviews, saved, links, redirects, audits, stats });
  }

  const merge = async () => {
    const s = (await col(db, "stores").findOne({ _id: dupe._id }))!;
    as(acc.editor);
    return run(mergeStoreAction, { id: s.publicId, updated_at: s.updatedAt.toISOString(), target: keep.publicId, confirm: "MERGE", password: PASSWORD });
  };

  it("writes nothing at all when a step inside the transaction fails", async () => {
    const before = await snapshot();
    fault.failRecordMove = true;
    const r = await merge();
    expect(r.redirect).toBeUndefined();
    expect(r.state?.status).toBe("error");
    expect(await snapshot()).toBe(before);
  });

  it("moves every related record exactly once, with no duplicates and nothing lost", async () => {
    const totals = async () => ({
      coupons: await col(db, "coupons").countDocuments({ storeId: { $in: [keep._id, dupe._id] } }),
      reviews: await col(db, "reviews").countDocuments({ storeId: { $in: [keep._id, dupe._id] } }),
      saved: await col(db, "saved_items").countDocuments({ targetId: { $in: [keep._id, dupe._id] } }),
      links: await col(db, "affiliate_links").countDocuments({ storeId: { $in: [keep._id, dupe._id] } }),
    });
    const before = await totals();
    expect((await merge()).redirect).toBe(`/admin/stores/${keep.publicId}/?saved=merged`);
    expect(await totals()).toEqual(before);
    expect(await col(db, "coupons").countDocuments({ storeId: keep._id })).toBe(3);
    // The member who reviewed and saved both keeps one of each on the store that stays.
    expect(await col(db, "reviews").countDocuments({ storeId: keep._id, userId: acc.member.id })).toBe(1);
    expect(await col(db, "reviews").countDocuments({ storeId: keep._id, userId: acc.member2.id })).toBe(1);
    expect(await col(db, "saved_items").countDocuments({ targetId: keep._id, userId: acc.member.id })).toBe(1);
    expect(await col(db, "saved_items").countDocuments({ targetId: keep._id, userId: acc.member2.id })).toBe(1);
    const coupons = await col(db, "coupons").find({ storeId: keep._id }).toArray();
    expect(new Set(coupons.map((c) => c.offerId)).size).toBe(coupons.length);
    // One active store-level affiliate link: the one the store that stays already used.
    const links = await col(db, "affiliate_links").find({ storeId: keep._id, couponId: { $exists: false }, dealId: { $exists: false } }).toArray();
    expect(links).toHaveLength(2);
    expect(links.filter((l) => l.active)).toHaveLength(1);
    expect(links.find((l) => l.active)!._id).toEqual((await col(db, "stores").findOne({ _id: keep._id }))!.affiliateLinkId);
    expect(await col(db, "audit_logs").countDocuments({ action: "store.merge" })).toBe(1);
  });

  const statsOf = async (storeId?: ObjectId) =>
    Object.fromEntries(
      (await col(db, "daily_statistics").find(storeId ? { storeId } : { storeId: { $exists: false }, day: "2026-11-02" }).toArray()).map((r) => [`${r.day} ${r.metric}`, r.value]),
    );

  it("adds the duplicate's daily statistics into the store that stays: overlapping days are summed, nothing is counted twice, site-wide rows are untouched", async () => {
    // Runs after the merge above.
    expect(await statsOf(dupe._id)).toEqual({});
    expect(await statsOf(keep._id)).toEqual({
      "2026-11-02 clicks.coupon_reveal": 9,
      "2026-11-02 clicks.affiliate": 1,
      "2026-11-03 clicks.store_visit": 2,
      "2026-11-04 clicks.deal_out": 3,
    });
    expect(await statsOf()).toEqual({ "2026-11-02 clicks.coupon_reveal": 9 });
    // One row per store, day and metric (the unique index).
    const rows = await col(db, "daily_statistics").find({ storeId: keep._id }).toArray();
    expect(new Set(rows.map((r) => `${r.day} ${r.metric}`)).size).toBe(rows.length);
  });

  it("merging the same duplicate again moves nothing more", async () => {
    const before = await statsOf(keep._id);
    const s = (await col(db, "stores").findOne({ _id: dupe._id }))!;
    const t = (await col(db, "stores").findOne({ _id: keep._id }))!;
    expect((await mergeStores(db, s, t, acc.editor.id)).ok).toBe(true);
    expect(await statsOf(keep._id)).toEqual(before);
    expect(await statsOf(dupe._id)).toEqual({});
  });

  it("never creates the daily_statistics collection when it does not exist yet (schema not applied)", async () => {
    const a = await createStore(db, { name: "TEST FIXTURE No Stats A", slug: "test-fixture-no-stats-a", websiteUrl: "https://www.no-stats-a.example/", status: "published", categoryIds: [] });
    const b = await createStore(db, { name: "TEST FIXTURE No Stats B", slug: "test-fixture-no-stats-b", websiteUrl: "https://www.no-stats-b.example/", status: "published", categoryIds: [] });
    await col(db, "daily_statistics").drop();
    resetReadinessForTests();
    try {
      expect((await mergeStores(db, a, b, acc.editor.id)).ok).toBe(true);
      expect(await db.listCollections({ name: "daily_statistics" }).toArray()).toHaveLength(0);
    } finally {
      await initDatabase(db, { clickRetentionDays: 90 });
      resetReadinessForTests();
    }
  });
});
