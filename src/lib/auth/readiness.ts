import "server-only";
import type { Db } from "mongodb";
import { isEmailConfigured } from "@/lib/email/transport";

/**
 * Accounts work only when (1) the account collections were created by
 * `npm run db:init` with their validators and indexes, and (2) email can be
 * sent. Until then sign-up and sign-in are refused, so MongoDB never
 * auto-creates an unvalidated `users` collection (for example in a database
 * whose Phase 7 schema has not been approved and initialized yet).
 */
const REQUIRED = ["users", "sessions", "accounts", "verifications"] as const;

const g = globalThis as typeof globalThis & { __worthacentAccountsReady?: Map<string, number> };
const readyAt: Map<string, number> = (g.__worthacentAccountsReady ??= new Map());

export async function accountSchemaReady(db: Db): Promise<boolean> {
  const key = db.databaseName;
  if (readyAt.has(key)) return true;
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const ok = REQUIRED.every((n) => names.has(n));
  if (ok) readyAt.set(key, Date.now());
  return ok;
}

export type AccountsAvailability = { ok: true } | { ok: false; reason: "schema" | "email" };

export async function accountsAvailability(db: Db): Promise<AccountsAvailability> {
  if (!(await accountSchemaReady(db))) return { ok: false, reason: "schema" };
  if (!isEmailConfigured()) return { ok: false, reason: "email" };
  return { ok: true };
}

/** Test-only. */
export function resetReadinessForTests(): void {
  readyAt.clear();
  twoFactorReady.clear();
  phase8cReady.clear();
}

/**
 * Two-factor setup writes to `two_factors`. Until `npm run db:init` has
 * created it with its validator and unique index (Phase 8, D-074), setup is
 * refused, so MongoDB never auto-creates the collection without them.
 */
const g2 = globalThis as typeof globalThis & { __worthacentTwoFactorReady?: Set<string> };
const twoFactorReady: Set<string> = (g2.__worthacentTwoFactorReady ??= new Set());

export async function twoFactorSchemaReady(db: Db): Promise<boolean> {
  const key = db.databaseName;
  if (twoFactorReady.has(key)) return true;
  const found = await db.listCollections({ name: "two_factors" }, { nameOnly: true }).toArray();
  if (found.length) twoFactorReady.add(key);
  return found.length > 0;
}

/**
 * Phase 8C (D-079). Suspension writes `status` and the review-report button
 * writes `review_reports`. Both stay unavailable until `npm run db:init` has
 * applied the Phase 8C validators, so nothing is written to a database whose
 * schema change has not been approved yet.
 */
const g3 = globalThis as typeof globalThis & { __worthacentPhase8cReady?: Map<string, Set<string>> };
const phase8cReady: Map<string, Set<string>> = (g3.__worthacentPhase8cReady ??= new Map());

function remember(db: Db, what: string): void {
  const set = phase8cReady.get(db.databaseName) ?? new Set<string>();
  set.add(what);
  phase8cReady.set(db.databaseName, set);
}

export async function userStatusSchemaReady(db: Db): Promise<boolean> {
  if (phase8cReady.get(db.databaseName)?.has("users")) return true;
  const [info] = await db.listCollections({ name: "users" }).toArray();
  const props = (info as { options?: { validator?: { $jsonSchema?: { properties?: Record<string, unknown> } } } } | undefined)?.options?.validator
    ?.$jsonSchema?.properties;
  const ok = Boolean(props && "status" in props && "suspendedAt" in props);
  if (ok) remember(db, "users");
  return ok;
}

export async function reviewReportsReady(db: Db): Promise<boolean> {
  if (phase8cReady.get(db.databaseName)?.has("review_reports")) return true;
  const found = await db.listCollections({ name: "review_reports" }, { nameOnly: true }).toArray();
  if (found.length) remember(db, "review_reports");
  return found.length > 0;
}

/**
 * Phase 8D (D-080): the media library needs the `media` collection and the
 * GridFS bucket collections created by `npm run db:init` (with validators).
 * Until then uploads are refused and the library says it is not available yet.
 */
export async function mediaLibraryReady(db: Db): Promise<boolean> {
  if (phase8cReady.get(db.databaseName)?.has("media")) return true;
  // listCollections filters do not support $in on Atlas, so list the names and compare.
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const ok = ["media", "media_files.files", "media_files.chunks"].every((n) => names.has(n));
  if (ok) remember(db, "media");
  return ok;
}

/**
 * Content management (Phase 8E, D-081): `articles`, `authors` and
 * `seo_metadata`. Until `db:init` has created them, the content and SEO
 * admin pages say so, and the public content pages stay not found.
 * Only a positive result is cached.
 */
export async function contentReady(db: Db): Promise<boolean> {
  if (phase8cReady.get(db.databaseName)?.has("content")) return true;
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const ok = ["articles", "authors", "seo_metadata"].every((n) => names.has(n));
  if (ok) remember(db, "content");
  return ok;
}

/**
 * Phase 9 (D-082): `daily_statistics`, created by `npm run db:init`. Until it
 * exists the reports page shows the live figures only, says long-term history
 * is not available yet, and the rollup refuses to run. Only a positive result is cached.
 */
export async function analyticsReady(db: Db): Promise<boolean> {
  if (phase8cReady.get(db.databaseName)?.has("analytics")) return true;
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const ok = names.has("daily_statistics");
  if (ok) remember(db, "analytics");
  return ok;
}
