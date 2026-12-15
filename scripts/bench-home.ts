/**
 * Homepage query benchmark on an ISOLATED test database (owner, Phase 3 review §9).
 *
 *   npm run bench:home                          seed, measure, then drop everything
 *   npm run bench:home -- --keep                keep the data (for a `next start` run against it)
 *   npm run bench:home -- --measure-only        measure existing bench data, then drop
 *   npm run bench:home -- --drop                drop the bench collections only
 *   options: --stores 2000 --coupons 10 (average per store) --deals 3000 --runs 5
 *
 * Safety:
 * - The database is BENCH_DB (default "worthacent_bench_test"). The script
 *   refuses any name that does not end in "_test" or equals the configured dev database.
 * - Every record is labelled "BENCH FIXTURE" and uses ".example" domains.
 * - Nothing is written to the development or production database.
 *
 * Measures: loadHomeData() wall time (median of N runs), every database command
 * it sends (command monitoring), the index each main query uses (explain
 * executionStats), and the size of the data the page renders.
 */
import { ObjectId, MongoClient, type Db, type Document } from "mongodb";
import { fail, loadEnv, parseArgs } from "./lib/cli";
import { COLLECTION_NAMES, col } from "@/lib/db/collections";
import { initDatabase } from "@/lib/db/init";
import { generatePublicId } from "@/lib/ids";
import { buildStoreSearchKeys, directoryBucket, normalizeCouponCode } from "@/lib/text";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import { computeDiscountPercent } from "@/features/deals/model";
import { loadHomeData } from "@/features/home/queries";
import { selectHomeView } from "@/features/home/view";

const DAY = 86_400_000;

function guardDbName(name: string, devDb: string | undefined) {
  if (!/_test$/.test(name) || name === devDb) {
    throw new Error(`Refusing to use database "${name}": the benchmark only runs on a separate *_test database.`);
  }
}

