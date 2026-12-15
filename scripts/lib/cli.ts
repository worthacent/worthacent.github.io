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

/** Minimal `--name value` / `--flag` parser. Unknown options are errors. */
export function parseArgs(argv: string[], spec: { values: string[]; flags: string[] }): { values: Record<string, string>; flags: Set<string> } {
  const values: Record<string, string> = {};
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const name = arg.replace(/^--/, "");
    if (!arg.startsWith("--")) throw new Error(`Unexpected argument "${arg}"`);
    if (spec.flags.includes(name)) flags.add(name);
    else if (spec.values.includes(name)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`--${name} needs a value`);
      values[name] = v;
    } else throw new Error(`Unknown option --${name}`);
  }
  return { values, flags };
}

/**
 * Write confirmation: `--confirm <database name>` must match MONGODB_DB. In an
 * interactive terminal the name can be typed instead; otherwise the write is refused.
 */
export async function confirmDatabase(dbName: string, confirm: string | undefined): Promise<boolean> {
  if (confirm !== undefined) return confirm === dbName;
  if (!process.stdin.isTTY) return false;
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`Type the database name (${dbName}) to write to it: `);
    return answer.trim() === dbName;
  } finally {
    rl.close();
  }
}
