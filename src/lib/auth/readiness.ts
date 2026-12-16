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
}

