/**
 * TEMPORARY WORKAROUND (D-027). Remove when Vitest fixes Windows drive-letter
 * normalization upstream. To check: run `node node_modules/vitest/vitest.mjs run`
 * from a lowercase-drive cwd (e.g. "d:\\worthacent"). If all files pass, set the
 * package.json test scripts back to `vitest run ...` and delete this file.
 *
 * Launches Vitest from a working directory with an UPPERCASE Windows drive
 * letter.
 *
 * Why: with Vitest 5.1.2 on Windows, starting from "d:\..." (lowercase, which
 * VS Code terminals can produce) loads two copies of the Vitest runner, and
 * every test file fails with "Cannot read properties of undefined (reading
 * 'config')". Starting from "D:\..." works. Reproduced 2026-12-12; see
 * docs/TESTING_REPORT.md. The fix must run BEFORE Vitest loads, so it cannot
 * live in vitest.config.mts.
 *
 * The CLI path is taken from vitest's package.json "bin" field. "vitest.mjs"
 * is not in the package "exports" map, so require.resolve("vitest/vitest.mjs")
 * throws ERR_PACKAGE_PATH_NOT_EXPORTED; "./package.json" is exported.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const cwd = process.cwd().replace(/^([a-z]):/, (_m, d) => `${d.toUpperCase()}:`);
const require = createRequire(join(cwd, "package.json"));
const pkgJsonPath = require.resolve("vitest/package.json");
const { bin } = require(pkgJsonPath);
const vitestBin = join(dirname(pkgJsonPath), typeof bin === "string" ? bin : bin.vitest);

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
