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

## Phase 2 — Branding and global layout (2026-12-12, assistant-run)

Environment: Windows 11, **Node 26.15.0**, Next 16.5.1 (Turbopack), Vitest 5.1.2 with jsdom 31.2.0, Playwright 1.66.0 on **installed Microsoft Edge** (`channel: "msedge"`), @axe-core/playwright 4.14.1. Phase 2 has **not** been run on Node 24 yet. jsdom needs Node ≥24.15 on the 24 line, and 24.24.0 qualifies.

### Summary (final run, after all fixes)

| # | Check | Command | Result | Status |
|---|---|---|---|---|
| P2-1 | ESLint | `npm run lint` | Exit 0, 0 errors, 0 warnings | **PASS** |
| P2-2 | TypeScript | `npm run typecheck` | Exit 0 | **PASS** |
| P2-3 | Unit tests | `npm test` | **102/102** (72 Phase 1 + 30 new: nav config and routes 6, helpers 2, contrast pairs 22) | **PASS** |
| P2-4 | Component tests (jsdom) | `npm run test:component` | **35/35**: DisclosureMenu 11, SearchCombobox 10, header, footer and dialog 14 | **PASS** |
| P2-5 | Integration tests (test DB `*_test`) | `npm run test:integration` | **63/63** (48 Phase 1 + 15 new for the two endpoints) | **PASS** |
| P2-6 | Production build | `npm run build` | Exit 0. Routes: `/`, `/_not-found`, `/icon.svg` (static), `/api/nav/stores`, `/api/search/stores` (dynamic). **No `/dev` route** | **PASS** |
| P2-7 | Browser tests (dev + prod) | `npm run build && npx playwright test` | **39/39**: dev 27, prod 12. 0 flaky, 0 skipped | **PASS** |
| P2-8 | Dependency audit | `npm audit` | 0 vulnerabilities | **PASS** |
| P2-9 | Database schema unchanged | `npm run db:check` | "Schema matches code" | **PASS** |
| P2-10 | Lighthouse | — | Not an approved dependency (D-039). Manual method approved (D-043); **deferred by the owner until the complete homepage exists (Phase 3)** | **DEFERRED** |
| P2-11 | Node 24 run of Phase 2 | owner-run, 2026-12-14 | 260/260 (see the final section below) | **PASS** |

After the final full run, one change was made: the search placeholder was shortened (D-037). Lint (no warnings), typecheck, unit tests (102/102), component tests (35/35) and the dev browser suite (27/27) were re-run after it and passed. The production suite is unaffected, because the search field is not rendered in production.

### Functionality (browser, dev showcase, sample data)

