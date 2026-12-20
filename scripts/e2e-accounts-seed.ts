/**
 * Prepares the ISOLATED browser-test database for the account tests (D-071).
 * Refuses to run unless MONGODB_DB ends in "_e2e_test". It drops only this
 * app's collections in that database, initializes the schema, and creates:
 * - two published TEST FIXTURE stores on *.example domains (never real merchants)
 * - one TEST FIXTURE category
 * - confirmed staff accounts (moderator; Phase 8: editor and administrator)
 *   whose shared password comes from E2E_MOD_PASSWORD (generated per run by
 *   the caller, never stored). None has two-factor authentication yet: the
 *   admin tests set it up through the browser, as a real administrator would.
 * Nothing here ever touches worthacent_dev or production.
 *
 * Usage (Git Bash):
 *   MONGODB_DB=worthacent_e2e_test EMAIL_TRANSPORT=outbox BETTER_AUTH_URL=http://127.0.0.1:3002 \
 *   BETTER_AUTH_SECRET=<random> E2E_MOD_PASSWORD=<random> npx tsx --conditions=react-server scripts/e2e-accounts-seed.ts
 */
import { fail, loadEnv } from "./lib/cli";
import { closeMongoClient, getDb } from "@/lib/db/client";
import { col, COLLECTION_NAMES } from "@/lib/db/collections";
import { initDatabase } from "@/lib/db/init";
import { getDbEnv } from "@/lib/env";
import { getAuth } from "@/lib/auth/auth";
import { createCategory } from "@/features/categories/repository";
import { createStore } from "@/features/stores/repository";

export const E2E_MODERATOR_EMAIL = "moderator@e2e-test.example";
const STAFF = [
  { name: "Test Moderator", email: E2E_MODERATOR_EMAIL, role: "moderator" },
  { name: "Test Editor", email: "editor@e2e-test.example", role: "editor" },
  { name: "Test Administrator", email: "admin@e2e-test.example", role: "admin" },
  { name: "Test Super Administrator", email: "super@e2e-test.example", role: "super_admin" },
] as const;

async function main() {
  loadEnv();
  const env = getDbEnv();
  if (!/_e2e_test$/.test(env.MONGODB_DB)) throw new Error(`Refusing: MONGODB_DB must end in "_e2e_test" (got "${env.MONGODB_DB}").`);
  if (process.env.EMAIL_TRANSPORT !== "outbox") throw new Error("Refusing: EMAIL_TRANSPORT must be outbox.");
  const password = process.env.E2E_MOD_PASSWORD;
  if (!password || password.length < 16) throw new Error("E2E_MOD_PASSWORD (16+ characters) is required.");
  const db = await getDb();
  if (db.databaseName !== env.MONGODB_DB) throw new Error("Database mismatch.");

  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const name of COLLECTION_NAMES) if (existing.has(name)) await db.dropCollection(name);
  const report = await initDatabase(db, { clickRetentionDays: 90 });
  if (!report.ok) throw new Error("initDatabase failed");

  const now = new Date();
  const cat = await createCategory(db, { name: "TEST FIXTURE Outdoor", slug: "test-fixture-outdoor", status: "published", order: 1 }, now);
  await createStore(db, { name: "TEST FIXTURE Trail Shop", slug: "test-fixture-trail-shop", websiteUrl: "https://www.trail-shop.example/", status: "published", categoryIds: [cat._id] }, now);
  await createStore(db, { name: "TEST FIXTURE Book Nook", slug: "test-fixture-book-nook", websiteUrl: "https://www.book-nook.example/", status: "published", categoryIds: [cat._id] }, now);

  const auth = await getAuth();
  for (const s of STAFF) {
    await auth.api.signUpEmail({ body: { name: s.name, email: s.email, password } });
    await col(db, "users").updateOne({ email: s.email }, { $set: { emailVerified: true, role: s.role } });
  }
  console.log(`Seeded ${env.MONGODB_DB}: 2 fixture stores, 1 fixture category, ${STAFF.length} staff accounts.`);
}

main()
  .catch(fail)
  .finally(() => closeMongoClient());
