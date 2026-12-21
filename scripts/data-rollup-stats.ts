/**
 * Writes daily totals into `daily_statistics` (Phase 9, D-082): click counts
 * for every complete day whose raw rows all still exist, and today's snapshot
 * of live and verified coupons and live deals. Idempotent: safe to run again
 * or daily from a scheduler. Writes only `daily_statistics`. Requires confirmation.
 *   npm run data:rollup-stats -- --confirm <database name>            every countable day (first run, backfill)
 *   npm run data:rollup-stats -- --confirm <database name> --days 2   the last 2 complete days (daily schedule)
 */
import { confirmDatabase, fail, loadEnv, parseArgs } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { analyticsReady } from "@/lib/auth/readiness";
import { rollupDailyStatistics } from "@/features/analytics/rollup";

async function main() {
  const { values } = parseArgs(process.argv.slice(2), { values: ["confirm", "days"], flags: [] });
  loadEnv();
  const env = getDbEnv();
  console.log(`Database: ${env.MONGODB_DB} (URI not shown)`);
  if (!(await confirmDatabase(env.MONGODB_DB, values.confirm))) {
    console.log(`✖ Not confirmed. Pass --confirm ${env.MONGODB_DB}. Nothing was written.`);
    process.exitCode = 1;
    return;
  }
  const db = await getDb();
  if (!(await analyticsReady(db))) {
    console.log("✖ The daily_statistics collection does not exist. Run npm run db:init first (owner approval). Nothing was written.");
    process.exitCode = 1;
    return;
  }
  const days = values.days === undefined ? undefined : Number(values.days);
  if (days !== undefined && !(Number.isInteger(days) && days >= 1 && days <= env.CLICK_EVENT_RETENTION_DAYS)) {
    console.log(`✖ --days must be a whole number from 1 to ${env.CLICK_EVENT_RETENTION_DAYS}. Nothing was written.`);
    process.exitCode = 1;
    return;
  }
  const r = await rollupDailyStatistics(db, { retentionDays: env.CLICK_EVENT_RETENTION_DAYS, ...(days ? { maxDays: days } : {}) });
  console.log(`✔ ${r.rows} row(s) written: ${r.days.length} complete day(s) of clicks${r.days.length ? ` (${r.days[0]} to ${r.days.at(-1)})` : ""}, snapshot for ${r.snapshotDay}.`);
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
