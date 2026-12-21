/**
 * Report and rollup benchmark on an ISOLATED test database (Phase 9, D-082).
 *
 *   npm run bench:analytics                       seed, measure, then drop everything
 *   options: --clicks 300000 --stores 500 --coupons 5000 --votes 20000 --checks 5000 --runs 3
 *
 * Safety (same rules as bench:home):
 * - The database is BENCH_DB (default "worthacent_bench_test"). The script
 *   refuses any name that does not end in "_test" or equals the configured dev database.
 * - Every record is labelled "BENCH FIXTURE" and uses ".example" domains. The
 *   whole database is dropped at the end, also after an error.
 * - Nothing is written to the development or production database.
 *
 * Measures: wall time (median of N runs) of every report query and of the
 * daily rollup, and the index each main aggregation uses (explain).
 */
import { ObjectId, MongoClient, type Db, type Document } from "mongodb";
import { fail, loadEnv, parseArgs } from "./lib/cli";
import { col } from "@/lib/db/collections";
import { initDatabase } from "@/lib/db/init";
import { generatePublicId } from "@/lib/ids";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import { catalogReport, clickReport, historyReport, verificationReport } from "@/features/analytics/reports";
import { reportWindow } from "@/features/analytics/days";
import { rollupDailyStatistics } from "@/features/analytics/rollup";

const DAY = 86_400_000;

function guardDbName(name: string, devDb: string | undefined) {
  if (!/_test$/.test(name) || name === devDb) {
    throw new Error(`Refusing to use database "${name}": the benchmark only runs on a separate *_test database.`);
  }
}

/** Small deterministic PRNG, so every run seeds the same data. */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insertInBatches(db: Db, name: string, docs: Document[]) {
  for (let i = 0; i < docs.length; i += 10_000) await db.collection(name).insertMany(docs.slice(i, i + 10_000), { ordered: false });
}

async function seed(db: Db, n: { clicks: number; stores: number; coupons: number; votes: number; checks: number }, now: Date) {
  const rnd = prng(9);
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const stores = Array.from({ length: n.stores }, (_, i) => ({
    _id: new ObjectId(),
    publicId: generatePublicId(),
    slug: `bench-fixture-store-${i}`,
    name: `BENCH FIXTURE Store ${i}`,
    websiteUrl: `https://www.bench-${i}.example/`,
    status: "published",
  }));
  // Minimal documents straight into the collections: the validators would refuse
  // a partial store, so the store, coupon and deal collections are seeded with
  // validation bypassed. Only this throw-away database is touched.
  const raw = (name: string, docs: Document[]) => db.collection(name).insertMany(docs, { ordered: false, bypassDocumentValidation: true });
  await raw("stores", stores);
  const coupons = Array.from({ length: n.coupons }, (_, i) => {
    const created = new Date(now.getTime() - Math.floor(rnd() * 330) * DAY);
    const exp = rnd() < 0.3 ? new Date(now.getTime() + Math.floor(rnd() * 60 - 20) * DAY) : undefined;
    return {
      _id: new ObjectId(),
      offerId: generatePublicId(),
      storeId: pick(stores)._id,
      title: `BENCH FIXTURE coupon ${i}`,
      status: "published",
      discount: rnd() < 0.7 ? { unit: "percent", value: 5 + Math.floor(rnd() * 50) } : { unit: "amount", amountMinor: 500, currency: "USD" },
      verification: { status: "unverified", successCount: 0, failureCount: 0 },
      createdAt: created,
      updatedAt: created,
      ...(exp ? { expiresAt: exp } : {}),
    };
  });
  for (let i = 0; i < coupons.length; i += 5000) await raw("coupons", coupons.slice(i, i + 5000));
  const deals = Array.from({ length: Math.floor(n.coupons / 5) }, (_, i) => ({
    _id: new ObjectId(),
    publicId: generatePublicId(),
    slug: `bench-fixture-deal-${i}`,
    storeId: pick(stores)._id,
    title: `BENCH FIXTURE deal ${i}`,
    status: "published",
    createdAt: now,
    ...(rnd() < 0.5 ? { expiresAt: new Date(now.getTime() + Math.floor(rnd() * 60 - 20) * DAY) } : {}),
  }));
  await raw("deals", deals);
  const types = ["coupon_reveal", "deal_out", "store_visit"] as const;
  const clicks = Array.from({ length: n.clicks }, () => {
    const t = pick([...types]);
    const c = pick(coupons);
    const at = new Date(now.getTime() - Math.floor(rnd() * 89 * DAY));
    return {
      _id: new ObjectId(),
      type: t,
      storeId: c.storeId,
      ...(t === "coupon_reveal" ? { couponId: c._id } : t === "deal_out" ? { dealId: pick(deals)._id } : {}),
      destinationKind: rnd() < 0.2 ? "store_affiliate" : t === "deal_out" ? "deal_url" : "store_url",
      dedupeKey: `bench${String(Math.floor(rnd() * 20_000)).padStart(38, "0")}`,
      createdAt: at,
    };
  });
  await insertInBatches(db, "click_events", clicks);
  await insertInBatches(
    db,
    "coupon_votes",
    Array.from({ length: n.votes }, (_, i) => ({
      _id: new ObjectId(),
      couponId: pick(coupons)._id,
      voterKey: `a:${String(i).padStart(43, "0")}`,
      vote: rnd() < 0.7 ? "worked" : "failed",
      flagged: rnd() < 0.02,
      createdAt: new Date(now.getTime() - Math.floor(rnd() * 89) * DAY),
      updatedAt: new Date(now.getTime() - Math.floor(rnd() * 89) * DAY),
    })),
  );
  await insertInBatches(
    db,
    "coupon_verifications",
    Array.from({ length: n.checks }, () => {
      const c = pick(coupons);
      const at = new Date(now.getTime() - Math.floor(rnd() * 84) * DAY);
      return { _id: new ObjectId(), couponId: c._id, storeId: c.storeId, source: rnd() < 0.8 ? "admin" : "merchant", result: rnd() < 0.8 ? "success" : "failure", evidenceStatus: "none", verifiedAt: at, details: "BENCH FIXTURE", createdAt: at };
    }),
  );
}

