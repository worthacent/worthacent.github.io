/**
 * Assigns an account role from the server's command line (D-071, D-074).
 * There is no web page, API or default account that can grant the first
 * administrator role, and no default credentials exist. The person must
 * already have registered and confirmed their email address.
 *
 * Roles: user, moderator, editor, admin, super_admin.
 *
 * Usage:
 *   npm run admin:role -- --email someone@example.com --role super_admin --confirm
 *   npm run admin:role -- --email someone@example.com --role user --confirm   (remove a staff role)
 *
 * Without --confirm it only shows what would change. The last super
 * administrator cannot be demoted, and the last account with administrator
 * rights cannot lose them. Every change is audit-logged (actor "system:cli"),
 * and the account's sessions are ended so the new role applies at next
 * sign-in. Administrators and super administrators must then turn on
 * two-factor authentication at /admin/security/ before using the admin area.
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { isRole, ROLES } from "@/lib/auth/roles";
import { emailSchema } from "@/features/accounts/schemas";
import { changeRoleFromCli } from "@/features/users/role-change";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const REFUSALS = {
  not_found: "No account with that email address.",
  unverified: "That account has not confirmed its email address yet.",
  last_super_admin: "Refused: this is the last super administrator.",
  last_administrator: "Refused: this is the last account with administrator rights.",
  conflict: "Refused: the account's role changed while this command ran. Run it again.",
} as const;

async function main() {
  loadEnv();
  const email = emailSchema.safeParse(arg("email") ?? "");
  const role = arg("role");
  const confirm = process.argv.includes("--confirm");
  if (!email.success || !isRole(role)) throw new Error(`Usage: npm run admin:role -- --email <address> --role ${ROLES.join("|")} [--confirm]`);
  console.log(`Database: ${getDbEnv().MONGODB_DB} (URI not shown)`);
  const result = await changeRoleFromCli(await getDb(), email.data, role, confirm);
  if (result.status === "refused") throw new Error(REFUSALS[result.reason]);
  if (result.status === "no_change") {
    console.log(`No change: the account already has the role "${result.role}".`);
    return;
  }
  console.log(`Account ${result.userId}: ${result.from} → ${result.to}`);
  if (result.status === "dry_run") console.log("Dry run. Add --confirm to apply.");
  else console.log("Done. The account was signed out everywhere; the new role applies at next sign-in.");
  if (result.needsTwoFactor) {
    console.log("This role requires two-factor authentication: after signing in, the account must set it up at /admin/security/.");
  }
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
