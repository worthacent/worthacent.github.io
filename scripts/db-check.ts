/**
 * Read-only MongoDB check: connects, pings, reports the server version, and
 * compares collections, validators and indexes with the definitions in code.
 * Usage: npm run db:check
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb, getMongoClient } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { verifyDatabase } from "@/lib/db/init";

async function main() {
  loadEnv();
  const env = getDbEnv();
  console.log(`Database: ${env.MONGODB_DB} (URI not shown)`);

  const client = await getMongoClient();
  const db = await getDb();
  const ping = await db.command({ ping: 1 });
  const info = await client.db("admin").command({ buildInfo: 1 }).catch(() => ({ version: "unknown (buildInfo not permitted)" }));
  console.log(`✔ Connected. ping.ok=${ping.ok}. MongoDB server ${info.version}`);

  const report = await verifyDatabase(db, { clickRetentionDays: env.CLICK_EVENT_RETENTION_DAYS });
  for (const c of report.collections) {
    const problems = [
      !c.exists && "missing collection",
      c.exists && !c.validatorMatches && "validator differs",
      c.missingIndexes.length && `missing indexes: ${c.missingIndexes.join(", ")}`,
      c.mismatchedIndexes.length && `mismatched indexes: ${c.mismatchedIndexes.join(", ")}`,
      c.unexpectedIndexes.length && `unexpected indexes: ${c.unexpectedIndexes.join(", ")}`,
    ].filter(Boolean);
    console.log(`${problems.length ? "✖" : "✔"} ${c.name}${problems.length ? ` — ${problems.join("; ")}` : ""}`);
  }
  console.log(report.ok ? "\nSchema matches code." : "\nSchema does not match code. Run: npm run db:init");
  if (!report.ok) process.exitCode = 1;
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
