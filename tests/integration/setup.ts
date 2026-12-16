/**
 * Integration-test environment. Isolation from real data works as follows:
 * 1. Load .env.test.local / .env.test / .env (Next's test-mode files).
 * 2. If MONGODB_URI is still unset, reuse the URI from .env.local.
 * 3. ALWAYS replace MONGODB_DB with MONGODB_TEST_DB (default "worthacent_test").
 * 4. Refuse to run unless that name ends in "_test" and differs from the dev database.
 * Tests drop only the collections they create, inside that test database.
 */
import { existsSync } from "node:fs";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });

const devDb = process.env.MONGODB_DB;
if (!process.env.MONGODB_URI && existsSync(".env.local")) {
  // Does not override variables that are already set.
  process.loadEnvFile(".env.local");
}
const devDbFromLocal = process.env.MONGODB_DB;

const testDb = process.env.MONGODB_TEST_DB || "worthacent_test";
if (!/_test$/.test(testDb) || testDb === devDb || testDb === devDbFromLocal) {
  throw new Error(`Refusing to run integration tests: test database "${testDb}" must end in "_test" and differ from the dev database.`);
}
process.env.MONGODB_DB = testDb;

if (!process.env.HASH_SECRET) {
  // Test-only secret. Never used outside the test process.
  process.env.HASH_SECRET = "test-only-hash-secret-0123456789abcdef0123456789";
}

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is not configured. Add it to .env.local (or .env.test.local) to run integration tests.");
}

// Phase 7 (D-071): test-only account settings. Emails go to the in-memory outbox: nothing is sent.
process.env.BETTER_AUTH_SECRET = "test-only-better-auth-secret-0123456789abcdefghij";
process.env.BETTER_AUTH_URL = "http://127.0.0.1:3999";
process.env.EMAIL_TRANSPORT = "outbox";
delete process.env.BETTER_AUTH_TELEMETRY;