/** Small deterministic PRNG, so every run seeds the same data. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insertBatched(db: Db, name: string, docs: Document[]) {
  for (let i = 0; i < docs.length; i += 1000) await db.collection(name).insertMany(docs.slice(i, i + 1000), { ordered: false });
}

async function seed(db: Db, opts: { stores: number; couponsPerStore: number; deals: number }) {
  const r = rng(42);
  const now = new Date();
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;

  // Categories: 8 top-level, 2 children each.
  const categories: Document[] = [];
  const catIds: ObjectId[] = [];
  for (let i = 0; i < 8; i++) {
    const top = new ObjectId();
    catIds.push(top);
    categories.push({ _id: top, name: `BENCH FIXTURE Category ${i + 1}`, slug: `bench-category-${i + 1}`, order: i, status: "published", createdAt: now, updatedAt: now });
    for (let j = 0; j < 2; j++) {
      const child = new ObjectId();
      catIds.push(child);
      categories.push({ _id: child, parentId: top, name: `BENCH FIXTURE Subcategory ${i + 1}.${j + 1}`, slug: `bench-sub-${i + 1}-${j + 1}`, order: j, status: "published", createdAt: now, updatedAt: now });
    }
  }
  await insertBatched(db, "categories", categories);

  const stores: Document[] = [];
  const coupons: Document[] = [];
  const verifications: Document[] = [];
  const offerTypes = ["percent", "percent", "fixed", "free_shipping", "bogo", "sale", "other"] as const;
  for (let i = 0; i < opts.stores; i++) {
    const _id = new ObjectId();
    const name = `BENCH FIXTURE Store ${i + 1}`;
    const domain = `bench-${i + 1}.example`;
    const published = r() > 0.05;
    let active = 0;
    let verified = 0;
    let lastVerifiedAt: Date | undefined;
    const n = Math.floor(r() * opts.couponsPerStore * 2);
    for (let k = 0; k < n; k++) {
      const cid = new ObjectId();
      const offerType = pick(offerTypes);
      const expired = r() < 0.1;
      const draft = r() < 0.05;
      const roll = r();
      const status = roll < 0.3 ? "verified" : roll < 0.35 ? "failed" : "unverified";
      const lastSuccessAt = status === "verified" ? ago(r() * 60 * DAY) : undefined;
      const lastFailureAt = status === "failed" ? ago(r() * 30 * DAY) : undefined;
      const hasCode = r() < 0.7;
      const code = `BENCH${i}X${k}`;
      const createdAt = ago(r() * 90 * DAY);
      coupons.push({
        _id: cid,
        offerId: generatePublicId(),
        storeId: _id,
        ...(hasCode ? { code, codeNormalized: normalizeCouponCode(code) } : {}),
        offerType,
        title: `BENCH FIXTURE offer ${k + 1}`,
        ...(offerType === "percent" ? { discount: { unit: "percent", value: 5 + Math.floor(r() * 50) } } : {}),
        ...(offerType === "fixed" ? { discount: { unit: "amount", amountMinor: 500 + Math.floor(r() * 5000), currency: "USD" } } : {}),
        appliesTo: pick(["storewide", "specific", "unknown"] as const),
        stacking: "unknown",
        ...(expired ? { expiresAt: ago(r() * 10 * DAY + 1000) } : r() < 0.5 ? { expiresAt: new Date(now.getTime() + (1 + r() * 60) * DAY) } : {}),
        status: draft ? "draft" : "published",
        verification: {
          status,
          successCount: status === "verified" ? 1 : 0,
          failureCount: status === "failed" ? 1 : 0,
          ...(lastSuccessAt ? { lastVerifiedAt: lastSuccessAt, lastSuccessAt } : {}),
          ...(lastFailureAt ? { lastVerifiedAt: lastFailureAt, lastFailureAt } : {}),
        },
        featured: r() < 0.05,
        staffPick: r() < 0.03,
        source: "import",
        createdAt,
        updatedAt: createdAt,
      });
      if (lastSuccessAt || lastFailureAt) {
        verifications.push({ _id: new ObjectId(), couponId: cid, storeId: _id, source: "admin", result: lastSuccessAt ? "success" : "failure", evidenceStatus: "none", verifiedAt: lastSuccessAt ?? lastFailureAt, createdAt: lastSuccessAt ?? lastFailureAt });
      }
      if (!expired && !draft) {
        active++;
        if (lastSuccessAt && now.getTime() - lastSuccessAt.getTime() <= 30 * DAY) {
          verified++;
          if (!lastVerifiedAt || lastSuccessAt > lastVerifiedAt) lastVerifiedAt = lastSuccessAt;
        }
      }
    }
    stores.push({
      _id,
      publicId: generatePublicId(),
      name,
      slug: `bench-store-${i + 1}`,
      domain,
      websiteUrl: `https://${domain}/`,
      categoryIds: [pick(catIds)],
      aliases: [],
      searchKeys: buildStoreSearchKeys(name, [], domain),
      directoryBucket: directoryBucket(name),
      status: published ? "published" : "draft",
      featuredOnHome: i < 6,
      ...(i < 6 ? { featuredOrder: i } : {}),
      stats: { activeCoupons: active, verifiedCoupons: verified, activeDeals: 0, ratingCount: 0, ...(lastVerifiedAt ? { lastVerifiedAt } : {}), computedAt: now },
      createdAt: now,
      updatedAt: now,
    });
  }
  await insertBatched(db, "stores", stores);
  await insertBatched(db, "coupons", coupons);
  await insertBatched(db, "coupon_verifications", verifications);

  const votes: Document[] = [];
  for (let i = 0; i < Math.min(5000, coupons.length); i++) {
    const c = pick(coupons);
    const at = ago(r() * 40 * DAY);
    votes.push({ _id: new ObjectId(), couponId: c._id, voterKey: `u:bench${i}`, vote: r() < 0.7 ? "worked" : "failed", flagged: r() < 0.05, createdAt: at, updatedAt: at });
  }
  await insertBatched(db, "coupon_votes", votes);

  const deals: Document[] = [];
  for (let i = 0; i < opts.deals; i++) {
    const s = pick(stores);
    const original = 1000 + Math.floor(r() * 30000);
    const sale = Math.floor(original * (0.4 + r() * 0.55));
    const pct = computeDiscountPercent(original, sale);
    const createdAt = ago(r() * 60 * DAY);
    deals.push({
      _id: new ObjectId(),
      publicId: generatePublicId(),
      slug: `bench-deal-${i + 1}`,
      storeId: s._id,
      categoryIds: s.categoryIds,
      productName: `BENCH FIXTURE product ${i + 1}`,
      title: `BENCH FIXTURE deal ${i + 1}`,
      images: [],
      price: { originalMinor: original, saleMinor: sale, currency: "USD" },
      ...(pct !== undefined ? { discountPercent: pct } : {}),
      destinationUrl: `https://${s.domain}/p/${i + 1}`,
      labels: [],
      ...(r() < 0.1 ? { expiresAt: ago(DAY) } : {}),
      status: r() < 0.95 ? "published" : "draft",
      featured: r() < 0.2,
      createdAt,
      updatedAt: createdAt,
    });
  }
  await insertBatched(db, "deals", deals);

  const clicks: Document[] = [];
  const clicked = deals.slice(0, 200);
  for (let i = 0; i < 2000; i++) {
    const d = pick(clicked);
    clicks.push({ _id: new ObjectId(), type: "deal_out", storeId: d.storeId, dealId: d._id, destinationKind: "deal_url", createdAt: ago(r() * 7 * DAY) });
  }
  await insertBatched(db, "click_events", clicks);

  const reviews: Document[] = [];
  for (let i = 0; i < 500; i++) {
    const at = ago(r() * 60 * DAY);
    reviews.push({ _id: new ObjectId(), storeId: pick(stores)._id, userId: `bench-user-${i}`, rating: 1 + Math.floor(r() * 5), title: "BENCH FIXTURE review", body: "BENCH FIXTURE review body.", status: "approved", reportCount: 0, createdAt: at, updatedAt: at });
  }
  await insertBatched(db, "reviews", reviews);

  return { categories: categories.length, stores: stores.length, coupons: coupons.length, verifications: verifications.length, votes: votes.length, deals: deals.length, clicks: clicks.length, reviews: reviews.length };
}

/** explain("executionStats") summary: winning stages, keys and documents examined. */
function summarize(explain: Document): Document {
  const stats = explain.executionStats ?? explain.stages?.[0]?.$cursor?.executionStats ?? explain.shards ?? {};
  const plan = explain.queryPlanner?.winningPlan ?? explain.stages?.[0]?.$cursor?.queryPlanner?.winningPlan ?? {};
  const stages: string[] = [];
  const walk = (p: Document | undefined) => {
    if (!p) return;
    const stage = p.stage ?? p.queryPlan?.stage;
    if (stage) stages.push(p.indexName ? `${stage}(${p.indexName})` : stage);
    walk(p.inputStage ?? p.queryPlan?.inputStage);
    for (const s of p.inputStages ?? []) walk(s);
  };
  walk(plan.queryPlan ?? plan);
  return { plan: stages.join(" <- "), nReturned: stats.nReturned, keysExamined: stats.totalKeysExamined, docsExamined: stats.totalDocsExamined, ms: stats.executionTimeMillis };
}

