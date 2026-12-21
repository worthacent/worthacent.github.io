/**
 * Phase 9 (D-082): verification and analytics. Reports, the daily statistics
 * rollup, community vote moderation and the privacy guarantees, run against
 * the isolated worthacent_test database with real Better Auth sessions and the
 * real Server Actions. Every store, coupon, deal, click, vote and check here is
 * a TEST FIXTURE created by this file.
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

import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { analyticsReady, resetReadinessForTests } from "@/lib/auth/readiness";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { flagVoteAction } from "@/features/admin/verifications/actions";
import { couponVotes } from "@/features/admin/verifications/votes";
import { verificationQueue } from "@/features/admin/verifications/queries";
import { rollupStatisticsAction } from "@/features/admin/reports/actions";
import { countableDays, distinctDailyCounts, rollupDailyStatistics } from "@/features/analytics/rollup";
import { catalogReport, clickReport, historyReport, verificationReport } from "@/features/analytics/reports";
import { addDays, dayOf, dayStart, REPORT_TIME_ZONE, reportWindow } from "@/features/analytics/days";
import { createStore } from "@/features/stores/repository";
import { createCoupon } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { addVerificationRecord, countCouponVotes, recordCouponVote } from "@/features/verification/repository";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const ORIGIN = "http://127.0.0.1:3999";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";
const DAY = 86_400_000;

type Account = { email: string; cookie: string; id: ObjectId };
type Label = "member" | "moderator" | "editor" | "admin";
const acc = {} as Record<Label, Account>;

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c)).join("; ");
}
function as(account: Account | null, origin: string | null = ORIGIN): void {
  req.headers = new Headers({ "user-agent": UA, ...(origin ? { origin } : {}), ...(account ? { cookie: account.cookie } : {}) });
  req.jar = new Map((account?.cookie ?? "").split("; ").filter(Boolean).map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as [string, string]));
}
type Result = { redirect?: string; state?: { status: string; message?: string; fieldErrors?: Record<string, string> } };
async function run(action: (p: never, f: FormData) => Promise<unknown>, values: Record<string, string>): Promise<Result> {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.append(k, v);
  try {
    return { state: (await action({ status: "idle" } as never, f)) as never };
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw err;
  }
}
async function makeAccount(label: Label, role: Role, twoFactor = false): Promise<Account> {
  const email = `p9-${label}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `P9 ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
  if (twoFactor) await col(db, "users").updateOne({ email }, { $set: { twoFactorEnabled: true } });
  return { email, cookie: cookiesFrom(res), id: user!._id };
}

const key = (n: number) => `k${String(n).padStart(42, "0")}`; // a 43-character click key, like the daily HMAC
const base = { offerType: "percent" as const, appliesTo: "unknown" as const, stacking: "unknown" as const, status: "published" as const, source: "admin" as const };

let shop: Awaited<ReturnType<typeof createStore>>;
let other: Awaited<ReturnType<typeof createStore>>;
let c10: Awaited<ReturnType<typeof createCoupon>>;
let c30: Awaited<ReturnType<typeof createCoupon>>;
let ended: Awaited<ReturnType<typeof createCoupon>>;
let deal: Awaited<ReturnType<typeof createDeal>>;
const now = new Date();

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.editor = await makeAccount("editor", "editor");
  acc.admin = await makeAccount("admin", "admin", true);
  shop = await createStore(db, { name: "TEST FIXTURE Report Shop", slug: "test-fixture-report-shop", websiteUrl: "https://www.report-fixture.example/", status: "published", categoryIds: [] });
  other = await createStore(db, { name: "TEST FIXTURE Other Shop", slug: "test-fixture-other-shop", websiteUrl: "https://www.other-fixture.example/", status: "published", categoryIds: [] });
  c10 = await createCoupon(db, { ...base, storeId: shop._id, title: "TEST FIXTURE ten off", code: "TEN10", discount: { unit: "percent", value: 10 }, expiresAt: new Date(now.getTime() + 5 * DAY) });
  c30 = await createCoupon(db, { ...base, storeId: shop._id, title: "TEST FIXTURE thirty off", code: "THIRTY30", discount: { unit: "percent", value: 30 } });
  await createCoupon(db, { ...base, offerType: "fixed" as const, storeId: other._id, title: "TEST FIXTURE five dollars", code: "FIVE5", discount: { unit: "amount", amountMinor: 500, currency: "USD" } });
  ended = await createCoupon(db, { ...base, storeId: other._id, title: "TEST FIXTURE ended", code: "OLD20", discount: { unit: "percent", value: 20 }, startsAt: new Date(now.getTime() - 20 * DAY), expiresAt: new Date(now.getTime() - 2 * DAY) }, new Date(now.getTime() - 20 * DAY));
  deal = await createDeal(db, { storeId: shop._id, categoryIds: [], slug: "test-fixture-report-deal", title: "TEST FIXTURE report deal", productName: "Fixture product", destinationUrl: "https://www.report-fixture.example/deal", images: [], labels: [], status: "published", expiresAt: new Date(now.getTime() + 20 * DAY) });
}, 240_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
});

describe("schema and privacy", () => {
  it("db:init creates daily_statistics with a closed validator: no visitor, address or user field can be stored", async () => {
    expect(await analyticsReady(db)).toBe(true);
    const ok = { _id: new ObjectId(), day: "2026-01-02", metric: "clicks.store_visit", value: 1, computedAt: new Date() };
    await col(db, "daily_statistics").insertOne(ok as never);
    for (const extra of [{ ip: "203.0.113.9" }, { dedupeKey: key(1) }, { userId: new ObjectId() }]) {
      await expect(col(db, "daily_statistics").insertOne({ ...ok, _id: new ObjectId(), day: "2026-01-03", ...extra } as never)).rejects.toMatchObject({ code: 121 });
    }
    await expect(col(db, "daily_statistics").insertOne({ ...ok, _id: new ObjectId(), metric: "revenue.usd" } as never)).rejects.toMatchObject({ code: 121 });
    await expect(col(db, "daily_statistics").insertOne({ ...ok, _id: new ObjectId(), value: -1 } as never)).rejects.toMatchObject({ code: 121 });
    // One row per day, metric and store.
    await expect(col(db, "daily_statistics").insertOne({ ...ok, _id: new ObjectId() } as never)).rejects.toMatchObject({ code: 11000 });
    await col(db, "daily_statistics").deleteMany({});
  });

  it("click records still refuse IP addresses and browser details (D-018)", async () => {
    await expect(col(db, "click_events").insertOne({ _id: new ObjectId(), type: "store_visit", storeId: shop._id, destinationKind: "store_url", createdAt: new Date(), ip: "203.0.113.9" } as never)).rejects.toMatchObject({ code: 121 });
    await expect(col(db, "click_events").insertOne({ _id: new ObjectId(), type: "store_visit", storeId: shop._id, destinationKind: "store_url", createdAt: new Date(), userAgent: UA } as never)).rejects.toMatchObject({ code: 121 });
  });
});

describe("click reports", () => {
  it("counts clicks by type, merchant, coupon, deal and affiliate link from the records, per Eastern day", async () => {
    const linkId = new ObjectId();
    const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
    await col(db, "click_events").insertMany([
      { _id: new ObjectId(), type: "coupon_reveal", storeId: shop._id, couponId: c10._id, destinationKind: "offer_url", dedupeKey: key(1), createdAt: at(1) },
      { _id: new ObjectId(), type: "coupon_reveal", storeId: shop._id, couponId: c10._id, destinationKind: "offer_url", dedupeKey: key(1), createdAt: at(1) },
      { _id: new ObjectId(), type: "coupon_reveal", storeId: shop._id, couponId: c30._id, destinationKind: "store_affiliate", affiliateLinkId: linkId, dedupeKey: key(2), createdAt: at(2) },
      { _id: new ObjectId(), type: "deal_out", storeId: shop._id, dealId: deal._id, destinationKind: "deal_url", dedupeKey: key(2), createdAt: at(2) },
      { _id: new ObjectId(), type: "store_visit", storeId: other._id, destinationKind: "store_url", createdAt: at(3) },
      // Outside a 7-day report.
      { _id: new ObjectId(), type: "store_visit", storeId: other._id, destinationKind: "store_url", dedupeKey: key(3), createdAt: at(20) },
    ]);
    const window = reportWindow(7, 90, now);
    const r = await clickReport(db, window);
    expect(r.total).toBe(5);
    expect(r.byType).toEqual({ coupon_reveal: 3, deal_out: 1, store_visit: 1 });
    expect(r.affiliate).toBe(1);
    expect(r.direct).toBe(4);
    // key(1) twice on one day counts once; key(2) on one day once; the click without a key is not counted.
    expect(r.distinctDaily).toBe(2);
    expect(r.withoutKey).toBe(1);
    expect(r.daily).toHaveLength(7);
    expect(r.daily.reduce((n, d) => n + d.coupon_reveal + d.deal_out + d.store_visit, 0)).toBe(5);
    expect(r.topStores[0]).toMatchObject({ name: "TEST FIXTURE Report Shop", clicks: 4, affiliate: 1, href: `/admin/stores/${shop.publicId}/` });
    expect(r.topCoupons[0]).toMatchObject({ name: "TEST FIXTURE ten off", clicks: 2, href: `/admin/coupons/${c10.offerId}/` });
    expect(r.topDeals[0]).toMatchObject({ name: "TEST FIXTURE report deal", clicks: 1 });
    expect(r.topAffiliateLinks[0]).toMatchObject({ name: "Deleted link", clicks: 1 });

    const r30 = await clickReport(db, reportWindow(30, 90, now));
    expect(r30.total).toBe(6);
  });

  it("a report window never starts before the click retention limit", () => {
    const w = reportWindow(90, 30, now);
    expect(w.limitedByRetention).toBe(true);
    expect(w.days.length).toBeLessThanOrEqual(30);
    expect(w.since.getTime()).toBeGreaterThan(now.getTime() - 30 * DAY);
  });
});

describe("daily statistics rollup", () => {
  it("refuses guests, members, moderators and editors, and forged origins; administrators run it and it is audited", async () => {
    for (const who of [null, acc.member, acc.moderator, acc.editor]) {
      as(who);
      expect((await run(rollupStatisticsAction, {})).state).toEqual(ADMIN_DENIED);
    }
    as(acc.admin, "https://attacker.example");
    expect((await run(rollupStatisticsAction, {})).state?.status).toBe("error");
    expect(await col(db, "daily_statistics").countDocuments()).toBe(0);
    as(acc.admin);
    expect((await run(rollupStatisticsAction, {})).redirect).toBe("/admin/reports/?saved=stats_updated");
    expect(await col(db, "audit_logs").findOne({ action: "stats.rollup", actorId: acc.admin.id })).not.toBeNull();
  });

  it("writes the same totals as the records, is idempotent, and keeps totals after the raw rows are gone", async () => {
    await col(db, "daily_statistics").deleteMany({});
    const first = await rollupDailyStatistics(db, { retentionDays: 90, now });
    const count = await col(db, "daily_statistics").countDocuments();
    const again = await rollupDailyStatistics(db, { retentionDays: 90, now });
    expect(await col(db, "daily_statistics").countDocuments()).toBe(count);
    expect(again.rows).toBe(first.rows);

    const sum = async (metric: string, storeId?: ObjectId) =>
      (await col(db, "daily_statistics").find({ metric: metric as never, ...(storeId ? { storeId } : { storeId: { $exists: false } }) }).toArray()).reduce((n, r) => n + r.value, 0);
    // Complete days only (today is excluded): all six fixture clicks are on earlier days.
    expect(await sum("clicks.coupon_reveal")).toBe(3);
    expect(await sum("clicks.deal_out")).toBe(1);
    expect(await sum("clicks.store_visit")).toBe(2);
    expect(await sum("clicks.affiliate")).toBe(1);
    expect(await sum("clicks.coupon_reveal", shop._id)).toBe(3);
    expect(await sum("clicks.store_visit", other._id)).toBe(2);
    // Every countable day has a site-wide row, zero included.
    expect(await col(db, "daily_statistics").countDocuments({ metric: "clicks.store_visit", storeId: { $exists: false } })).toBe(countableDays(now, 90).length);
    // Snapshot for today only: 3 live coupons (the ended one is not live), 1 live deal, 0 verified.
    const snap = await col(db, "daily_statistics").find({ day: dayOf(now), storeId: { $exists: false }, metric: { $in: ["coupons.live", "coupons.verified", "deals.live"] } }).toArray();
    expect(Object.fromEntries(snap.map((r) => [r.metric, r.value]))).toEqual({ "coupons.live": 3, "coupons.verified": 0, "deals.live": 1 });
    expect(await col(db, "daily_statistics").countDocuments({ metric: { $in: ["coupons.live", "coupons.verified", "deals.live"] }, day: { $ne: dayOf(now) } })).toBe(0);

    // The 20-day-old click's row expires (as TTL would). With a 10-day retention the
    // rollup no longer touches that day, so its stored total stays.
    const oldDay = dayOf(new Date(now.getTime() - 20 * DAY));
    await col(db, "click_events").deleteMany({ createdAt: { $lt: new Date(now.getTime() - 10 * DAY) } });
    await rollupDailyStatistics(db, { retentionDays: 10, now });
    expect((await col(db, "daily_statistics").findOne({ day: oldDay, metric: "clicks.store_visit", storeId: { $exists: false } }))?.value).toBe(1);

    const h = await historyReport(db, true);
    expect(h.available).toBe(true);
    expect(h.months.reduce((n, m) => n + m.clicks, 0)).toBe(6);
    expect(h.months.find((m) => m.snapshotDays > 0)?.avgLiveCoupons).toBe(3);
  });
});

describe("distinct browsers per day (bounded, one aggregation per day)", () => {
  it("gives exactly the counts of the previous single aggregation, including clicks on the first and last millisecond of an Eastern day", async () => {
    const days = [3, 2, 1].map((n) => addDays(dayOf(now), -n));
    const key = (n: number) => `p9distinct${String(n).padStart(33, "0")}`;
    // The single aggregation used before (one $group over every day and key in the range).
    const reference = async () =>
      (
        await col(db, "click_events")
          .aggregate<{ _id: string; n: number }>([
            { $match: { createdAt: { $gte: dayStart(days[0]!), $lt: dayStart(addDays(days.at(-1)!, 1)) }, dedupeKey: { $type: "string" } } },
            { $group: { _id: { d: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: REPORT_TIME_ZONE } }, k: "$dedupeKey" } } },
            { $group: { _id: "$_id.d", n: { $sum: 1 } } },
          ])
          .toArray()
      ).sort((a, b) => a._id.localeCompare(b._id));
    const before = Object.fromEntries((await distinctDailyCounts(db, days)).map((r) => [r._id, r.n]));

    // TEST FIXTURE clicks: on each day, keys 1-3 at the first millisecond, the middle and the
    // last millisecond; key 1 again (same browser, same day); key 4 only on the last day;
    // and one click without a key (never counted).
    const clicks = days.flatMap((d, i) => {
      const start = dayStart(d).getTime();
      const end = dayStart(addDays(d, 1)).getTime() - 1;
      const at = [start, Math.floor((start + end) / 2), end];
      const rows = [1, 2, 3].map((k, j) => ({ createdAt: new Date(at[j]!), dedupeKey: key(k) }));
      rows.push({ createdAt: new Date(at[1]!), dedupeKey: key(1) });
      if (i === days.length - 1) rows.push({ createdAt: new Date(end), dedupeKey: key(4) });
      return [...rows, { createdAt: new Date(at[1]!), dedupeKey: undefined }];
    });
    await col(db, "click_events").insertMany(clicks.map(({ createdAt, dedupeKey }) => ({ _id: new ObjectId(), type: "store_visit" as const, storeId: shop._id, destinationKind: "store_url" as const, createdAt, ...(dedupeKey ? { dedupeKey } : {}) })));
    try {
      const after = await distinctDailyCounts(db, days);
      expect(after).toEqual(await reference());
      const added = Object.fromEntries(after.map((r) => [r._id, r.n - (before[r._id] ?? 0)]));
      expect(added).toEqual({ [days[0]!]: 3, [days[1]!]: 3, [days[2]!]: 4 });
      // Days are returned oldest first; a day without keyed clicks is left out.
      expect(after.map((r) => r._id)).toEqual(days.filter((d) => after.some((r) => r._id === d)));
      expect(await distinctDailyCounts(db, [addDays(dayOf(now), -400)])).toEqual([]);
    } finally {
      await col(db, "click_events").deleteMany({ dedupeKey: { $regex: "^p9distinct" } });
      await col(db, "click_events").deleteMany({ storeId: shop._id, dedupeKey: { $exists: false }, createdAt: { $in: clicks.filter((c) => !c.dedupeKey).map((c) => c.createdAt) } });
    }
  });
});

describe("verification and feedback", () => {
  it("weekly checks count trusted records only; votes and pending community evidence are not checks", async () => {
    await addVerificationRecord(db, { couponId: c10._id, storeId: shop._id, source: "admin", result: "success", evidenceStatus: "none", actorId: acc.admin.id, verifiedAt: new Date(now.getTime() - DAY), details: "TEST FIXTURE checkout test" });
    await addVerificationRecord(db, { couponId: c30._id, storeId: shop._id, source: "merchant", result: "failure", evidenceStatus: "none", actorId: acc.admin.id, verifiedAt: new Date(now.getTime() - 9 * DAY), details: "TEST FIXTURE merchant note" });
    await addVerificationRecord(db, { couponId: c30._id, storeId: shop._id, source: "community_checkout", result: "success", evidenceStatus: "pending", verifiedAt: new Date(now.getTime() - DAY), details: "TEST FIXTURE pending evidence" });
    for (let i = 0; i < 4; i++) await recordCouponVote(db, { couponId: c10._id, voterKey: `a:${"v".repeat(42)}${i}`, vote: "worked" });

    const r = await verificationReport(db, DEFAULT_VERIFICATION_RULES, { weeks: 12, feedbackSince: new Date(now.getTime() - 7 * DAY), now });
    expect(r.weeks).toHaveLength(12);
    expect(r.totalRecords).toBe(2);
    expect(r.weeks.reduce((n, w) => n + w.success, 0)).toBe(1);
    expect(r.weeks.reduce((n, w) => n + w.failure, 0)).toBe(1);
    expect(r.weeks.reduce((n, w) => n + w.community, 0)).toBe(0);
    expect(r.live).toMatchObject({ total: 3, verified: 1, failed: 1, unverified: 1, withRate: 0 });
    expect(r.feedback).toMatchObject({ worked: 4, failed: 0, flagged: 0, coupons: 1 });
    // Four "worked" votes did not change the coupon's stored status.
    expect((await col(db, "coupons").findOne({ _id: c30._id }))?.verification.status).toBe("failed");
  });

  it("staff set a vote aside and restore it; it stops counting in tallies and the recheck queue; audited; members cannot", async () => {
    const voters = [0, 1, 2].map((i) => `a:${"f".repeat(42)}${i}`);
    for (const v of voters) await recordCouponVote(db, { couponId: c30._id, voterKey: v, vote: "failed" });
    await recordCouponVote(db, { couponId: c30._id, voterKey: `u:${acc.member.id.toHexString()}`, vote: "worked" });
    const rules = { ...DEFAULT_VERIFICATION_RULES };
    // c30's last check failed already; use c10 (verified) for the "reported" reason.
    for (const v of voters) await recordCouponVote(db, { couponId: c10._id, voterKey: v, vote: "failed" });
    const queued = (await verificationQueue(db, rules, now)).rows.find((r) => r.offerId === c10.offerId);
    expect(queued?.reasons).toContain("reported");

    const list = await couponVotes(db, c10._id);
    expect(list.failed).toBe(3);
    // Guests are shown as guests only: no key, no hash.
    expect(JSON.stringify(list.rows)).not.toMatch(/a:f{10}/);
    expect(list.rows.every((r) => r.voter.kind === "guest")).toBe(true);
    const members = await couponVotes(db, c30._id);
    expect(members.rows.find((r) => r.voter.kind === "member")).toMatchObject({ voter: { kind: "member", name: "P9 member" } });

    const target = list.rows.find((r) => r.vote === "failed")!;
    as(acc.member);
    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "flag", reason: "spam" })).state).toEqual(ADMIN_DENIED);
    as(acc.moderator, "https://attacker.example");
    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "flag", reason: "spam" })).state?.status).toBe("error");
    as(acc.moderator);
    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "flag", reason: "" })).state?.fieldErrors?.reason).toBeDefined();
    // A vote of another coupon cannot be changed through this coupon.
    expect((await run(flagVoteAction, { offer_id: c30.offerId, vote_id: target.id, decision: "flag", reason: "spam" })).state?.message).toMatch(/already|not found/);
    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "flag", reason: "coordinated" })).redirect).toBe(`/admin/verifications/${c10.offerId}/?saved=vote_flagged#v-votes`);
    expect(tags.updated).toEqual(expect.arrayContaining(["stores", "coupons", "home"]));
    expect((await countCouponVotes(db, c10._id)).failed).toBe(2);
    expect((await verificationQueue(db, rules, now)).rows.find((r) => r.offerId === c10.offerId)?.reasons ?? []).not.toContain("reported");
    // Flagging twice is refused and not audited twice.
    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "flag", reason: "spam" })).state?.message).toMatch(/already/);
    expect(await col(db, "audit_logs").countDocuments({ action: "vote.flag", entityId: c10.offerId })).toBe(1);
    const audit = await col(db, "audit_logs").findOne({ action: "vote.flag", entityId: c10.offerId });
    expect(audit?.after).toMatchObject({ voteId: target.id, flagged: true, reason: "coordinated" });
    expect(JSON.stringify(audit)).not.toMatch(/a:f{10}/);
    // The coupon's verification is untouched.
    expect((await col(db, "coupons").findOne({ _id: c10._id }))?.verification.status).toBe("verified");

    expect((await run(flagVoteAction, { offer_id: c10.offerId, vote_id: target.id, decision: "restore" })).redirect).toContain("saved=vote_restored");
    expect((await countCouponVotes(db, c10._id)).failed).toBe(3);
    expect(await col(db, "audit_logs").countDocuments({ action: "vote.restore", entityId: c10.offerId })).toBe(1);
  });
});

describe("expiry and discounts", () => {
  it("lists offers ending soon and recently ended, and averages only stated percent discounts", async () => {
    const r = await catalogReport(db, now);
    expect(r.expiringSoon.map((x) => x.title)).toEqual(["TEST FIXTURE ten off", "TEST FIXTURE report deal"]);
    expect(r.expiringSoonTotal).toBe(2);
    expect(r.recentlyExpired.map((x) => x.title)).toEqual(["TEST FIXTURE ended"]);
    expect(r.recentlyExpired[0]).toMatchObject({ kind: "coupon", href: `/admin/coupons/${ended.offerId}/` });
    expect(r.discounts).toEqual({ percentSample: 2, averagePercent: 20, medianPercent: 20, bestPercent: 30, amountSample: 1, noDiscountValue: 0 });
    expect(r.liveDeals).toBe(1);
    const added = r.monthly.reduce((n, m) => n + m.added, 0);
    expect(added).toBe(4);
    expect(r.monthly).toHaveLength(12);
  });
});