| Area | What was verified | Status |
|---|---|---|
| Menus | No hover-open. Click toggles. Enter, Space and ArrowDown open. Esc closes and returns focus. Outside click, focus-out and link-follow close. One menu open at a time. Route change closes | **PASS** |
| Stores panel | 27 tabs (A–Z, #). Left/Right/Home/End select. Per-letter list. Empty letter shows "No published stores under “Q” yet." API mode fetches `/api/nav/stores/?letter=a`. Error state with retry (component test) | **PASS** |
| Categories / Holidays | At most 4 subcategories per parent. Keyboard order. "All categories". Holidays as a single column | **PASS** |
| Submit + | Order: Add a Hot Deal, Write a Review, Submit a Coupon, with the §9 URLs | **PASS** |
| Account | Signed-in preview shows the account menu instead of Sign in, on desktop and in the mobile menu | **PASS** |
| Search | Prefix suggestions, arrow keys with `aria-activedescendant`, Enter opens the store or the results page, encoded query, honest no-match text, Esc behavior, 64-character limit, 503 shows an error | **PASS** |
| Mobile | Full-screen menu (☰/✕) and full-screen search, at 320 and 390. Tab stays inside the dialog. Esc closes and focus returns to ☰ | **PASS** |
| Footer | Accordions below 768px (`aria-expanded`), columns from 768px, A–Z row | **PASS** |
| Dialog / Toast / Skip link | Esc and backdrop close it, focus returns, scroll lock. Toast in a polite live region. Skip link focuses `#content` | **PASS** |

### Production (`next start`)

| Check | Result | Status |
|---|---|---|
| `/dev/components/`, `/dev/components`, `/dev/` | 404 | **PASS** |
| Home at 320, 390, 768, 1024 and 1440 | No horizontal overflow. Only links are `/` (logo) and `#content` (skip link). No buttons. Header targets ≥44px | **PASS** |
| Planned routes `/stores/`, `/deals/`, `/login/`, `/submit-deal/`, `/store/sample/` | 404 | **PASS** |
| Metadata | `robots: noindex, nofollow`, `lang="en-US"`, title "WorthACent: Every cent counts." | **PASS** |
| Unknown URL | Status 404, header and footer shown, noindex, axe clean | **PASS** |
| Security headers, `/icon.svg` | `nosniff`, referrer policy, frame protection present. SVG served as `image/svg+xml` | **PASS** |

### Accessibility

| Scan (axe-core, tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa) | Violations |
|---|---|
| Showcase 1440px: page, open Stores menu, open search list | **0** |
| Showcase 390px: page, open full-screen menu | **0** |
| Showcase: open dialog | **0** |
| Production home 390px and 1440px | **0** |
| Production 404 page 390px and 1440px | **0** |

- **Best-practice rules (not WCAG):** production home has 0. The showcase has `landmark-unique` (it intentionally shows two header previews, each with a "Main" nav) and `region` (the development banner sits outside landmarks). Both exist only in the showcase.
- **Contrast:** 22 token pairs pass in the unit test. The test found that `muted` on `bg-alt` (4.43:1) and `border-control` on `bg-alt` (2.85:1) fail, so the search placeholder now uses `muted-strong` and controls are never placed on `bg-alt`.
- **Touch targets:** ≥44px in the mobile header, mobile menu, mobile footer and production header.
- **Manual:** a keyboard-only walkthrough was automated in Playwright: Tab, Enter, arrows, Esc and skip link. Screen-reader testing with NVDA, JAWS or VoiceOver was **NOT RUN**; it needs a person.

### Defects found by the tests and fixed
1. **Menu group re-opened a menu on navigation:** a stale state write. Fixed with a functional update (D-038).
2. **Letter-tab accessible name lost a space** ("Stores starting withQ"). Fixed with an explicit `aria-label` (D-038).
3. **Header overflowed by 11px at 1024px.** Fixed: the inline search box now starts at 1280px (D-037).
4. **Logo link target was 32px tall.** Now 44px.
5. **Duplicate `id="content"`** in the showcase (a section id clashed with the skip-link target). Renamed.
6. **Focus left the native modal dialog** on Tab in Chromium. Fixed: Tab now wraps inside the dialog (D-038).
7. **Contrast:** search placeholder on `bg-alt`, see above.
8. **Pagination** could show "…" for a single hidden page. Fixed.
9. **ESLint:** `set-state-in-effect` in the combobox and Stores panel. Refactored so the state is derived.
10. **Rate-limit test queried a non-existent field,** so an assertion passed for the wrong reason. Fixed to query `_id`.

### Notes
- **Hydration warning in dev during Playwright runs:** a `style="caret-color: transparent"` attribute appears on inputs before hydration. Our code never sets `caret-color`, and the Playwright bundle references it, so the test tooling is the likely source; this is not confirmed. **Resolved in review round 1:** confirmed as Playwright's screenshot caret hiding acting before hydration, and fixed in the tests (D-042).
- **Screenshots:** 31 PNGs in `docs/screenshots/phase2/`, made by the Playwright run. `showcase-*` and `desktop-*`/`mobile-*` show the dev showcase with labelled sample data. `prod-*` show the production build.

## Phase 2 — Owner review round 1 (2026-12-12, assistant-run, Node 26.15.0)

Changes: D-041 (tablet footer, mobile menu order, View all stores, account menu height and Sign out, search width, name truncation) and D-042 (hydration warning).

| # | Check | Command | Result | Status |
|---|---|---|---|---|
| R1-1 | ESLint | `npm run lint` | Exit 0, 0 problems | **PASS** |
| R1-2 | TypeScript | `npm run typecheck` | Exit 0 | **PASS** |
| R1-3 | Unit | `npm test` | 102/102 | **PASS** |
| R1-4 | Component (jsdom) | `npm run test:component` | **38/38** (3 new: mobile order, View all stores, Sign out) | **PASS** |
| R1-5 | Integration (`*_test` DB) | `npm run test:integration` | 63/63 | **PASS** |
| R1-6 | Production build | `npm run build` | Exit 0. Routes unchanged, no `/dev` route | **PASS** |
| R1-7 | Playwright (Edge) | `npx playwright test` | **52/52**: dev 38, prod 14. 0 flaky, 0 skipped | **PASS** |
| R1-8 | Hydration warnings in the dev-server log during R1-7 | count of "hydrated but" | **0** (previously several per run) | **PASS** |
| R1-9 | Audit / schema | `npm audit`, `npm run db:check` | 0 vulnerabilities / "Schema matches code" | **PASS** |
| R1-10 | Lighthouse | — | Manual DevTools method approved by the owner afterwards (D-043). Owner-run, **preliminary** for Phase 2 and repeated after Phase 3. See the performance measurement below | **NOT RUN (owner to run)** |
| R1-11 | Node 24.24.0 | — | Owner-run, 2026-12-14: see the final section below | **PASS** |

**New browser tests (all PASS):**
- **Footer at 768 and 1023px:** the brand is above the groups, and the groups sit in exactly 2 columns and are expanded. At 1024px there are 4 columns. No overflow.
- **Mobile menu link order** matches D-041.
- **Stores menu:** "All stores starting with “A”" goes to `/stores/a/` and "View all stores" to `/stores/`.
- **Account menu at 1280×420:** the panel fits the viewport, scrolls inside, and keyboard End focuses Sign out, which is in view. The same check passes at 1440×900, where the panel does not need to scroll.
- **Search width at 1280 and 1440px:** signed-in and signed-out differ by ≤1px. The long name is visibly truncated, there is no overflow, and Submit stays inside the header.
- **Signed-in mobile menu at 390px:** Sign out is present, there is no overflow, and targets are ≥44px.
- **Hydration regression test:** passed 3/3 from a cold dev build.

**Responsive (320, 390, 768, 1024, 1440):** no horizontal overflow on the showcase or the production home page. The header layout is correct at each width. The tablet footer was also checked at 1023px.

**Accessibility (axe, WCAG 2.2 A/AA):**
- 0 violations on the showcase at 1440px (page, open Stores menu, open search list), at 390px (page, open mobile menu) and with the dialog open.
- 0 violations on production home at 390 and 1440px, and on the 404 page.
- Best-practice findings exist only in the showcase (two header previews, the development banner); there are none in production.

**Performance measurement (production build, `tests/e2e/prod/performance.spec.ts`). NOT a Lighthouse score:**

| Profile | TTFB | FCP | LCP | CLS | Requests | Transfer | JS | Fonts | CSS |
|---|---|---|---|---|---|---|---|---|---|
| Mobile 390px, 150 ms RTT, 1.6 Mbps, 4× CPU | 154 ms | 864–1288 ms (two runs) | same as FCP | 0 | 13–14 | 218 KB | 158 KB | 47 KB | 8 KB |
| Desktop 1440px, unthrottled, local | 7 ms | 76 ms | 76 ms | 0 | 14 | 218 KB | 158 KB | 47 KB | 8 KB |

Both meet the Core Web Vitals "good" thresholds (LCP ≤2.5 s, CLS ≤0.1), which the test asserts. The JavaScript is almost all the Next.js/React runtime; the page itself ships little code.

**Optional manual Lighthouse, no installation (Edge's built-in DevTools panel):**
1. `npm.cmd run build`, then `npm.cmd run start`.
2. In Edge, open `http://localhost:3000/` in an InPrivate window, so extensions don't skew results.
3. Press F12, open the **Lighthouse** tab, choose Mode **Navigation**, Device **Mobile**, and categories Performance, Accessibility, Best practices and SEO. Click **Analyze page load**.
4. Expect SEO to flag `noindex`: it is intentional while `SITE.indexable` is false (D-036).

### Node.js 24.24.0 validation commands (owner, Windows PowerShell)

Uses the Node 24.24.0 already on your machine. Nothing is downloaded. Run from a new PowerShell window:

```powershell
Set-Location D:\worthacent
# If you switch versions with nvm-windows, first run: nvm use 24.24.0
node --version              # must print v24.24.0
npm.cmd --version
npm.cmd ci
npm.cmd audit
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:component
npm.cmd run test:integration
npm.cmd run build
npm.cmd run db:check
npx.cmd playwright test     # uses installed Microsoft Edge; starts dev (3100) and production (3200) servers itself
```

Notes:
- `npm.cmd ci` reinstalls `node_modules`. The esbuild install-script notice may appear again, as in Phase 1. Do not approve it.
- `npx.cmd playwright test` needs ports 3100 and 3200 free, and the `npm.cmd run build` output from the step before it.
- Integration tests use only the `*_test` database (D-013).

## Phase 2: owner's validation run and rate-limit test fix (2026-12-13)

**Owner-run results (as reported):** ESLint PASS, TypeScript PASS, unit 102/102, component 38/38, **integration 62/63**. Build, Playwright, audit and db:check results were not included. The output did not include `node --version`, so **Node 24.24.0 is not yet verified** for Phase 2 (P2-11 and R1-11 stay NOT RUN).

**Failure:** `tests/integration/public-api.test.ts` > "rate-limits per hashed client IP behind a trusted proxy, storing no raw IP", `expected 200 to be 429`, 19,205 ms.

**Investigation (Node 26.15.0, assistant-run):**

| Step | What was checked | Finding |
|---|---|---|
| 1 | Test run alone, launched at :15.9 | PASS. The test ran ~:37 to :56, inside one clock minute |
| 2 | Test run alone, launched at :30 so that it crosses a minute boundary | **FAIL, `expected 200 to be 429`, 19,862 ms**: reproduced |
| 3 | Window logic (`src/lib/security/rate-limit.ts`) | Fixed windows: `floor(now / 60 s)`, record id `key:windowStart`. 61 requests split across two windows cannot reach 61 in either |
| 4 | Counter, expiry, concurrency | `findOneAndUpdate` with `$inc` and upsert (atomic), duplicate-key retry, `expiresAt` = window end, TTL index `window_ttl`. Correct |
| 5 | Identifier | HMAC of the trusted-proxy IP with purpose `ratelimit-ip:<UTC day>`. Same client, same key for the whole day. The day changes only at UTC midnight, which is also a window boundary |
| 6 | Conclusion | **A nondeterministic test, not an application defect.** No application code was changed (D-049) |

**Fix:** controlled time in the test, plus 5 boundary regression tests (D-049). After the fix, the run launched at :30 that failed before **passed** (20,234 ms).

**jsdom message "Not implemented: navigation to another Document":** printed only by `disclosure-menu.test.tsx` > "closes when a link in the panel is followed". Running that test alone prints it, and running the other 10 tests in the file does not. The test clicks a plain `<a href="/b/">`. jsdom does not implement navigation to another document, so it logs this instead of navigating. The test checks that the menu closes, not the navigation. **This is an expected jsdom limitation, not a failure.**

**Full re-run after the fix (Node 26.15.0):**

| Check | Result | Status |
|---|---|---|
| ESLint | Exit 0 | **PASS** |
| TypeScript | Exit 0 | **PASS** |
| Unit | 102/102 | **PASS** |
| Component | 38/38 (the jsdom message above appears once) | **PASS** |
| Integration | **68/68** (63 + 5 new boundary tests) | **PASS** |
| Production build | Exit 0. Routes `/`, `/_not-found`, `/icon.svg`, `/api/nav/stores`, `/api/search/stores` | **PASS** |
| Playwright (Edge) | 52/52 | **PASS** |
| npm audit | 0 vulnerabilities | **PASS** |
| db:check | "Schema matches code" | **PASS** |
| Node 24.24.0 | Owner to re-run with `node --version` in the output | **NOT RUN** |

## Phase 2: owner's Node.js 24.24.0 run and test timeouts (2026-12-14)

**Owner-run on Node.js 24.24.0** (`node --version` printed `v24.24.0`, npm 11.21.3): `npm ci` added 313 packages, 0 vulnerabilities (the esbuild install-script notice appeared, not approved). `npm audit` 0, ESLint PASS, TypeScript PASS, unit 102/102, component 38/38 (with the expected jsdom message), **integration 67/68**: the D-049 rate-limit test timed out at 30,000 ms. All 5 D-049 boundary tests passed. Build, Playwright and db:check were not reached in that output.

**Investigation and fix:** see D-050. Temporary measurement files were used and deleted. They touched only the `*_test` database.

| Measurement | Result |
|---|---|
| Ping (20×) | median 137 ms, max 145 ms |
| 61 requests, real clock | 17.2 s and 17.8 s, 121 commands (61 findAndModify, 60 find), last status 429 |
| 61 requests, controlled clock | 17.3 s, same commands, last status 429 |
| Past-dated counter in `rate_limits` (test DB) | deleted by TTL **2.6 s** after insertion; a future-dated one was kept |
| Schema operations, normal conditions | create 166 ms, createIndex 173 ms, collMod 140 ms, drop 140 ms; initDatabase (empty) 12.4 s, again 9.7 s; verifyDatabase 2.1 s |
| Same, during a temporary slowdown | verifyDatabase 10.9 s, index check 12.3 s, 4 initDatabase tests over 30 s |

**Re-run after the fix (Node 26.15.0):**

| Check | Result | Status |
|---|---|---|
| ESLint / TypeScript | Exit 0 / Exit 0 | **PASS** |
| Unit / Component | 102/102 / 38/38 | **PASS** |
| D-049 test alone | 17.3 s | **PASS** |
| Integration, full suite, run 1 | **68/68** (rate-limit test 20.6 s, TTL drift 24.0 s) | **PASS** |
| Integration, full suite, run 2 | **68/68** (rate-limit test 18.6 s, TTL drift **30.7 s**) | **PASS** |
| Build | Exit 0, same 5 routes | **PASS** |
| Playwright (Edge) | 52/52 | **PASS** |
| npm audit / db:check | 0 / "Schema matches code" | **PASS** |
| Node 24.24.0 | Owner to re-run with these changes | **PENDING** |

Before these changes, one integration run (Node 26) failed "limits by IP across sessions" (35 vs 30) and another hit the temporary slowdown. Both are explained above.

## Phase 2: final Node.js 24.24.0 validation, completion (2026-12-14)

**Owner-run on Node.js 24.24.0, npm 11.21.3, with the D-049 and D-050 test fixes (as reported by the owner):**

| # | Check | Result | Status |
|---|---|---|---|
| N24-1 | Clean install (`npm ci`) | Passed. esbuild install-script notice not approved | **PASS** |
| N24-2 | `npm audit` | 0 vulnerabilities | **PASS** |
| N24-3 | ESLint | Passed | **PASS** |
| N24-4 | TypeScript | Passed | **PASS** |
| N24-5 | Unit | 102/102 | **PASS** |
| N24-6 | Component | 38/38 | **PASS** |
| N24-7 | Integration (`*_test` DB) | 68/68 | **PASS** |
| N24-8 | Playwright (Edge) | 52/52 | **PASS** |
| N24-9 | **Total automated tests** | **260/260** | **PASS** |
| N24-10 | MongoDB connection, 14 collections verified, schema matches code | Passed | **PASS** |
| N24-11 | Production build | The owner's message did not include the build output. The assistant ran `npm run build` with the same local Node.js 24.24.0 (`node --version` v24.24.0, npm 11.21.3, nothing downloaded): **exit 0**. Routes `/`, `/_not-found`, `/icon.svg`, `/api/nav/stores`, `/api/search/stores`, no `/dev` | **PASS** |

**Lighthouse:** deferred by the owner until the complete homepage exists, so it is run after Phase 3 (manual DevTools method, D-043).

**Conclusion:** Phase 2 passes on Node 26.15.0 (assistant-run) and Node 24.24.0 (owner-run tests, plus an assistant-run build). The owner approved D-049 and D-050 and approved completion. **Phase 2 is complete.**

