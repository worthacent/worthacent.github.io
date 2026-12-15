/**
 * Phase 4: store page data, reveal, outbound redirects, click tracking and
 * coupon feedback, against the isolated *_test database. Every record is a
 * clearly fake TEST FIXTURE ("Test Store …", .example domains, codes starting
 * with TESTCODE) that exists only in the test database and is dropped afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { createStore } from "@/features/stores/repository";
import { createCategory } from "@/features/categories/repository";
import { createCoupon, type NewCoupon } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { addVerificationRecord, recordCouponVote } from "@/features/verification/repository";
import { loadStorePageData } from "@/features/store-page/queries";
import { loadRevealOffer } from "@/features/store-page/reveal";
import { productionStoreLinks, selectStorePageView } from "@/features/store-page/view";
import { resolveCouponOutbound, resolveDealOutbound, resolveStoreOutbound } from "@/features/outbound/service";
import { outboundResponse } from "@/features/outbound/handler";
import { handleCouponVote } from "@/features/verification/vote-api";
import { ANON_SESSION_COOKIE } from "@/lib/security/anonymous-session";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

const ctx = {} as {
  now: Date;
  storeId: ObjectId;
  storePublicId: string;
  otherStoreId: ObjectId;
  verifiedOffer: string;
  verifiedCouponId: ObjectId;
  unverifiedOffer: string;
  codelessOffer: string;
  expiredOffer: string;
  otherStoreOffer: string;
  dealId: string;
};

function coupon(storeId: ObjectId, extra: Partial<NewCoupon> = {}): NewCoupon {
  return {
    storeId,
    offerType: "percent",
    title: "TEST FIXTURE 20% off",
    discount: { unit: "percent", value: 20 },
    appliesTo: "storewide",
    stacking: "unknown",
    status: "published",
    source: "admin",
    ...extra,
  };
}

beforeAll(async () => {
  db = await freshTestDb();
  const now = new Date();
  ctx.now = now;
  const parent = await createCategory(db, { name: "Test Parent", slug: "test-parent", status: "published", order: 1 });
  const child = await createCategory(db, { name: "Test Child", slug: "test-child", status: "published", order: 1, parentId: parent._id });
  const s = await createStore(db, {
    name: "Test Store Alpha",
    slug: "test-alpha",
    websiteUrl: "https://test-alpha.example/",
    status: "published",
    categoryIds: [child._id],
    description: "TEST FIXTURE store description.",
  });
  ctx.storeId = s._id;
  ctx.storePublicId = s.publicId;
  const other = await createStore(db, { name: "Test Store Beta", slug: "test-beta", websiteUrl: "https://test-beta.example/", status: "published", categoryIds: [parent._id] });
  ctx.otherStoreId = other._id;
  await createStore(db, { name: "Test Store Draft", slug: "test-draft", websiteUrl: "https://test-draft.example/", status: "draft", categoryIds: [parent._id] });

  const v = await createCoupon(db, coupon(s._id, { code: "TESTCODE20", title: "TEST FIXTURE verified 20% off" }), new Date(now.getTime() - 3 * DAY));
  ctx.verifiedOffer = v.offerId;
  ctx.verifiedCouponId = v._id;
  await addVerificationRecord(db, { couponId: v._id, storeId: s._id, source: "admin", result: "success", evidenceStatus: "none", verifiedAt: new Date(now.getTime() - HOUR) }, now);
  const u = await createCoupon(db, coupon(s._id, { code: "TESTCODE10", title: "TEST FIXTURE unverified $10 off", offerType: "fixed", discount: { unit: "amount", amountMinor: 1000, currency: "USD" } }));
  ctx.unverifiedOffer = u.offerId;
  const c = await createCoupon(db, coupon(s._id, { title: "TEST FIXTURE sale", offerType: "sale", discount: undefined, destinationUrl: "https://test-alpha.example/sale" }));
  ctx.codelessOffer = c.offerId;
  const e = await createCoupon(db, coupon(s._id, { code: "TESTCODEOLD", title: "TEST FIXTURE expired", expiresAt: new Date(now.getTime() - DAY) }), new Date(now.getTime() - 10 * DAY));
  ctx.expiredOffer = e.offerId;
  await createCoupon(db, coupon(s._id, { code: "TESTCODEDRAFT", title: "TEST FIXTURE draft", status: "draft" }));
  const o = await createCoupon(db, coupon(other._id, { code: "TESTCODEBETA", title: "TEST FIXTURE beta offer" }));
  ctx.otherStoreOffer = o.offerId;
  const d = await createDeal(db, {
    storeId: s._id,
    slug: "test-alpha-deal",
    categoryIds: [],
    productName: "TEST FIXTURE product",
    title: "TEST FIXTURE deal",
    images: [],
    price: { originalMinor: 10000, saleMinor: 7500, currency: "USD" },
    destinationUrl: "https://test-alpha.example/product",
    labels: [],
    status: "published",
  });
  ctx.dealId = d.publicId;
});
afterAll(() => teardown(db));

describe("store page data", () => {
  it("loads only published, live records, never codes, with categories, history, feedback and related stores", async () => {
    await recordCouponVote(db, { couponId: ctx.verifiedCouponId, voterKey: `a:${"A".repeat(43)}`, vote: "worked" });
    const data = await loadStorePageData(db, "test-alpha", ctx.now);
    expect(data).not.toBeNull();
    expect(JSON.stringify(data)).not.toMatch(/TESTCODE/);
    expect(data!.categories).toEqual([{ name: "Test Child", slug: "test-child", parent: { name: "Test Parent", slug: "test-parent" } }]);
    expect(data!.offers.map((o) => o.title).sort()).toEqual(["TEST FIXTURE sale", "TEST FIXTURE unverified $10 off", "TEST FIXTURE verified 20% off"]);
    expect(data!.expired.map((o) => o.title)).toEqual(["TEST FIXTURE expired"]);
    const v = data!.offers.find((o) => o.offerId === ctx.verifiedOffer)!;
    expect(v).toMatchObject({ hasCode: true, votes: { worked: 1, failed: 0 }, verification: { status: "verified", successCount: 1 } });
    expect(v.history).toHaveLength(1);
    expect(data!.offers.find((o) => o.offerId === ctx.codelessOffer)!.hasCode).toBe(false);
    expect(data!.deals.map((d) => d.dealId)).toEqual([ctx.dealId]);
    expect(data!.activity).toEqual([expect.objectContaining({ offerId: ctx.verifiedOffer, source: "admin", result: "success" })]);
    // Related: the published store in the same category family (linked to the parent); never the draft or the store itself.
    expect(data!.related.map((r) => r.slug)).toEqual(["test-beta"]);

    const view = selectStorePageView(data!, { now: ctx.now, links: productionStoreLinks(data!.store) });
    expect(view.best?.offerId).toBe(ctx.verifiedOffer);
    expect(view.stats).toMatchObject({ active: 4, codes: 2, deals: 2, verified: 1, bestPercent: 20 });
    expect(view.best?.revealHref).toBe(`/store/test-alpha/?offer=${ctx.verifiedOffer}`);
    expect(view.best?.outHref).toBe(`/out/c/${ctx.verifiedOffer}/`);
    expect(view.visitHref).toBe(`/out/s/${ctx.storePublicId}/`);
  });

  it("returns null for unknown, unpublished or malformed slugs", async () => {
    expect(await loadStorePageData(db, "test-draft")).toBeNull();
    expect(await loadStorePageData(db, "no-such-store")).toBeNull();
    expect(await loadStorePageData(db, "../Bad Slug")).toBeNull();
  });
});

describe("reveal (?offer=)", () => {
  it("returns the code only for a live offer of this store", async () => {
    const r = await loadRevealOffer(db, "test-alpha", ctx.verifiedOffer, ctx.now);
    expect(r).toMatchObject({ code: "TESTCODE20", state: "verified", shopHref: `/out/c/${ctx.verifiedOffer}/` });
    expect(await loadRevealOffer(db, "test-alpha", ctx.codelessOffer, ctx.now)).not.toHaveProperty("code");
    // Another store's offer, an expired offer, malformed and unknown ids never resolve.
    expect(await loadRevealOffer(db, "test-alpha", ctx.otherStoreOffer, ctx.now)).toBeNull();
    expect(await loadRevealOffer(db, "test-alpha", ctx.expiredOffer, ctx.now)).toBeNull();
    expect(await loadRevealOffer(db, "test-alpha", "not-an-id", ctx.now)).toBeNull();
    expect(await loadRevealOffer(db, "test-alpha", "AAAAAAAAAAAA", ctx.now)).toBeNull();
    expect(await loadRevealOffer(db, "test-draft", ctx.verifiedOffer, ctx.now)).toBeNull();
  });
});

describe("outbound redirects", () => {
  it("resolves stored destinations only, in the approved order", async () => {
    const c = await resolveCouponOutbound(db, ctx.verifiedOffer, ctx.now);
    expect(c).toMatchObject({ ok: true, target: { url: "https://test-alpha.example/", type: "coupon_reveal", destinationKind: "store_url" } });
    const sale = await resolveCouponOutbound(db, ctx.codelessOffer, ctx.now);
    expect(sale).toMatchObject({ ok: true, target: { url: "https://test-alpha.example/sale", type: "deal_out", destinationKind: "offer_url" } });
    const d = await resolveDealOutbound(db, ctx.dealId, ctx.now);
    expect(d).toMatchObject({ ok: true, target: { url: "https://test-alpha.example/product", type: "deal_out", destinationKind: "deal_url" } });
    const s = await resolveStoreOutbound(db, ctx.storePublicId);
    expect(s).toMatchObject({ ok: true, target: { url: "https://test-alpha.example/", type: "store_visit", destinationKind: "store_url" } });
    // Expired offer: back to its store page. Unknown and malformed: not found.
    expect(await resolveCouponOutbound(db, ctx.expiredOffer, ctx.now)).toEqual({ ok: false });
    expect(await resolveCouponOutbound(db, "../../evil", ctx.now)).toEqual({ ok: false });
  });

  it("uses an active affiliate link only when it is scoped to this store and offer", async () => {
    const affiliate = col(db, "affiliate_links");
    const now = new Date();
    const own = new ObjectId();
    const foreign = new ObjectId();
    await affiliate.insertMany([
      { _id: own, storeId: ctx.storeId, couponId: ctx.verifiedCouponId, network: "TEST FIXTURE network", url: "https://aff.test-network.example/alpha", active: true, createdAt: now, updatedAt: now },
      { _id: foreign, storeId: ctx.otherStoreId, network: "TEST FIXTURE network", url: "https://aff.test-network.example/beta", active: true, createdAt: now, updatedAt: now },
    ]);
    await col(db, "coupons").updateOne({ _id: ctx.verifiedCouponId }, { $set: { affiliateLinkId: own } });
    await col(db, "stores").updateOne({ _id: ctx.storeId }, { $set: { affiliateLinkId: foreign } });
    try {
      const c = await resolveCouponOutbound(db, ctx.verifiedOffer, ctx.now);
      expect(c).toMatchObject({ ok: true, target: { url: "https://aff.test-network.example/alpha", destinationKind: "offer_affiliate", affiliateLinkId: own } });
      // The store points at another store's link: ignored, so Visit Store uses the website.
      expect(await resolveStoreOutbound(db, ctx.storePublicId)).toMatchObject({ ok: true, target: { destinationKind: "store_url" } });
      await affiliate.updateOne({ _id: own }, { $set: { active: false } });
      expect(await resolveCouponOutbound(db, ctx.verifiedOffer, ctx.now)).toMatchObject({ ok: true, target: { destinationKind: "store_url" } });
    } finally {
      await col(db, "coupons").updateOne({ _id: ctx.verifiedCouponId }, { $unset: { affiliateLinkId: "" } });
      await col(db, "stores").updateOne({ _id: ctx.storeId }, { $unset: { affiliateLinkId: "" } });
      await affiliate.deleteMany({ _id: { $in: [own, foreign] } });
    }
  });

  it("redirects with 302, records one privacy-preserving click, and skips bots, prefetches and HEAD", async () => {
    await col(db, "click_events").deleteMany({});
    const tasks: Promise<void>[] = [];
    const schedule = (t: () => Promise<void>) => void tasks.push(t());
    const req = (headers: Record<string, string>, method = "GET") => new Request(`http://localhost/out/c/${ctx.verifiedOffer}/`, { method, headers });
    const resolve = (d: Db) => resolveCouponOutbound(d, ctx.verifiedOffer);

    const res = await outboundResponse(db, req({ "user-agent": UA, cookie: `${ANON_SESSION_COOKIE}=${"b".repeat(43)}`, "x-forwarded-for": "203.0.113.9" }), resolve, schedule);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://test-alpha.example/");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    await outboundResponse(db, req({ "user-agent": "Googlebot/2.1" }), resolve, schedule);
    await outboundResponse(db, req({ "user-agent": UA, "sec-purpose": "prefetch" }), resolve, schedule);
    expect((await outboundResponse(db, req({ "user-agent": UA }, "HEAD"), resolve, schedule)).status).toBe(302);
    await Promise.all(tasks);

    const clicks = await col(db, "click_events").find().toArray();
    expect(clicks).toHaveLength(1);
    expect(Object.keys(clicks[0]).sort()).toEqual(["_id", "couponId", "createdAt", "dedupeKey", "destinationKind", "storeId", "type"]);
    expect(clicks[0]).toMatchObject({ type: "coupon_reveal", destinationKind: "store_url" });
    expect(clicks[0].dedupeKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(clicks[0])).not.toMatch(/203\.0\.113|Mozilla|bbbbbbbb/);
    // A click is never a redemption or a verification.
    expect(await col(db, "coupon_verifications").countDocuments({ couponId: ctx.verifiedCouponId })).toBe(1);
  });

  it("sends a gone offer to its store page and an unknown one to a 404 page", async () => {
    const schedule = () => undefined;
    const ended = await outboundResponse(db, new Request("http://localhost/out/c/x/"), async () => ({ ok: false, storeSlug: "test-alpha" }), schedule);
    expect(ended.status).toBe(302);
    expect(ended.headers.get("location")).toBe("/store/test-alpha/");
    const unknown = await outboundResponse(db, new Request("http://localhost/out/c/x/"), (d) => resolveCouponOutbound(d, "AAAAAAAAAAAA"), schedule);
    expect(unknown.status).toBe(404);
    expect(await unknown.text()).toContain("noindex");
  });
});

describe("coupon feedback API", () => {
  const vote = (body: string, headers: Record<string, string> = {}) =>
    new Request(`http://localhost:3001/api/offers/${ctx.unverifiedOffer}/vote/`, {
      method: "POST",
      headers: { origin: "http://localhost:3001", "content-type": "application/json", ...headers },
      body,
    });

  it("rejects cross-site, malformed and non-code requests", async () => {
    expect((await handleCouponVote(db, vote('{"vote":"worked"}', { origin: "https://evil.example" }), ctx.unverifiedOffer)).status).toBe(403);
    const noOrigin = new Request("http://localhost:3001/api/x/", { method: "POST", headers: { "content-type": "application/json" }, body: '{"vote":"worked"}' });
    expect((await handleCouponVote(db, noOrigin, ctx.unverifiedOffer)).status).toBe(403);
    expect((await handleCouponVote(db, vote('{"vote":"worked"}', { "content-type": "text/plain" }), ctx.unverifiedOffer)).status).toBe(415);
    expect((await handleCouponVote(db, vote('{"vote":"maybe"}'), ctx.unverifiedOffer)).status).toBe(400);
    expect((await handleCouponVote(db, vote('{"vote":"worked","extra":1}'), ctx.unverifiedOffer)).status).toBe(400);
    expect((await handleCouponVote(db, vote("x".repeat(300)), ctx.unverifiedOffer)).status).toBe(413);
    expect((await handleCouponVote(db, vote('{"vote":"worked"}'), ctx.codelessOffer)).status).toBe(404);
    expect((await handleCouponVote(db, vote('{"vote":"worked"}'), ctx.expiredOffer)).status).toBe(404);
    expect((await handleCouponVote(db, vote('{"vote":"worked"}'), "bad")).status).toBe(404);
  });

  it("issues an anonymous cookie, keeps one vote per visitor, and never changes verification", async () => {
    const first = await handleCouponVote(db, vote('{"vote":"worked"}'), ctx.unverifiedOffer);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, vote: "worked", outcome: "created" });
    const cookie = first.headers.get("set-cookie")!;
    expect(cookie).toMatch(new RegExp(`^${ANON_SESSION_COOKIE}=[A-Za-z0-9_-]{43}; Path=/; Max-Age=\\d+; HttpOnly; SameSite=Lax`));
    const sid = cookie.split(";")[0];

    const again = await handleCouponVote(db, vote('{"vote":"failed"}', { cookie: sid }), ctx.unverifiedOffer);
    expect(await again.json()).toEqual({ ok: true, vote: "failed", outcome: "changed" });
    expect(again.headers.get("set-cookie")).toBeNull();
    const coupon = await col(db, "coupons").findOne({ offerId: ctx.unverifiedOffer });
    const votes = await col(db, "coupon_votes").find({ couponId: coupon!._id }).toArray();
    expect(votes).toHaveLength(1);
    expect(votes[0].voterKey).toMatch(/^a:[A-Za-z0-9_-]{43}$/);
    expect(votes[0].voterKey).not.toContain(sid.split("=")[1]);
    expect(coupon!.verification.status).toBe("unverified");
  });

  it("rate-limits one session with 429 and Retry-After", async () => {
    const sid = `${ANON_SESSION_COOKIE}=${"r".repeat(43)}`;
    // One fixed time for all requests, so a slow remote database cannot carry the loop across a window boundary.
    const at = new Date();
    let last: Response | undefined;
    for (let i = 0; i < 11; i++) last = await handleCouponVote(db, vote(`{"vote":"${i % 2 ? "worked" : "failed"}"}`, { cookie: sid }), ctx.unverifiedOffer, at);
    expect(last!.status).toBe(429);
    expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
