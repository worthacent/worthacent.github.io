/**
 * Validated CSV/JSON import (D-045). See docs/IMPORT_GUIDE.md.
 *
 *   npm run data:import -- --file data/stores.csv --type stores            (dry run)
 *   npm run data:import -- --file data/bundle.json                         (dry run)
 *   npm run data:import -- --file data/stores.csv --type stores --apply --confirm <database name>
 *   add --update to change existing records, --report out.json for a JSON report.
 *
 * A dry run reads the database and writes nothing. --apply writes only when
 * the whole file is valid. Reviews and verification records are never imported.
 */
import { readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { confirmDatabase, fail, loadEnv, parseArgs } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { loadImportText } from "@/features/import/load";
import { IMPORT_ENTITIES } from "@/features/import/rows";
import { applyImport, ImportApplyError, planImport } from "@/features/import/service";

async function main() {
  const { values, flags } = parseArgs(process.argv.slice(2), { values: ["file", "type", "confirm", "report"], flags: ["apply", "update"] });
  if (!values.file) throw new Error("--file is required. See docs/IMPORT_GUIDE.md");
  const ext = extname(values.file).toLowerCase();
  if (ext !== ".csv" && ext !== ".json") throw new Error("The file must end in .csv or .json");

  const loaded = loadImportText(await readFile(values.file, "utf8"), ext === ".csv" ? "csv" : "json", values.type);
  if (!loaded.ok) throw new Error(loaded.error);

  loadEnv();
  const env = getDbEnv();
  console.log(`Database: ${env.MONGODB_DB} (URI not shown)`);
  console.log(`Mode: ${flags.has("apply") ? "APPLY" : "dry run (nothing is written)"}${flags.has("update") ? ", update existing records" : ""}\n`);
  const db = await getDb();
  const now = new Date();
  const plan = await planImport(db, loaded.input, { update: flags.has("update"), now });

  for (const e of IMPORT_ENTITIES) {
    const c = plan.counts[e];
    if (!(loaded.input[e]?.length)) continue;
    console.log(`${e}: ${loaded.input[e]!.length} rows · create ${c.create} · update ${c.update} · unchanged ${c.unchanged} · skip ${c.skip}`);
  }
  for (const i of plan.items.filter((x) => x.action === "skip" || x.action === "update")) {
    console.log(`  ${i.action.padEnd(6)} ${i.entity} line ${i.line} ${i.key}${i.reason ? `: ${i.reason}` : ""}${i.changes ? ` (${i.changes.join(", ")})` : ""}`);
  }
  for (const w of plan.warnings) console.log(`⚠ ${w.entity} line ${w.line}${w.field ? ` ${w.field}` : ""}: ${w.message}`);
  for (const e of plan.errors) console.log(`✖ ${e.entity} line ${e.line}${e.field ? ` ${e.field}` : ""}: ${e.message}`);

  const report: Record<string, unknown> = {
    database: env.MONGODB_DB,
    file: values.file,
    mode: flags.has("apply") ? "apply" : "dry-run",
    update: flags.has("update"),
    at: now.toISOString(),
    counts: plan.counts,
    items: plan.items,
    warnings: plan.warnings,
    errors: plan.errors,
  };

  if (!plan.ok) {
    console.log(`\n✖ ${plan.errors.length} error(s). Nothing was written.`);
    process.exitCode = 1;
  } else if (!flags.has("apply")) {
    console.log("\n✔ Valid. Dry run only: nothing was written. Add --apply --confirm <database name> to write.");
  } else if (!(await confirmDatabase(env.MONGODB_DB, values.confirm))) {
    console.log(`\n✖ Not confirmed. Pass --confirm ${env.MONGODB_DB} to write to this database. Nothing was written.`);
    process.exitCode = 1;
  } else {
    try {
      const result = await applyImport(db, plan, { now });
      report.result = result;
      console.log(`\n✔ Written: created ${result.created}, updated ${result.updated}, skipped ${result.skipped}. Audit entries ${result.auditEntries}. Store stats recomputed: ${result.storesRecomputed}.`);
      console.log("The homepage shows the changes within about 5 minutes (cache).");
    } catch (err) {
      if (err instanceof ImportApplyError) {
        report.result = { ...err.partial, stoppedAt: err.message };
        console.log(`\n✖ Stopped: ${err.message}\n  Already written: created ${err.partial.created}, updated ${err.partial.updated}. Fix the row and run again (written rows will be skipped).`);
        process.exitCode = 1;
      } else throw err;
    }
  }
  if (values.report) {
    await writeFile(values.report, JSON.stringify(report, null, 2));
    console.log(`Report written to ${values.report}`);
  }
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
