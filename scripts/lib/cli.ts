/**
 * Shared helpers for CLI scripts. Run with:
 *   tsx --conditions=react-server scripts/<name>.ts
 * The react-server condition lets `server-only` modules load outside Next.
 */
import { loadEnvConfig } from "@next/env";
import { safeErrorMessage } from "@/lib/errors";

/** Loads .env.local / .env like `next dev` does (development mode). */
export function loadEnv(): void {
  loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });
}

/** Prints an error with any credentials removed, then sets a failing exit code. */
export function fail(err: unknown): void {
  console.error(`\n✖ ${safeErrorMessage(err, [process.env.MONGODB_URI, process.env.HASH_SECRET])}`);
  process.exitCode = 1;
}
