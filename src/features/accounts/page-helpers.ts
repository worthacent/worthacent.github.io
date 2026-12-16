import "server-only";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { accountsAvailability, type AccountsAvailability } from "@/lib/auth/readiness";

export const PRIVATE_PAGE_METADATA: Pick<Metadata, "robots"> = { robots: { index: false, follow: false } };

/** Request-time check that accounts can be used (schema initialized, email configured). */
export async function pageAvailability(): Promise<AccountsAvailability> {
  await connection();
  try {
    return await accountsAvailability(await getDb());
  } catch {
    return { ok: false, reason: "schema" };
  }
}
