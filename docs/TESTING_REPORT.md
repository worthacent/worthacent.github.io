# WorthACent — Testing Report

Rules: a test is marked **PASS** only if it was executed and passed. **NOT RUN** means not executed, with the reason given.
Environment: Windows 11, Node 26.15.0 locally (production target Node 24 LTS), Next 16.5.1, Vitest 5.1.2.

## Phase 1 — Foundation (2026-12-12)

| # | Check | Command | Expected | Actual | Status |
|---|---|---|---|---|---|
| 1 | MongoDB connection test | `npm run db:check` | Connects, pings, reports schema status | `.env.local` is **empty** (0 bytes), so the script stopped with `EnvError: MONGODB_URI is required; MONGODB_DB is required`. The error is clean and contains no secrets. | **NOT RUN.** Blocked on credentials |
| 2 | Collection creation and validator tests (13 cases of invalid direct writes) | `npm run test:integration` | All rejected with code 121 | The suite stopped in setup: "MONGODB_URI is not configured". Isolation guards loaded correctly. | **NOT RUN.** Blocked on credentials |
| 3 | Index verification (names, unique, TTL, partial; drift detection) | `npm run test:integration`, `npm run db:check` | Exact match | Same blocker | **NOT RUN.** Blocked on credentials |
| 4 | Repository integration tests (stores, categories, coupons, votes, verification, settings, clicks, audit, rate limit) | `npm run test:integration` | All pass | Same blocker | **NOT RUN.** Blocked on credentials |
| 5 | Unit tests (57 tests, 5 files) | `npm test` | All pass | 57/57 passed in each of 5 consecutive runs from a cold cache. **One earlier run failed**: all 5 files errored before any test ran with `TypeError: Cannot read properties of undefined (reading 'config')`, while a single-file run passed. It did not recur after renaming `vitest.config.ts` to `.mts`, which removed Vite's "ESM syntax loaded as CommonJS" warning. The root cause is not proven. Watch for recurrence. | **PASS** (with the note above) |
| 6 | ESLint | `npm run lint` | 0 errors, 0 warnings | 0 errors, 0 warnings (one unused-variable warning was fixed first) | **PASS** |
| 7 | TypeScript strict check | `npm run typecheck` (`next typegen && tsc --noEmit`) | 0 errors | 0 errors. The first run failed on `LayoutProps` because route types had not been generated after `.next/` was cleared. Fixed by adding `next typegen` to the script. | **PASS** |
| 8 | Production build | `npm run build` | Success | Compiled successfully, 2 static routes (`/`, `/_not-found`) | **PASS** |
| 9 | Security headers and trailing slash (production server) | `next start` + `curl` | Headers present, no `X-Powered-By`, `/x` → `/x/` | All 5 headers present, no `X-Powered-By`, `/some-path` returned **308** to `/some-path/` | **PASS** |
| 10 | Secret exposure scan | grep over tracked and untracked files plus `.next/static`, and `git check-ignore` | No real secrets | Only deliberately fake test values (`u:p@cluster.example.net`, `test-only-…`). `.env.local` is ignored. `.env.example` (placeholders only) is tracked. No server variable names in client bundles. | **PASS** |
| 11 | Dependency audit | `npm audit` | 0 vulnerabilities | 0 vulnerabilities | **PASS** |
| 12 | Script runtime (`tsx --conditions=react-server`) | `npm run db:check` | `server-only` modules load outside Next | They loaded, and execution reached env validation. The first attempt failed because a default import of `@next/env` is undefined under CommonJS. Fixed with the named import, as the Next docs advise. | **PASS** |

The table above records the first Phase 1 run, before credentials existed. It is kept as history. The current results are below.

## Phase 1 — Final validation run (2026-12-12, after Atlas was configured)

Atlas cluster: MongoDB server 8.0.40. Credentials were never printed. Every command output was filtered to redact connection strings.

