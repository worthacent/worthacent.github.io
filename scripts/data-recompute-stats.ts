/**
 * Recomputes every store's stored counters from source records (repair tool).
 * Writes only the `stats` field of stores. Requires confirmation.
 *   npm run data:recompute-stats -- --confirm <database name>
 */
import { confirmDatabase, fail, loadEnv, parseArgs } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { getDbEnv } from "@/lib/env";
import { recomputeStoreStats } from "@/features/stores/stats";

async function main() {
  const { values } = parseArgs(process.argv.slice(2), { values: ["confirm"], flags: [] });
  loadEnv();
  const env = getDbEnv();
  console.log(`Database: ${env.MONGODB_DB} (URI not shown)`);
  if (!(await confirmDatabase(env.MONGODB_DB, values.confirm))) {
    console.log(`✖ Not confirmed. Pass --confirm ${env.MONGODB_DB}. Nothing was written.`);
    process.exitCode = 1;
    return;
  }
  const db = await getDb();
  const now = new Date();
  let n = 0;
  for await (const s of col(db, "stores").find({}, { projection: { _id: 1 } })) {
    await recomputeStoreStats(db, s._id, now);
    n++;
  }
  console.log(`✔ Recomputed stats for ${n} store(s).`);
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
