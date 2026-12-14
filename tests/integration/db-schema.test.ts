import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId, type Db } from "mongodb";
import { getDb, getMongoClient } from "@/lib/db/client";
import { COLLECTION_NAMES } from "@/lib/db/collections";
import { initDatabase, verifyDatabase } from "@/lib/db/init";
import { indexDefinitions } from "@/lib/db/indexes";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import { dropTestCollections, isValidationError, teardown } from "./helpers";

let db: Db;

beforeAll(async () => {
  db = await getDb();
  await dropTestCollections(db);
});
afterAll(() => teardown(db));

describe("MongoDB connection", () => {
  it("connects to the isolated test database and answers ping", async () => {
    expect(db.databaseName).toMatch(/_test$/);
    const res = await db.command({ ping: 1 });
    expect(res.ok).toBe(1);
  });

  it("reuses one client across calls", async () => {
    const [a, b] = await Promise.all([getMongoClient(), getMongoClient()]);
    expect(a).toBe(b);
  });
});

/**
 * Block-specific timeout (D-050). Every test here is a chain of sequential schema
 * operations (create, collMod, createIndex, listIndexes, verify) against the remote
 * database, each about one round trip. initDatabase on an empty database is ~80 of
 * them (12 s measured), and the TTL-drift test already took 25-30 s in owner runs, at
 * the 30 s project default. The project default stays 30 s for everything else.
 */