| # | Check | Command | Actual | Status |
|---|---|---|---|---|
| F1 | Connection test | `npm run db:check` | Connected, `ping.ok=1`, server 8.0.40, database `worthacent_dev` | **PASS** |
| F2 | Schema initialization | `npm run db:init` | Run by the owner: "Schema matches code" | **PASS** (owner-run) |
| F3 | Validators and indexes match code (dev DB) | `npm run db:check` (read-only) | All 14 collections ✔, "Schema matches code" | **PASS** |
| F4 | Validator and index tests (13 invalid-write cases, exact index match, TTL and validator drift repair, idempotent init) | `npm run test:integration` | Included in F5 | **PASS** |
| F5 | Integration tests (schema plus repositories, including new guest-vote rate-limit and stale-record tests) | `npm run test:integration` | **48/48 passed**, 2 files, 58 s | **PASS** |
| F6 | Test isolation | read-only count script | `worthacent_dev`: 0 documents in every collection except `settings` (1 = seeded verification rules). `worthacent_test`: empty after teardown. No fixtures reached dev. | **PASS** |
| F7 | Dev permissions | `connectionStatus` | The user can do everything needed. **Its role is `atlasAdmin@admin`, much broader than needed** (see notes) | **PASS**, with a recommendation |
| F8 | Unit tests | `npm test` | **72/72**, 6 files, from both `d:\` and `D:\` cwds | **PASS** |
| F9 | Full suite | `node scripts/vitest.mjs run` from `d:\` | **120/120**, 8 files | **PASS** |
| F10 | ESLint | `npm run lint` | 0 errors, 0 warnings (before and after the D-026 config change) | **PASS** |
| F11 | TypeScript | `npm run typecheck` | 0 errors | **PASS** |
| F12 | Production build | `npm run build` | Compiled, 2 static routes | **PASS** |
| F13 | Dependency audit | `npm audit` | 0 vulnerabilities | **PASS** |
| F14 | Dependency compatibility | `engines` inspection, `npm ci`, `npm ls` | All `engines` ranges include Node 24. After the ESLint change (D-026), a clean `npm ci` prints **no peer warnings** and `npm ls` exits 0 with 0 invalid entries. The only remaining notice is npm's install-script allowlist (esbuild postinstall not run). It was there before, it is unrelated to peers, and it was left for the owner (tests and builds that use esbuild pass) | **PASS** |
| F14b | ESLint rule coverage after the change | probe file, then deleted | Fired: `@next/next/no-img-element`, `no-sync-scripts`, `react-hooks/rules-of-hooks`, `exhaustive-deps`, `jsx-a11y/alt-text`, `aria-props`, `role-has-required-aria-props`, `@eslint-react/no-missing-key`, `import-x/no-anonymous-default-export`, `@typescript-eslint/no-unused-vars`. Each hook problem was reported once | **PASS** |
| F15 | Node 24 runtime execution | owner-run on Node 24.24.0 | All checks passed (see the Node 24 section below) | **PASS** (owner-run, output reviewed) |
| F16 | Secret exposure | script comparing the actual `.env.local` values (URI, DB password, HASH_SECRET) against all 308 project files including `.next/` | 0 matches. The only credential-shaped strings are fake `example.net` fixtures in redaction tests. `.env.local` is git-ignored | **PASS** |
| F17 | No raw IPs stored | integration test, and `click_events` closed schema | Rate-limit keys contain neither the raw IP nor the session ID. Records expire ≤24 h. Raw-IP-shaped keys are rejected | **PASS** |
| F18 | Git diff review | `git status`, `git diff --stat` | 7 modified, 4 deleted (moved to `src/app`), all others new. No `.env.local`. Nothing committed | **PASS** |

### Vitest failure: root cause found
- **Symptom (intermittent before):** every file fails with `TypeError: Cannot read properties of undefined (reading 'config')` before any test runs.
- **Cause (reproduced twice):** on Windows, launching from a cwd with a lowercase drive letter (`d:\worthacent`, which some VS Code terminals produce) makes Vitest 5.1.2 load two copies of its runner. Run directly from `d:\`, 6/6 files fail. From `D:\`, 6/6 pass. The earlier "`.mts` rename fixed it" conclusion was wrong: the drive letter simply differed between runs.
- **Proof (module-load hook):** from `d:\\`, worker PID 28400 loaded `chunks/index.or9psege.js`, `index.camut2ng.js` and `index.d5jwoaqm.js` under both `file:///d:/` and `file:///D:/`. Node's ESM cache is case-sensitive by URL, so it creates two runner instances. From `D:\\`: 0 duplicates. This is a Vitest Windows path-normalization bug (same class as vitest#5251 and #6779). Vitest 5.1.2 is the latest version.
- **Fix (temporary workaround, D-027):** `scripts/vitest.mjs` relaunches Vitest with an uppercase drive cwd (D-027). The npm test scripts use it.
- **ERR_PACKAGE_PATH_NOT_EXPORTED:** a bug in the first version of that launcher. It called `require.resolve("vitest/vitest.mjs")`, but vitest's `exports` map does not export that subpath. It now reads the `bin` path from `vitest/package.json`, which is exported. **This was not a Node 26 problem.** Vitest 5.1.2 declares `^22.12.0 || ^24.0.0 || >=26.0.0`.

