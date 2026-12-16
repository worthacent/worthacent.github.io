/**
 * Assigns an account role from the server's command line (D-071). There is no
 * web page, API or default account that can grant a role, and no default
 * credentials exist. The person must already have registered and confirmed
 * their email address.
 *
 * Usage:
 *   npm run admin:role -- --email someone@example.com --role moderator --confirm
 *   npm run admin:role -- --email someone@example.com --role user --confirm   (remove a staff role)
 *
 * Without --confirm it only shows what would change. The last administrator
 * cannot be demoted. Every change is audit-logged (actor "system:cli"), and
 * the account's sessions are ended so the new role applies at next sign-in.
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { getDbEnv } from "@/lib/env";
import { isRole } from "@/lib/auth/roles";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { emailSchema } from "@/features/accounts/schemas";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  loadEnv();
  const email = emailSchema.safeParse(arg("email") ?? "");
  const role = arg("role");
  const confirm = process.argv.includes("--confirm");
  if (!email.success || !isRole(role)) throw new Error("Usage: npm run admin:role -- --email <address> --role user|moderator|admin [--confirm]");
  console.log(`Database: ${getDbEnv().MONGODB_DB} (URI not shown)`);
  const db = await getDb();
  const user = await col(db, "users").findOne({ email: email.data }, { projection: { role: 1, emailVerified: 1 } });
  if (!user) throw new Error("No account with that email address.");
  if (!user.emailVerified) throw new Error("That account has not confirmed its email address yet.");
  const current = user.role ?? "user";
  if (current === role) {
    console.log(`No change: the account already has the role "${role}".`);
    return;
  }
  if (current === "admin" && role !== "admin") {
    const admins = await col(db, "users").countDocuments({ role: "admin" });
    if (admins <= 1) throw new Error("Refused: this is the last administrator.");
  }
  console.log(`Account ${user._id.toHexString()}: ${current} → ${role}`);
  if (!confirm) {
    console.log("Dry run. Add --confirm to apply.");
    return;
  }
  const now = new Date();
  await col(db, "users").updateOne({ _id: user._id }, { $set: { role, updatedAt: now } });
  await col(db, "sessions").deleteMany({ userId: user._id });
  await appendAuditLog(db, { actorId: "system:cli", action: "user.role_change", entity: "users", entityId: user._id.toHexString(), before: { role: current }, after: { role } }, now);
  console.log("Done. The account was signed out everywhere; the new role applies at next sign-in.");
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
