import "server-only";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { appendAuditLog } from "@/features/admin/audit-repository";

/**
 * Two-factor reset from the server's command line (D-077). The only recovery
 * path for a staff member who lost both their authenticator and every
 * recovery code, or who moves to a new device (administrators cannot turn
 * 2FA off themselves). Requires shell access to the server, the same trust
 * level as `npm run admin:role`. It removes the encrypted 2FA record, turns
 * the flag off, ends every session and audits the reset; an administrator
 * must then enrol again before using the admin area.
 */
export type TwoFactorResetResult =
  | { status: "dry_run" | "applied"; userId: string; hadRecord: boolean }
  | { status: "no_change"; userId: string }
  | { status: "refused"; reason: "not_found" };

export async function resetTwoFactorFromCli(db: Db, email: string, confirm: boolean, now = new Date()): Promise<TwoFactorResetResult> {
  const user = await col(db, "users").findOne({ email }, { projection: { twoFactorEnabled: 1 } });
  if (!user) return { status: "refused", reason: "not_found" };
  const userId = user._id.toHexString();
  const hadRecord = (await col(db, "two_factors").countDocuments({ userId: user._id })) > 0;
  if (!hadRecord && user.twoFactorEnabled !== true) return { status: "no_change", userId };
  if (!confirm) return { status: "dry_run", userId, hadRecord };
  await col(db, "two_factors").deleteMany({ userId: user._id });
  await col(db, "users").updateOne({ _id: user._id }, { $set: { twoFactorEnabled: false, updatedAt: now } });
  await col(db, "sessions").deleteMany({ userId: user._id });
  await appendAuditLog(
    db,
    { actorId: "system:cli", action: "twofactor.reset", entity: "users", entityId: userId, before: { twoFactorEnabled: user.twoFactorEnabled === true }, after: { twoFactorEnabled: false } },
    now,
  );
  return { status: "applied", userId, hadRecord };
}
