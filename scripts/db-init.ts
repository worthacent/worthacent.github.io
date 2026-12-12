/**
 * Idempotent schema setup: collections, $jsonSchema validators, indexes and
 * default verification thresholds. It never drops data and never inserts
 * content records (no stores, coupons or reviews).
 * Usage: npm run db:init
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { initDatabase, verifyDatabase } from "@/lib/db/init";

async function main() {
  loadEnv();
  const env = getDbEnv();
  console.log(`Initializing database: ${env.MONGODB_DB} (URI not shown)\n`);
  const db = await getDb();

  const report = await initDatabase(db, { clickRetentionDays: env.CLICK_EVENT_RETENTION_DAYS });
  for (const c of report.collections) {
    const parts = [`collection ${c.collection}`, `validator ${c.validator}`];
    if (c.indexesCreated.length) parts.push(`indexes created: ${c.indexesCreated.join(", ")}`);
    console.log(`${c.errors.length || c.indexErrors.length ? "✖" : "✔"} ${c.name}: ${parts.join(" · ")}`);
    for (const e of [...c.errors, ...c.indexErrors]) console.log(`    ${e}`);
  }
  console.log(`✔ settings.verification_rules: ${report.settings}`);

  const verify = await verifyDatabase(db, { clickRetentionDays: env.CLICK_EVENT_RETENTION_DAYS });
  console.log(verify.ok ? "\nVerification: schema matches code." : "\nVerification: differences remain. Run npm run db:check for details.");
  if (!report.ok || !verify.ok) process.exitCode = 1;
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
