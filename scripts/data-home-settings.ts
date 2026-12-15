/**
 * Shows or sets the homepage settings (thresholds, limits, ranking weights,
 * pinned offers). Without --file it prints the current settings (or defaults).
 *   npm run data:home-settings
 *   npm run data:home-settings -- --file settings.json --confirm <database name>
 * The file is validated in full; invalid settings are never saved.
 */
import { readFile } from "node:fs/promises";
import { confirmDatabase, fail, loadEnv, parseArgs } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { getHomepageSettings, homepageSettingsSchema, saveHomepageSettings, HOMEPAGE_SETTINGS_KEY } from "@/features/home/settings";

async function main() {
  const { values } = parseArgs(process.argv.slice(2), { values: ["file", "confirm"], flags: [] });
  loadEnv();
  const env = getDbEnv();
  console.log(`Database: ${env.MONGODB_DB} (URI not shown)`);
  const db = await getDb();
  const current = await getHomepageSettings(db);
  if (!values.file) {
    console.log(JSON.stringify(current, null, 2));
    return;
  }
  const parsed = homepageSettingsSchema.safeParse(JSON.parse(await readFile(values.file, "utf8")));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) console.log(`✖ ${issue.path.join(".") || "(root)"}: ${issue.message}`);
    process.exitCode = 1;
    return;
  }
  if (!(await confirmDatabase(env.MONGODB_DB, values.confirm))) {
    console.log(`✖ Not confirmed. Pass --confirm ${env.MONGODB_DB}. Nothing was written.`);
    process.exitCode = 1;
    return;
  }
  const saved = await saveHomepageSettings(db, parsed.data);
  await appendAuditLog(db, { actorId: "settings-cli", action: "settings.update", entity: "settings", entityId: HOMEPAGE_SETTINGS_KEY, before: current, after: saved });
  console.log("✔ Saved. The homepage uses them within about 5 minutes (cache).");
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
