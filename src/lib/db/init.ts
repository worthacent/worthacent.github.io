import "server-only";
import type { Db, Document, IndexDescription } from "mongodb";
import { COLLECTION_NAMES, type CollectionName } from "@/lib/db/collections";
import { VALIDATORS } from "@/lib/db/validators";
import { indexDefinitions } from "@/lib/db/indexes";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import { VERIFICATION_RULES_KEY } from "@/features/settings/repository";

/**
 * Idempotent schema initialization. Safe to run repeatedly against any environment.
 * - Creates missing collections with their validator.
 * - Updates a validator that differs (collMod).
 * - Creates missing indexes. It never drops an index or collection: a
 *   conflicting or unexpected index is REPORTED for a human to resolve.
 * - Inserts default *configuration* (verification thresholds) only if absent.
 *   It never inserts content data.
 */

export type CollectionReport = {
  name: CollectionName;
  collection: "created" | "exists";
  validator: "set" | "updated" | "unchanged" | "error";
  indexesCreated: string[];
  indexErrors: string[];
  errors: string[];
};

export type InitReport = { collections: CollectionReport[]; settings: "inserted" | "exists"; ok: boolean };

const VALIDATION_OPTIONS = { validationLevel: "strict", validationAction: "error" } as const;

function stable(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

async function existingCollections(db: Db): Promise<Map<string, Document>> {
  const infos = await db.listCollections({}, { nameOnly: false }).toArray();
  return new Map(infos.map((i) => [i.name, (i as { options?: Document }).options ?? {}]));
}

function errMessage(err: unknown): string {
  const e = err as { codeName?: string; message?: string };
  return `${e.codeName ?? "Error"}: ${e.message ?? String(err)}`;
}

export async function initDatabase(db: Db, opts: { clickRetentionDays: number }): Promise<InitReport> {
  const existing = await existingCollections(db);
  const indexes = indexDefinitions(opts);
  const reports: CollectionReport[] = [];

  for (const name of COLLECTION_NAMES) {
    const report: CollectionReport = {
      name,
      collection: "exists",
      validator: "unchanged",
      indexesCreated: [],
      indexErrors: [],
      errors: [],
    };
    const validator = { $jsonSchema: VALIDATORS[name] };

    try {
      if (!existing.has(name)) {
        await db.createCollection(name, { validator, ...VALIDATION_OPTIONS });
        report.collection = "created";
        report.validator = "set";
      } else {
        const collOpts = existing.get(name)!;
        const same =
          stable(collOpts.validator) === stable(validator) &&
          collOpts.validationLevel === VALIDATION_OPTIONS.validationLevel &&
          collOpts.validationAction === VALIDATION_OPTIONS.validationAction;
        if (!same) {
          await db.command({ collMod: name, validator, ...VALIDATION_OPTIONS });
          report.validator = "updated";
        }
      }
    } catch (err) {
      report.validator = "error";
      report.errors.push(errMessage(err));
    }

    // Create indexes one at a time so one conflict does not hide the others.
    const current = await db.collection(name).listIndexes().toArray().catch(() => [] as Document[]);
    const currentNames = new Set(current.map((i) => i.name as string));
    for (const spec of indexes[name]) {
      const result = await ensureIndex(db, name, spec, currentNames);
      if (result === "created") report.indexesCreated.push(spec.name!);
      else if (result !== "exists") report.indexErrors.push(`${spec.name}: ${result}`);
    }
    reports.push(report);
  }

  const now = new Date();
  const settingsResult = await db.collection("settings").updateOne(
    { _id: VERIFICATION_RULES_KEY } as Document,
    { $setOnInsert: { value: { ...DEFAULT_VERIFICATION_RULES }, createdAt: now, updatedAt: now } },
    { upsert: true },
  );

  return {
    collections: reports,
    settings: settingsResult.upsertedCount === 1 ? "inserted" : "exists",
    ok: reports.every((r) => r.errors.length === 0 && r.indexErrors.length === 0),
  };
}

async function ensureIndex(
  db: Db,
  collection: string,
  spec: IndexDescription,
  currentNames: Set<string>,
): Promise<"created" | "exists" | string> {
  const { key, ...options } = spec;
  try {
    // TTL changes are allowed in place via collMod, the documented way to change expireAfterSeconds.
    if (currentNames.has(spec.name!) && spec.expireAfterSeconds !== undefined) {
      const [existing] = await db.collection(collection).listIndexes().toArray().then((l) => l.filter((i) => i.name === spec.name));
      if (existing && existing.expireAfterSeconds !== spec.expireAfterSeconds) {
        await db.command({ collMod: collection, index: { name: spec.name, expireAfterSeconds: spec.expireAfterSeconds } });
      }
      return "exists";
    }
    const before = currentNames.has(spec.name!);
    await db.collection(collection).createIndex(key as Document, options);
    return before ? "exists" : "created";
  } catch (err) {
    return errMessage(err);
  }
}

export type VerifyReport = {
  name: CollectionName;
  exists: boolean;
  validatorMatches: boolean;
  missingIndexes: string[];
  mismatchedIndexes: string[];
  unexpectedIndexes: string[];
};

/** Read-only check that the live database matches the definitions in code. */
export async function verifyDatabase(db: Db, opts: { clickRetentionDays: number }): Promise<{ ok: boolean; collections: VerifyReport[] }> {
  const existing = await existingCollections(db);
  const defs = indexDefinitions(opts);
  const out: VerifyReport[] = [];

  for (const name of COLLECTION_NAMES) {
    const options = existing.get(name);
    const report: VerifyReport = {
      name,
      exists: options !== undefined,
      validatorMatches: false,
      missingIndexes: [],
      mismatchedIndexes: [],
      unexpectedIndexes: [],
    };
    if (options) {
      report.validatorMatches =
        stable(options.validator) === stable({ $jsonSchema: VALIDATORS[name] }) &&
        options.validationLevel === "strict" &&
        options.validationAction === "error";
      const live = await db.collection(name).listIndexes().toArray();
      const liveByName = new Map(live.map((i) => [i.name as string, i]));
      for (const spec of defs[name]) {
        const l = liveByName.get(spec.name!);
        if (!l) {
          report.missingIndexes.push(spec.name!);
          continue;
        }
        const keyMatches = stable(l.key) === stable(spec.key);
        const uniqueMatches = Boolean(l.unique) === Boolean(spec.unique);
        const ttlMatches = l.expireAfterSeconds === spec.expireAfterSeconds;
        const partialMatches = stable(l.partialFilterExpression) === stable(spec.partialFilterExpression);
        // Text indexes store their key as {_fts, _ftsx}, so compare their weights instead.
        const isText = Object.values(spec.key as Record<string, unknown>).includes("text");
        const textMatches = !isText || stable(l.weights) === stable(spec.weights);
        if (!((isText || keyMatches) && uniqueMatches && ttlMatches && partialMatches && textMatches)) {
          report.mismatchedIndexes.push(spec.name!);
        }
      }
      const expected = new Set(["_id_", ...defs[name].map((d) => d.name!)]);
      report.unexpectedIndexes = [...liveByName.keys()].filter((n) => !expected.has(n));
    }
    out.push(report);
  }

  const ok = out.every(
    (r) => r.exists && r.validatorMatches && !r.missingIndexes.length && !r.mismatchedIndexes.length && !r.unexpectedIndexes.length,
  );
  return { ok, collections: out };
}