async function time<T>(runs: number, fn: () => Promise<T>): Promise<{ median: number; result: T }> {
  const ms: number[] = [];
  let result!: T;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    result = await fn();
    ms.push(performance.now() - t);
  }
  ms.sort((a, b) => a - b);
  return { median: Math.round(ms[Math.floor(ms.length / 2)]!), result };
}

function planStages(explain: Document): string {
  const out = new Set<string>();
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    if (typeof o.stage === "string") out.add(o.indexName ? `${o.stage}(${String(o.indexName)})` : o.stage);
    for (const v of Object.values(o)) walk(v);
  };
  walk(explain);
  return [...out].filter((s) => /IXSCAN|COLLSCAN|FETCH|COUNT_SCAN/.test(s)).join(", ");
}

async function main() {
  const { values } = parseArgs(process.argv.slice(2), { values: ["clicks", "stores", "coupons", "votes", "checks", "runs"], flags: [] });
  loadEnv();
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  const dbName = process.env.BENCH_DB || "worthacent_bench_test";
  guardDbName(dbName, process.env.MONGODB_DB);
  const num = (k: string, d: number) => (values[k] ? Math.max(1, Math.trunc(Number(values[k]))) : d);
  const n = { clicks: num("clicks", 300_000), stores: num("stores", 500), coupons: num("coupons", 5000), votes: num("votes", 20_000), checks: num("checks", 5000) };
  const runs = num("runs", 3);
  const client = new MongoClient(uri, { appName: "worthacent-bench", ignoreUndefined: true, serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  const db = client.db(dbName);
  guardDbName(db.databaseName, process.env.MONGODB_DB);
  try {
    await db.dropDatabase();
    await initDatabase(db, { clickRetentionDays: 90 });
    const now = new Date();
    const t0 = performance.now();
    await seed(db, n, now);
    console.log(`Seeded ${db.databaseName} (BENCH FIXTURE): ${JSON.stringify(n)} in ${Math.round((performance.now() - t0) / 1000)} s`);

    for (const period of [7, 30, 90]) {
      const w = reportWindow(period, 90, now);
      const r = await time(runs, () => clickReport(db, w));
      console.log(`clickReport ${String(period).padStart(2)} days: ${r.median} ms (${r.result.total} clicks)`);
    }
    const v = await time(runs, () => verificationReport(db, DEFAULT_VERIFICATION_RULES, { weeks: 12, feedbackSince: new Date(now.getTime() - 30 * DAY), now }));
    console.log(`verificationReport: ${v.median} ms (${v.result.totalRecords} checks, ${v.result.live.total} live coupons)`);
    const c = await time(runs, () => catalogReport(db, now));
    console.log(`catalogReport: ${c.median} ms (${c.result.expiringSoonTotal} ending soon, ${c.result.discounts.percentSample} percent-off)`);
    const roll = await time(1, () => rollupDailyStatistics(db, { retentionDays: 90, now }));
    console.log(`rollupDailyStatistics (first run, 89 days): ${roll.median} ms, ${roll.result.rows} rows`);
    const roll2 = await time(1, () => rollupDailyStatistics(db, { retentionDays: 90, now, maxDays: 2 }));
    console.log(`rollupDailyStatistics (daily run, 2 days): ${roll2.median} ms, ${roll2.result.rows} rows`);
    const h = await time(runs, () => historyReport(db, true));
    console.log(`historyReport: ${h.median} ms (${h.result.months.length} months)`);

    const since = reportWindow(90, 90, now).since;
    const explainClicks = await col(db, "click_events").aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: "$storeId", n: { $sum: 1 } } }], { hint: "retention_ttl" }).explain("executionStats");
    console.log(`plan click aggregation: ${planStages(explainClicks)}`);
    const explainChecks = await col(db, "coupon_verifications").aggregate([{ $match: { verifiedAt: { $gte: since } } }, { $count: "n" }], { hint: "live_feed" }).explain("executionStats");
    console.log(`plan weekly checks: ${planStages(explainChecks)}`);
    const explainHistory = await col(db, "daily_statistics").find({ metric: "clicks.coupon_reveal", storeId: { $exists: false } }).explain("executionStats");
    console.log(`plan history: ${planStages(explainHistory)}`);
  } finally {
    await db.dropDatabase();
    console.log(`Dropped ${db.databaseName}.`);
    await client.close();
  }
}

main().catch(fail);