async function explainAll(db: Db, now: Date) {
  const freshSince = new Date(now.getTime() - 30 * DAY);
  const out: Record<string, Document> = {};
  const storesC = col(db, "stores");
  const couponsC = col(db, "coupons");
  const dealsC = col(db, "deals");
  out["stores: featured"] = summarize(await storesC.find({ status: "published", featuredOnHome: true }).sort({ featuredOrder: 1, name: 1 }).limit(30).explain("executionStats"));
  out["stores: verified ranking"] = summarize(await storesC.find({ status: "published" }).sort({ "stats.verifiedCoupons": -1, "stats.lastVerifiedAt": -1 }).limit(60).explain("executionStats"));
  const someStores = (await storesC.find({ status: "published" }).sort({ "stats.verifiedCoupons": -1 }).limit(60).project({ _id: 1 }).toArray()).map((s) => s._id);
  out["coupons: store aggregates (60 stores)"] = summarize(await couponsC.find({ storeId: { $in: someStores }, ...activeCouponFilter(now) }).hint("store_active").explain("executionStats"));
  out["coupons: best candidates"] = summarize(
    await couponsC.find({ ...activeCouponFilter(now), "verification.status": "verified", "verification.lastSuccessAt": { $gte: freshSince } }).sort({ featured: -1, "verification.lastSuccessAt": -1 }).hint("best_candidates").limit(60).explain("executionStats"),
  );
  out["coupons: newly published (activity)"] = summarize(await couponsC.find({ ...activeCouponFilter(now), createdAt: { $gte: freshSince, $lte: now } }).sort({ status: 1, createdAt: -1 }).limit(40).explain("executionStats"));
  out["coupon_verifications: recent trusted"] = summarize(await col(db, "coupon_verifications").find({ verifiedAt: { $gte: freshSince, $lte: now }, source: { $in: ["admin", "merchant"] } }).sort({ verifiedAt: -1 }).limit(40).explain("executionStats"));
  out["coupon_votes: recent feedback"] = summarize(await col(db, "coupon_votes").find({ flagged: false, updatedAt: { $gte: freshSince, $lte: now } }).sort({ flagged: 1, updatedAt: -1 }).limit(40).explain("executionStats"));
  const cat = await col(db, "categories").findOne({ parentId: { $exists: false } });
  out["stores: one category"] = summarize(
    await storesC.find({ status: "published", categoryIds: { $in: [cat!._id] }, "stats.activeCoupons": { $gte: 1 } }).sort({ "stats.activeCoupons": -1 }).limit(16).explain("executionStats"),
  );
  out["deals: featured"] = summarize(await dealsC.find({ ...activeDealFilter(now), featured: true }).sort({ createdAt: -1 }).limit(40).explain("executionStats"));
  out["deals: latest"] = summarize(await dealsC.find(activeDealFilter(now)).sort({ createdAt: -1 }).limit(10).explain("executionStats"));
  out["reviews: latest approved"] = summarize(await col(db, "reviews").find({ status: "approved" }).sort({ status: 1, createdAt: -1 }).limit(30).explain("executionStats"));
  return out;
}

