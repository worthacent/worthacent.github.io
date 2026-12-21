import "server-only";
import { ObjectId, type AnyBulkWriteOperation, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { activeCouponFilter } from "@/features/coupons/repository";
import { activeDealFilter } from "@/features/deals/repository";
import { getVerificationRules } from "@/features/settings/repository";
import { addDays, dayOf, dayStart, daysBetween, REPORT_TIME_ZONE } from "./days";
import { dailyStatisticDocSchema, type DailyMetric, type DailyStatisticDoc } from "./model";

/**
 * Writes `daily_statistics` (Phase 9, D-082). Idempotent: running it twice
 * gives the same rows. Run by `npm run data:rollup-stats` (a scheduler can
 * call it once a day; scheduling is a deployment task) or by an administrator
 * from the reports page.
 *
 * - Counted click metrics are written for complete days whose raw rows all
 *   still exist (the day starts after the retention cut-off). Older days keep
 *   the totals computed while their rows existed.
 * - Snapshot metrics are written for today only, with the time they were taken.
 */

const DAY_MS = 86_400_000;

export type RollupResult = { days: string[]; rows: number; snapshotDay: string };
// `rows` counts the site-wide rows and snapshots written by bulk upsert; per-store rows are written by $merge.

type Key = { day: string; metric: DailyMetric; storeId?: ObjectId };

function upsert(k: Key, value: number, now: Date): AnyBulkWriteOperation<DailyStatisticDoc> {
  const filter = { day: k.day, metric: k.metric, storeId: k.storeId ?? { $exists: false as const } };
  dailyStatisticDocSchema.parse({ _id: new ObjectId(), ...k, value, computedAt: now });
  return {
    updateOne: {
      filter: filter as never,
      update: { $set: { value, computedAt: now }, $setOnInsert: { day: k.day, metric: k.metric, ...(k.storeId ? { storeId: k.storeId } : {}) } },
      upsert: true,
    },
  };
}

/** Days counted at the same time by `distinctDailyCounts`. */
const DISTINCT_DAY_CONCURRENCY = 4;

/**
 * Distinct daily click keys (one per browser per day, D-018) for each day, one
 * aggregation per calendar day. The `$group` holds one entry per distinct key,
 * so its memory is bounded by a single day's browsers instead of every
 * browser in the whole range (MongoDB limits a stage to 100 MB unless it may
 * spill to disk, which some Atlas tiers do not allow). Same definition as
 * before: keys are counted per Eastern Time day; rows without a key are not.
 */
export async function distinctDailyCounts(db: Db, days: readonly string[]): Promise<{ _id: string; n: number }[]> {
  const out: { _id: string; n: number }[] = [];
  for (let i = 0; i < days.length; i += DISTINCT_DAY_CONCURRENCY) {
    const batch = days.slice(i, i + DISTINCT_DAY_CONCURRENCY);
    const counts = await Promise.all(
      batch.map((day) =>
        col(db, "click_events")
          .aggregate<{ n: number }>(
            [
              { $match: { createdAt: { $gte: dayStart(day), $lt: dayStart(addDays(day, 1)) }, dedupeKey: { $type: "string" } } },
              { $group: { _id: "$dedupeKey" } },
              { $count: "n" },
            ],
            { hint: "retention_ttl" },
          )
          .toArray(),
      ),
    );
    batch.forEach((day, k) => {
      const n = counts[k]![0]?.n ?? 0;
      if (n) out.push({ _id: day, n });
    });
  }
  return out;
}

/** The complete days that can still be counted from raw rows, oldest first. */
export function countableDays(now: Date, retentionDays: number, maxDays = retentionDays): string[] {
  const yesterday = addDays(dayOf(now), -1);
  // The first day that starts after the retention cut-off: all its rows still exist.
  let first = addDays(dayOf(new Date(now.getTime() - retentionDays * DAY_MS)), 1);
  const earliest = addDays(yesterday, -(maxDays - 1));
  if (first < earliest) first = earliest;
  return first <= yesterday ? daysBetween(first, yesterday) : [];
}

export async function rollupDailyStatistics(db: Db, opts: { retentionDays: number; now?: Date; maxDays?: number }): Promise<RollupResult> {
  const now = opts.now ?? new Date();
  const days = countableDays(now, opts.retentionDays, opts.maxDays);
  const ops: AnyBulkWriteOperation<DailyStatisticDoc>[] = [];

  if (days.length) {
    const since = dayStart(days[0]!);
    const until = dayStart(addDays(days.at(-1)!, 1));
    const dayExpr = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: REPORT_TIME_ZONE } };
    const match = { $match: { createdAt: { $gte: since, $lt: until } } };
    const merge = {
      $merge: {
        into: "daily_statistics",
        on: ["metric", "day", "storeId"],
        whenMatched: [{ $set: { value: "$$new.value", computedAt: "$$new.computedAt" } }],
        whenNotMatched: "insert",
      },
    };
    const AFFILIATE = ["offer_affiliate", "store_affiliate"];
    // Per-store rows are computed and written by the database (`$merge` on the
    // unique day/metric/store index): one command per metric family, however many
    // stores and days there are. Measured with bench:analytics (TESTING_REPORT, Phase 9).
    await col(db, "click_events")
      .aggregate(
        [
          match,
          { $group: { _id: { d: dayExpr, s: "$storeId", t: "$type" }, n: { $sum: 1 } } },
          { $project: { _id: 0, day: "$_id.d", storeId: "$_id.s", metric: { $concat: ["clicks.", "$_id.t"] }, value: "$n", computedAt: { $literal: now } } },
          merge,
        ],
        { hint: "retention_ttl" },
      )
      .toArray();
    await col(db, "click_events")
      .aggregate(
        [
          { $match: { createdAt: { $gte: since, $lt: until }, destinationKind: { $in: AFFILIATE } } },
          { $group: { _id: { d: dayExpr, s: "$storeId" }, n: { $sum: 1 } } },
          { $project: { _id: 0, day: "$_id.d", storeId: "$_id.s", metric: { $literal: "clicks.affiliate" }, value: "$n", computedAt: { $literal: now } } },
          merge,
        ],
        { hint: "retention_ttl" },
      )
      .toArray();
    const [byType, distinct] = await Promise.all([
      col(db, "click_events")
        .aggregate<{ _id: { d: string; t: string }; n: number; aff: number }>(
          [match, { $group: { _id: { d: dayExpr, t: "$type" }, n: { $sum: 1 }, aff: { $sum: { $cond: [{ $in: ["$destinationKind", AFFILIATE] }, 1, 0] } } } }],
          { hint: "retention_ttl" },
        )
        .toArray(),
      distinctDailyCounts(db, days),
    ]);

    // Site-wide totals: every countable day gets a row (zero included), so
    // "no clicks" is distinguishable from "not computed". A few rows per day.
    const site = new Map<string, number>();
    const add = (k: Key, n: number) => {
      const id = `${k.day}|${k.metric}`;
      site.set(id, (site.get(id) ?? 0) + n);
    };
    for (const d of days) for (const m of ["clicks.coupon_reveal", "clicks.deal_out", "clicks.store_visit", "clicks.affiliate", "clicks.distinct_daily"] as const) add({ day: d, metric: m }, 0);
    for (const r of byType) {
      add({ day: r._id.d, metric: `clicks.${r._id.t}` as DailyMetric }, r.n);
      if (r.aff) add({ day: r._id.d, metric: "clicks.affiliate" }, r.aff);
    }
    for (const r of distinct) add({ day: r._id, metric: "clicks.distinct_daily" }, r.n);
    for (const [id, n] of site) {
      const [day, metric] = id.split("|") as [string, DailyMetric];
      ops.push(upsert({ day, metric }, n, now));
    }
  }

  // Today's snapshot: what is live right now.
  const snapshotDay = dayOf(now);
  const rules = await getVerificationRules(db);
  const fresh = new Date(now.getTime() - rules.staleAfterDays * DAY_MS);
  const [live, verified, deals] = await Promise.all([
    col(db, "coupons").countDocuments(activeCouponFilter(now)),
    col(db, "coupons").countDocuments({ ...activeCouponFilter(now), "verification.status": "verified", "verification.lastSuccessAt": { $gte: fresh } }),
    col(db, "deals").countDocuments(activeDealFilter(now)),
  ]);
  ops.push(upsert({ day: snapshotDay, metric: "coupons.live" }, live, now));
  ops.push(upsert({ day: snapshotDay, metric: "coupons.verified" }, verified, now));
  ops.push(upsert({ day: snapshotDay, metric: "deals.live" }, deals, now));

  for (let i = 0; i < ops.length; i += 1000) await col(db, "daily_statistics").bulkWrite(ops.slice(i, i + 1000), { ordered: false });
  return { days, rows: ops.length, snapshotDay };
}