### Notes and recommendations
- **Least privilege:** create a dedicated Atlas user for this app with `readWrite` and `dbAdmin` on `worthacent_dev` and `worthacent_test` only, and use it in `.env.local` instead of an `atlasAdmin` user. Production gets its own user without access to the dev or test DBs.
- **Re-run after the ESLint change (same day):** lint, typecheck, build, audit (0), clean `npm ci`, unit 72/72 from `d:\\` and `D:\\`, integration 48/48, full suite 120/120 from `d:\\`, `db:check` "Schema matches code". All passed.
- **Node 24:** before deployment, run `npm ci && npm run lint && npm run typecheck && npm test && npm run test:integration && npm run build` under Node 24 (for example `nvm use 24`).

## Phase 1 — Node.js 24 LTS validation (2026-12-12, owner-run)

**Run by the owner** on their machine with **Node.js 24.24.0**, the production target line (D-014). That is ≥24.15.0, as jsdom 31 requires for Phase 2.
**Evidence status:** the owner's terminal output (PowerShell, `npm.cmd`) was **received and reviewed by the assistant** on 2026-12-12, after the Phase 1 checkpoint commit. It matches every result below.
- **Node version:** the output does not print it (no `node -v` was run). 24.24.0 is the owner's statement.
- **Audit:** N2 comes from `npm ci`'s built-in audit ("found 0 vulnerabilities"). No separate `npm audit` was run.
- **Details visible in the output:** 268 packages added. Unit: 6 files, 72 tests. Integration: repositories 26 and db-schema 22, 48 in total, 76.8 s. Build: Next.js 16.5.1 (Turbopack), 2 static routes. `db:check`: ping ok, MongoDB 8.0.40, 14/14 collections ✔, "Schema matches code".

| # | Check | Command | Result (owner-run, output reviewed) | Status |
|---|---|---|---|---|
| N1 | Clean dependency install | `npm ci` | Passed: 268 packages, 0 vulnerabilities. The esbuild install-script allowlist notice appeared again; as on Node 26, it did not affect any check. No script was approved and no policy changed | **PASS** |
| N2 | Dependency audit | `npm audit` | 0 vulnerabilities | **PASS** |
| N3 | ESLint | `npm run lint` | Passed | **PASS** |
| N4 | TypeScript | `npm run typecheck` | Passed | **PASS** |
| N5 | Unit tests | `npm test` | 72/72 | **PASS** |
| N6 | Integration tests | `npm run test:integration` | 48/48 | **PASS** |
| N7 | Production build | `npm run build` | Passed | **PASS** |
| N8 | MongoDB connection | `npm run db:check` | Passed | **PASS** |
| N9 | Collections, validators and indexes | `npm run db:check` | All 14 collections passed; schema matches code | **PASS** |

**Conclusion:** Phase 1 passes on both Node 26.15.0 (assistant-run, F1–F18) and Node 24.24.0 (owner-run, N1–N9). The ESLint (D-026) and Vitest launcher (D-027) changes are accepted. **Phase 1 is complete.**

### Pre-commit re-check (assistant, Node 26.15.0, before the Phase 1 checkpoint)
Since the last full run, only documentation and a comment in `scripts/vitest.mjs` changed. Re-check: lint ✔, typecheck ✔, all tests **120/120** ✔ (unit 72 and integration 48), build ✔, `db:check` "Schema matches code" ✔, `npm audit` 0 vulnerabilities ✔.
