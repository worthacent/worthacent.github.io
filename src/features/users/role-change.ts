import "server-only";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { requiresTwoFactor } from "@/lib/auth/permissions";
import { isRole, roleRank, type Role } from "@/lib/auth/roles";
import { appendAuditLog } from "@/features/admin/audit-repository";

/**
 * Role changes made from the server's command line (D-071, D-074). The CLI
 * is the only way to create the first super administrator. Two rules keep
 * the site manageable:
 * - the last super administrator cannot be demoted;
 * - the last account with administrator rights (admin or super_admin) cannot
 *   lose them.
 * The update is conditional on the role read, so two concurrent changes
 * cannot both pass the checks. Sessions are ended and the change is audited.
 */
export type CliRoleChangeResult =
  | { status: "applied" | "dry_run"; userId: string; from: Role; to: Role; needsTwoFactor: boolean }
  | { status: "no_change"; userId: string; role: Role }
  | { status: "refused"; reason: "not_found" | "unverified" | "last_super_admin" | "last_administrator" | "conflict" };

export async function changeRoleFromCli(db: Db, email: string, next: Role, confirm: boolean, now = new Date()): Promise<CliRoleChangeResult> {
  const user = await col(db, "users").findOne({ email }, { projection: { role: 1, emailVerified: 1, twoFactorEnabled: 1 } });
  if (!user) return { status: "refused", reason: "not_found" };
  if (!user.emailVerified) return { status: "refused", reason: "unverified" };
  const current: Role = isRole(user.role) ? user.role : "user";
  const userId = user._id.toHexString();
  if (current === next) return { status: "no_change", userId, role: current };
  if (current === "super_admin") {
    if ((await col(db, "users").countDocuments({ role: "super_admin" })) <= 1) return { status: "refused", reason: "last_super_admin" };
  }
  if (roleRank(current) >= roleRank("admin") && roleRank(next) < roleRank("admin")) {
    if ((await col(db, "users").countDocuments({ role: { $in: ["admin", "super_admin"] } })) <= 1) {
      return { status: "refused", reason: "last_administrator" };
    }
  }
  const needsTwoFactor = requiresTwoFactor(next) && user.twoFactorEnabled !== true;
  if (!confirm) return { status: "dry_run", userId, from: current, to: next, needsTwoFactor };
  const roleFilter = current === "user" ? { $in: ["user", null] } : current;
  const r = await col(db, "users").updateOne(
    { _id: user._id as ObjectId, role: roleFilter as never },
    { $set: { role: next, updatedAt: now } },
  );
  if (r.matchedCount !== 1) return { status: "refused", reason: "conflict" };
  await col(db, "sessions").deleteMany({ userId: user._id });
  await appendAuditLog(
    db,
    { actorId: "system:cli", action: "user.role_change", entity: "users", entityId: userId, before: { role: current }, after: { role: next } },
    now,
  );
  return { status: "applied", userId, from: current, to: next, needsTwoFactor };
}
