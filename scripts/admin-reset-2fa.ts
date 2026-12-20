/**
 * Resets an account's two-factor authentication from the server's command
 * line (D-077): for a staff member who lost their authenticator and all
 * recovery codes, or who is moving to a new device. No web page can do this.
 *
 * Usage:
 *   npm run admin:reset-2fa -- --email someone@example.com             (dry run)
 *   npm run admin:reset-2fa -- --email someone@example.com --confirm
 *
 * Confirm the person's identity outside the website first. The account is
 * signed out everywhere; administrators must enrol again at /admin/security/
 * after their next sign-in. Audited as "twofactor.reset" (actor system:cli).
 * Nothing secret is printed.
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { getDbEnv } from "@/lib/env";
import { emailSchema } from "@/features/accounts/schemas";
import { resetTwoFactorFromCli } from "@/features/users/two-factor-reset";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  loadEnv();
  const email = emailSchema.safeParse(arg("email") ?? "");
  if (!email.success) throw new Error("Usage: npm run admin:reset-2fa -- --email <address> [--confirm]");
  console.log(`Database: ${getDbEnv().MONGODB_DB} (URI not shown)`);
  const r = await resetTwoFactorFromCli(await getDb(), email.data, process.argv.includes("--confirm"));
  if (r.status === "refused") throw new Error("No account with that email address.");
  if (r.status === "no_change") return console.log("No change: two-factor authentication is not set up for this account.");
  console.log(`Account ${r.userId}: two-factor authentication will be reset.`);
  if (r.status === "dry_run") return console.log("Dry run. Add --confirm to apply.");
  console.log("Done. The account was signed out everywhere and must set up two-factor authentication again.");
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