describe("initDatabase", { timeout: 120_000 }, () => {
  it("creates every collection, validator and index on an empty database", async () => {
    const report = await initDatabase(db, { clickRetentionDays: 90 });
    expect(report.ok, JSON.stringify(report.collections.filter((c) => c.errors.length || c.indexErrors.length))).toBe(true);
    expect(report.collections.map((c) => c.collection)).toEqual(COLLECTION_NAMES.map(() => "created"));
    expect(report.settings).toBe("inserted");
  });

  it("is idempotent: a second run changes nothing", async () => {
    const report = await initDatabase(db, { clickRetentionDays: 90 });
    expect(report.ok).toBe(true);
    for (const c of report.collections) {
      expect(c.collection, c.name).toBe("exists");
      expect(c.validator, c.name).toBe("unchanged");
      expect(c.indexesCreated, c.name).toEqual([]);
    }
    expect(report.settings).toBe("exists");
  });

  it("verifyDatabase reports an exact match", async () => {
    const report = await verifyDatabase(db, { clickRetentionDays: 90 });
    const problems = report.collections.filter(
      (c) => !c.exists || !c.validatorMatches || c.missingIndexes.length || c.mismatchedIndexes.length || c.unexpectedIndexes.length,
    );
    expect(problems).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("every defined index exists with the right unique/TTL/partial options", async () => {
    const defs = indexDefinitions({ clickRetentionDays: 90 });
    for (const name of COLLECTION_NAMES) {
      const live = new Map((await db.collection(name).listIndexes().toArray()).map((i) => [i.name, i]));
      for (const spec of defs[name]) {
        const l = live.get(spec.name);
        expect(l, `${name}.${spec.name}`).toBeDefined();
        expect(Boolean(l!.unique), `${name}.${spec.name} unique`).toBe(Boolean(spec.unique));
        expect(l!.expireAfterSeconds, `${name}.${spec.name} ttl`).toBe(spec.expireAfterSeconds);
      }
    }
  });

  it("applies a changed click-retention TTL in place, and verify detects drift first", async () => {
    const drift = await verifyDatabase(db, { clickRetentionDays: 30 });
    expect(drift.collections.find((c) => c.name === "click_events")!.mismatchedIndexes).toContain("retention_ttl");
    const report = await initDatabase(db, { clickRetentionDays: 30 });
    expect(report.ok).toBe(true);
    expect((await verifyDatabase(db, { clickRetentionDays: 30 })).ok).toBe(true);
    await initDatabase(db, { clickRetentionDays: 90 }); // restore
  });

  it("restores a validator that was changed out-of-band", async () => {
    await db.command({ collMod: "redirects", validator: {}, validationLevel: "off" });
    expect((await verifyDatabase(db, { clickRetentionDays: 90 })).ok).toBe(false);
    const report = await initDatabase(db, { clickRetentionDays: 90 });
    expect(report.collections.find((c) => c.name === "redirects")!.validator).toBe("updated");
    expect((await verifyDatabase(db, { clickRetentionDays: 90 })).ok).toBe(true);
  });

  it("seeds only configuration (verification thresholds), never content", async () => {
    const settings = await db.collection("settings").findOne({ _id: "verification_rules" as never });
    expect(settings?.value).toEqual(DEFAULT_VERIFICATION_RULES);
    for (const name of ["stores", "categories", "coupons", "deals", "reviews", "coupon_verifications", "coupon_votes", "click_events"]) {
      expect(await db.collection(name).countDocuments(), name).toBe(0);
    }
  });
});

describe("collection validators reject invalid documents (direct writes bypassing Zod)", () => {
  const now = new Date();
  const cases: Array<[string, Record<string, unknown>]> = [
    ["stores", { name: "No slug", createdAt: now }],
    ["stores", { publicId: "Abc123Def456", name: "X", slug: "Bad Slug", websiteUrl: "https://x.com", categoryIds: [], aliases: [], searchKeys: [], directoryBucket: "x", status: "published", featuredOnHome: false, stats: { activeCoupons: 0, verifiedCoupons: 0, activeDeals: 0, ratingCount: 0 }, createdAt: now, updatedAt: now }],
    ["stores", { publicId: "Abc123Def456", name: "X", slug: "x", websiteUrl: "javascript:alert(1)", categoryIds: [], aliases: [], searchKeys: [], directoryBucket: "x", status: "published", featuredOnHome: false, stats: { activeCoupons: 0, verifiedCoupons: 0, activeDeals: 0, ratingCount: 0 }, createdAt: now, updatedAt: now }],
    ["coupons", { offerId: "Abc123Def456", storeId: new ObjectId(), offerType: "percent", title: "x".repeat(101), appliesTo: "storewide", stacking: "unknown", status: "published", verification: { status: "unverified", successCount: 0, failureCount: 0 }, featured: false, staffPick: false, source: "admin", createdAt: now, updatedAt: now }],
    ["coupons", { offerId: "Abc123Def456", storeId: new ObjectId(), offerType: "percent", title: "ok", appliesTo: "storewide", stacking: "unknown", status: "live", verification: { status: "unverified", successCount: 0, failureCount: 0 }, featured: false, staffPick: false, source: "admin", createdAt: now, updatedAt: now }],
    ["coupons", { offerId: "Abc123Def456", storeId: new ObjectId(), offerType: "percent", title: "ok", appliesTo: "storewide", stacking: "unknown", status: "published", verification: { status: "probably_works", successCount: 0, failureCount: 0 }, featured: false, staffPick: false, source: "admin", createdAt: now, updatedAt: now }],
    ["reviews", { storeId: new ObjectId(), userId: "u1", rating: 6, title: "t", body: "b", status: "approved", reportCount: 0, createdAt: now, updatedAt: now }],
    ["coupon_verifications", { couponId: new ObjectId(), storeId: new ObjectId(), source: "automated", result: "success", evidenceStatus: "none", verifiedAt: now, createdAt: now }],
    ["coupon_votes", { couponId: new ObjectId(), voterKey: "203.0.113.9", vote: "worked", flagged: false, createdAt: now, updatedAt: now }],
    ["click_events", { type: "coupon_reveal", storeId: new ObjectId(), destinationKind: "store_url", createdAt: now, ip: "203.0.113.9" }],
    ["click_events", { type: "redemption", storeId: new ObjectId(), destinationKind: "store_url", createdAt: now }],
    ["redirects", { fromPath: "/a/", toPath: "https://evil.example/", statusCode: 301, active: true, createdAt: now, updatedAt: now }],
    ["settings", { _id: "Bad Key!", value: {}, createdAt: now, updatedAt: now }],
  ];

  it.each(cases.map(([c, d], i) => [i, c, d] as const))("case %i: %s", async (_i, collection, doc) => {
    let error: unknown;
    try {
      await db.collection(collection).insertOne(doc as never);
    } catch (e) {
      error = e;
    }
    expect(isValidationError(error), String(error)).toBe(true);
  });
});
