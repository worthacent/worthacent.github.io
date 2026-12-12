import type { Db } from "mongodb";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { COLLECTION_NAMES } from "@/lib/db/collections";
import { initDatabase } from "@/lib/db/init";

/** Guards every destructive helper: only *_test databases may be touched. */
function assertTestDb(db: Db): void {
  if (!/_test$/.test(db.databaseName)) {
    throw new Error(`Refusing to modify non-test database "${db.databaseName}"`);
  }
}

/** Drops this app's collections in the TEST database only. */
export async function dropTestCollections(db: Db): Promise<void> {
  assertTestDb(db);
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const name of COLLECTION_NAMES) {
    if (existing.has(name)) await db.dropCollection(name);
  }
}

export async function freshTestDb(): Promise<Db> {
  const db = await getDb();
  await dropTestCollections(db);
  const report = await initDatabase(db, { clickRetentionDays: 90 });
  if (!report.ok) throw new Error(`initDatabase failed: ${JSON.stringify(report.collections.filter((c) => c.errors.length || c.indexErrors.length))}`);
  return db;
}

export async function teardown(db: Db | undefined): Promise<void> {
  if (db) await dropTestCollections(db);
  await closeMongoClient();
}

/** MongoDB document-validation failure (code 121). */
export function isValidationError(err: unknown): boolean {
  return (err as { code?: number })?.code === 121;
}