async function main() {
  const { values, flags } = parseArgs(process.argv.slice(2), { values: ["stores", "coupons", "deals", "runs"], flags: ["keep", "measure-only", "drop"] });
  loadEnv();
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  const dbName = process.env.BENCH_DB || "worthacent_bench_test";
  guardDbName(dbName, process.env.MONGODB_DB);

  const commands: { name: string; collection?: string; ms: number }[] = [];
  let recording = false;
  const client = new MongoClient(uri, { appName: "worthacent-bench", monitorCommands: true, ignoreUndefined: true, serverSelectionTimeoutMS: 10_000 });
  const started = new Map<number, { name: string; collection?: string }>();
  client.on("commandStarted", (e) => {
    if (recording) started.set(e.requestId, { name: e.commandName, collection: typeof e.command[e.commandName] === "string" ? e.command[e.commandName] : undefined });
  });
  client.on("commandSucceeded", (e) => {
    const s = started.get(e.requestId);
    if (s) commands.push({ ...s, ms: e.duration });
    started.delete(e.requestId);
  });
  await client.connect();
  const db = client.db(dbName);
  console.log(`Benchmark database: ${dbName} (URI not shown)`);

  const drop = async () => {
    guardDbName(db.databaseName, process.env.MONGODB_DB);
    const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
    for (const name of COLLECTION_NAMES) if (existing.has(name)) await db.dropCollection(name);
    console.log("Dropped the benchmark collections.");
  };

  try {
    if (flags.has("drop")) return await drop();
    if (!flags.has("measure-only")) {
      await drop();
      const init = await initDatabase(db, { clickRetentionDays: 90 });
      if (!init.ok) throw new Error("initDatabase failed on the benchmark database");
      const t0 = Date.now();
      const counts = await seed(db, { stores: Number(values.stores ?? 2000), couponsPerStore: Number(values.coupons ?? 10), deals: Number(values.deals ?? 3000) });
      console.log(`Seeded in ${((Date.now() - t0) / 1000).toFixed(1)} s:`, counts);
    }

    const now = new Date();
    const runs = Number(values.runs ?? 5);
    const times: number[] = [];
    let perRun: typeof commands = [];
    let data = await loadHomeData(db, now); // warm-up: connection pool, plan cache
    for (let i = 0; i < runs; i++) {
      commands.length = 0;
      recording = true;
      const t = performance.now();
      data = await loadHomeData(db, now);
      times.push(performance.now() - t);
      recording = false;
      perRun = [...commands];
    }
    times.sort((a, b) => a - b);
    const byKind = new Map<string, { n: number; ms: number }>();
    for (const c of perRun) {
      const k = `${c.name} ${c.collection ?? ""}`.trim();
      const e = byKind.get(k) ?? { n: 0, ms: 0 };
      e.n++;
      e.ms += c.ms;
      byKind.set(k, e);
    }
    const view = selectHomeView(data, { now, howWeVerifyApproved: true, azDirectoryAvailable: true });
    const report = {
      runs,
      loadHomeDataMs: { min: Math.round(times[0]!), median: Math.round(times[Math.floor(times.length / 2)]!), max: Math.round(times.at(-1)!) },
      databaseCommandsPerRender: perRun.length,
      slowestCommands: [...perRun].sort((x, y) => y.ms - x.ms).slice(0, 6).map((c) => `${c.name} ${c.collection ?? ""}: ${Math.round(c.ms)} ms`),
      commands: Object.fromEntries([...byKind].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, `${v.n} × (${Math.round(v.ms)} ms total)`])),
      sections: {
        chips: data.chips.length,
        activity: data.activity.length,
        stats: data.stats.map((s) => `${s.key}=${s.value}`).join(", "),
        popularStores: data.popularStores.length,
        bestCoupons: data.bestCoupons.length,
        categories: `${data.categories.length} tabs, ${data.categories.reduce((n, c) => n + c.stores.length, 0)} store cards`,
        hottestPicks: data.hottestPicks.length,
        latestDeals: data.latestDeals.length,
        trendingDeals: data.trendingDeals.length,
        reviews: data.reviews.length,
      },
      payloadBytes: { homeData: Buffer.byteLength(JSON.stringify(data)), visibleView: Buffer.byteLength(JSON.stringify(view)) },
      explain: await explainAll(db, now),
    };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (!flags.has("keep") && !flags.has("drop")) await drop();
    await client.close();
  }
}

main().catch(fail);
