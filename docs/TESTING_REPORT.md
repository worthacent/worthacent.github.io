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


## Phase 3 — Homepage (2026-12-14, assistant-run)

Every number below comes from a real run. Nothing was skipped or marked as passed without running.

### Summary

| Check | Node 26.15.0 | Node 24.24.0 |
|---|---|---|
| `npm run lint` | exit 0 | exit 0 |
| `npm run typecheck` | exit 0 | exit 0 |
| Unit (Vitest) | 146/146 | in `test:all` |
| Component (Vitest, jsdom) | 48/48 | in `test:all` |
| Integration (`*_test` database) | 79/79 | in `test:all` |
| `npm run test:all` | (projects run separately) | 273/273 |
| `npm run build` | exit 0, `/` partial prerender | exit 0 |
| Playwright (dev + prod, Edge) | 63/63 | 63/63 |
| `npm audit` | 0 vulnerabilities | not rerun |
| `npm run db:init` (dev database) | indexes created, 2 validators updated, nothing dropped | not rerun |
| `npm run db:check` | schema matches code | schema matches code |
| `docs/MASTER_PROMPT.md` | unchanged (`git diff` clean) | |

New tests: `tests/unit/home.test.ts`, `tests/unit/import.test.ts`, `tests/component/home.test.tsx`, `tests/integration/home-and-import.test.ts`, `tests/e2e/dev/home-preview.spec.ts`. The production spec was updated for the new H1, title and description.

The first `db:init` attempt failed with `MongoServerSelectionError` (network timeout to Atlas). An immediate retry succeeded. Nothing was written by the failed attempt.

### Functionality covered

- **Queries (integration):**
  - Empty database → no sections.
  - Only published stores, coupons and deals appear; drafts, expired items and draft stores are excluded.
  - Pending community evidence is not verification.
  - Coupon codes never appear in homepage data.
  - Live counts are correct.
  - Deal discount is computed from the prices.
  - Deals without an approved image stay out of Hottest Picks.
  - Invalid stored settings fall back to defaults.
  - `recomputeStoreStats` handles staleness after 30 days.
- **Import (integration):**
  - A dry run writes nothing.
  - Apply order is categories → stores → coupons → deals, with references inside the same file.
  - Coupons start unverified with source `import`.
  - One audit entry per record, with no codes in audit logs.
  - Store stats are recomputed.
  - A second run skips existing records.
  - `--update` changes only filled-in, changed columns.
  - Coupon update by `offer_id`.
  - Error rows: in-file duplicates, unknown store, domain conflict, `offer_id` without `--update`, unknown columns. With any error, apply refuses and nothing is written.
- **Import (unit):**
  - RFC 4180 CSV parsing.
  - Field rules: https only, approved image hosts, ISO date-times with a time zone in the future, dollars converted to cents without floating point, discount and offer type consistency.
  - Refused entities: reviews, verifications, votes, statistics.
  - Templates match the documented columns.
- **Ranking, labels, visibility, JSON-LD (unit):**
  - Groups are never compared across units.
  - Pinned offers come first; at most one offer per store.
  - Counts are never rounded up.
  - Activity wording keeps verification, feedback and new offers apart.
  - Thresholds hide sections.
  - Expired items are removed at request time.
  - Zero statistics are hidden.
  - No JSON-LD without a canonical URL; `<` is escaped.
- **Components:**
  - APG tabs keyboard behaviour (manual activation).
  - Carousel controls.
  - `RelativeTime` renders an absolute date on the server.
  - Empty production state has no sections, links or buttons.
  - The full preview renders sections in §8 order with one h2 each.
  - No action buttons while store pages do not exist.
- **Browser (dev `/dev/home/`):**
  - At 320, 390, 768, 1024 and 1440 px: no horizontal overflow, all targets at least 24 px, full-page screenshots.
  - Empty state shows the hero only.
  - Section order is correct.
  - Keyboard tabs work.
  - Carousel buttons disable at the ends.
  - No codes in the HTML.
- **Browser (production build):**
  - Hero only, from the empty development database (read-only).
  - Title and description are correct; no JSON-LD.
  - `/dev/home/` returns 404.
  - Planned routes (including `/deal/…/`, `/blog/`, `/research/`) return 404.
  - Only `/` and `#content` links exist; no buttons.

### Defects found by the tests and fixed

1. **Ranking value score was rank-based.** With two offers, 25% vs 20% became 1 vs 0, so a restricted, older offer beat a clean, freshly verified one. It is now proportional to the group maximum (D-052).
2. **`truncateAtWord` dropped a word** that ended exactly at the limit. Fixed.
3. **Target sizes below 24 px.** "Read full review" links were 20 px tall and compact guide title links 17 px tall. Both are now at least 24 px.

### Accessibility

- axe WCAG 2.2 A/AA: 0 violations on the production home (390 and 1440 px), on `/dev/home/` in both the full and empty states (390 and 1440 px), and on the Phase 2 showcase.
- Best-practice findings on `/dev/home/` only:
  - `region`: the dev-only "synthetic sample data" banner sits outside a landmark.
  - `landmark-unique` at 1440 px: the same header finding as the Phase 2 showcase.
- Production home: no best-practice findings.

### Performance (Playwright measurement, not Lighthouse)

Production home with the empty database:

| Run | TTFB | FCP | LCP | CLS | Requests | Transfer |
|---|---|---|---|---|---|---|
| 390 px, throttled | 154 ms | 1468 ms | 1468 ms | 0 | 13 | 226.5 KB (JS 160.3) |
| 1440 px, unthrottled | 7 ms | 132 ms | 132 ms | 0 | 13 | 226.5 KB |

Lighthouse is a manual owner run (D-043). The complete homepage can only be measured with real data or through the dev preview; dev-mode numbers are not representative.

### Not run

- The import CLI against the development database: the dry-run check was blocked by the session's safety rules. The same plan/apply code is covered by the integration tests on `*_test`.
- Lighthouse (manual).

## Phase 3: owner review round 2 (2026-12-14, assistant-run, Node.js 24.24.0)

All results below were produced in this session with Node.js 24.24.0 (npm 11.21.3) from `C:\Users\Hp\node-v24.24.0-win-x64\...` placed first on PATH. Changes: D-053.

### Results

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | clean (exit 0). `.next-e2e/**` added to the ignores: before that, all 7,055 findings were in that generated folder |
| Typecheck | `npm run typecheck` | clean |
| Unit + component + integration | `npm run test:all` | **289/289** passed, 17 files |
| Production build | `npm run build` | exit 0. Routes: `/` (partial prerender), `/_not-found`, `/api/nav/stores`, `/api/search/stores`, `/icon.svg`. No `/dev/*` route |
| Browser tests | `npx playwright test` (Edge) | **69/69** passed (dev 54, prod 15) |
| Dependencies | `npm audit` | 0 vulnerabilities |
| Database schema | `npm run db:check` | "Schema matches code" |
| Requirements file | `git diff docs/MASTER_PROMPT.md` | unchanged |

### New or changed tests (round 2)

- **Unit:** `activityTone` (success / danger / warning / neutral / info); count formatting (exact below 1,000,000); fixtures: one source, with the same numbers in every section, the production eligibility rules, icons matching product titles, long names and ≥5 discount types; How We Verify: every status and step, numbers taken from the rules, no automation or guarantee claims.
- **Component:** `ShowMoreList` (hidden-on-mobile classes, `aria-expanded`/`aria-controls`, toggling); a failed check uses the red style, not green; the out-of-date badge is amber; the statistics show exact counts; How We Verify headings; Show more buttons in the full preview.
- **Integration (test database):** "Popular verified stores" and "Stores by category" report the same live counts for the same store; a store with 40 coupons (30 verified) is counted in full.
- **Browser (dev preview):**
  - 390px shows the mobile counts (4/3/4/3/4/5), and Show more works by keyboard (Enter, focus kept, `aria-expanded` updated).
  - 1440px shows everything (5 activity rows) with no Show more button.
  - 320px: the search placeholder fits (text width measured against the input's content box), and long store names stay inside their cards.
  - The footer A–Z is hidden on the homepage and present on `/dev/components/`.
  - No console or hydration errors.
- **Browser (production):** the approved title and description; no canonical link or JSON-LD while noindex; no synthetic preview text anywhere and no console errors; `/dev/home/` and `/dev/components/` return 404.

### Defects found and fixed in round 2

- **Failed checks were green:** the class helper concatenates rather than merges classes, so the success background won. Fixed with explicit tone mapping, and covered by a component test.
- **320px placeholder clipped:** "Search stores" measured 104.2px against 102px of room. Fixed with a smaller hero icon and padding below 640px (now passes).
- **Stale CSS in a long-running `next dev`:** a dev server started before the new components existed served CSS without their new utility classes (`max-md:hidden`, the `:has()` rule). As a result, 4 browser tests failed against it, and the page looked broken at 390px. The production build CSS contained the rules. Not an application defect; **restart `next dev` after pulling these changes.** Tests now use their own dev server and build folder (`.next-e2e`, port 3100).

### Database scalability (isolated benchmark database)

`npm run bench:home` seeds **labelled BENCH FIXTURE data** into `worthacent_bench_test`. The script refuses any database name that does not end in `_test` or that equals `MONGODB_DB`. The run used 2,000 stores, 19,161 coupons, 6,710 verification records, 5,000 votes, 3,000 deals, 2,000 click events and 500 reviews. It measures `loadHomeData()` (median of 5 runs), every database command (MongoDB command monitoring), explain plans and payload size. The benchmark database was **dropped** afterwards (`npm run bench:home -- --drop`). The development database was only read, never written.

| | Before (round 1 queries) | After (round 2) |
|---|---|---|
| `loadHomeData` median (min–max) | 2,470 ms (2,409–2,537) | **1,380 ms** (1,014–1,776) |
| Database commands per load | 36 | 35 |
| Store aggregates | OR plan, 16,744 docs examined for 835 | IXSCAN `store_active`, 915 examined for 835 |
| Featured-coupon candidates | 7,406 docs examined, in-memory SORT | IXSCAN `best_candidates`, 68 examined for 60 |
| Statistics | `$lookup` per coupon (critical path) | grouped by store first, one `$lookup` per store |
| Homepage data payload | 32 KB | 32 KB |

- Every homepage query uses an index scan. Plans after the change: verified ranking `verified_ranking`, featured stores `home_featured` (stores), category `category_listing`, deals `featured_latest` / `latest`, activity `latest_published` / `live_feed` / `recent_feedback`, reviews `latest_approved`.
- **No N+1:** store documents are fetched in one batched query per render, shared across sections by a per-render memo. Category tabs make one indexed query per tab (at most 16, in parallel).
- The remaining slowest commands are the coupon aggregates (507 / 372 / 328 ms over a remote connection). The statistics count grows with the number of active coupons. The homepage cache (refreshed every 5 minutes) means one request pays this at most once per period. **Recommendation:** precomputed counters before the catalogue passes roughly 100,000 active coupons.
- The `home_featured` **coupons** index is no longer used by the homepage. Removing it needs owner approval.

### Performance (Playwright + Edge measurement, NOT Lighthouse)

The method is the same as `tests/e2e/prod/performance.spec.ts`: 390px uses 150 ms RTT, 1.6 Mbps and 4× CPU; 1440px is unthrottled. The cache is disabled for each run, and the figures are medians.

| Page | View | TTFB | FCP = LCP | CLS | HTML transferred (decoded) | Total transferred | DOM nodes |
|---|---|---|---|---|---|---|---|
| Production, **empty** dev database (5 runs) | 390 throttled | 158 ms | 1,172 ms | 0 | 9.5 KB (45 KB) | 227 KB | 79 |
| | 1440 | 27 ms | 288 ms | 0 | | 227 KB | |
| Production, **populated** isolated benchmark database (5 runs) | 390 throttled | 162 ms | 1,864 ms | 0 | 26.7 KB (348 KB) | 244 KB | 1,607 |
| | 1440 | 29 ms | 628 ms | 0 | | 244 KB | |
| **Dev preview** `/dev/home/`, `next dev` (3 runs) | 390 throttled | 920 ms | 3,820 ms | 0.003 | 58.6 KB (522 KB) | 969 KB (JS 853) | 2,125 |
| | 1440 | 746 ms | 1,496 ms | 0.002 | | 998 KB | |

- **The empty-database numbers are not populated performance.** The populated row is the measurement to compare against: production build, benchmark data, `next start` on a separate port, and a warmed homepage cache. The time-to-first-byte figures are therefore cached responses. A cold, uncached render adds the `loadHomeData` time measured above.
- **Dev-mode overhead:** unminified development JavaScript (853 KB vs 161 KB), React development checks, the dev tools overlay and on-demand compilation. Do not judge performance from `/dev/home/`.
- Decoded HTML is 348 KB when populated, because the server markup also carries the React payload for every item, including those hidden on mobile behind Show more. It compresses to 26.7 KB. It is a candidate to review in Phase 10 if Lighthouse flags DOM size.
- **To schedule before launch:** Lighthouse (manual, D-043) on the production build with the real imported catalogue, and again on the deployed site.

### Not run

- The import CLI against the development database (blocked by the session's safety rules; the owner can run the dry run with `docs/IMPORT_GUIDE.md` → "Safe dry run, step by step").
- Lighthouse (manual owner run, D-043).

### Manual Lighthouse instructions (owner, D-043)

Run Lighthouse against a **production build**, never against `next dev` (dev mode adds about 5× the JavaScript).

1. Stop your own `next dev` on port 3000 if it is running (Ctrl+C), because it shares the `.next` folder with the build. The review server on port 3001 uses a separate folder (`.next-e2e`) and can keep running. In PowerShell from the project folder, run `npm.cmd run build` and then `npm.cmd run start`. The site is served at `http://localhost:3000/`.
2. Open **Microsoft Edge** in an **InPrivate** window (Ctrl+Shift+N), so extensions such as Grammarly cannot affect the result. Go to `http://localhost:3000/`.
3. Open DevTools (F12) → **Lighthouse** panel (use **»** if it is hidden).
4. Mode **Navigation**; Device **Mobile**; Categories: Performance, Accessibility, Best Practices, SEO. Click **Analyze page load**. Repeat with Device **Desktop**.
5. Run each device **3 times** and note the median. Save each report with the ⋮ menu → **Save as HTML**.
6. **Expected while the site is noindexed:** the SEO category reports "Page is blocked from indexing". This is the intended temporary noindex (D-048, D-053), not a defect.
7. **Targets** (MASTER_PROMPT §25): LCP ≤ 2.5 s, INP ≤ 200 ms (Lighthouse reports Total Blocking Time as the lab proxy), CLS ≤ 0.1. Record the four category scores, LCP, TBT and CLS for each run.
8. **Interpretation:** with the empty development database the homepage shows only the hero, so the score is **not** populated performance. The meaningful run is after the owner imports genuine data (dry run first, apply only with approval), and again on the deployed site before launch (Phase 10/12).

## Phase 3: real reference data preview (2026-12-14, assistant-run, Node.js 24.24.0)

Changes: D-055. All results were measured in this session with Node.js 24.24.0.

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **313/313** (20 files). New: holiday calendar (OPM 2026–2030 federal dates and observed days, Easter 2024–2030, observances, Black Friday and Cyber Monday, Eastern-time "today", formatting); reference data (import-tool validation, Etsy held, no commercial claims in descriptions, no offer sections, safe SVGs, the 13 recorded logos only); profile store cards, the logo error fallback, decorative logos, chip logos and the dated Holidays dropdown. |
| Production build | exit 0. No `/dev/*` route. The output contains no merchant logo file and no reference data. |
| `npx playwright test` (Edge) | **78/78** (dev 63, prod 15). |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code". No database writes. |
| `docs/MASTER_PROMPT.md` | unchanged |

**New browser tests on `/dev/home/reference/`:**
- At 320, 390, 768, 1024 and 1440 px: no horizontal overflow, targets of at least 24 px, every visible logo rendered (after scrolling, for lazy loading), no failed SVG response, and a full-page screenshot.
- No placeholder text, and no counts, "verified", "% off", prices or reviews in the main content. Etsy is absent.
- Category tabs show real categories and profile cards.
- The Stores, Categories and Holidays menus show real data; each of the 8 holiday entries has a name and a weekday date. Menu screenshots are saved.
- axe WCAG 2.2 A/AA: 0 violations at 390 and 1440 px.
- No console or hydration errors.

**Production tests:** `/dev/home/reference/` returns 404, and the production homepage HTML contains no reference-preview text or logo paths.

**Screenshots** (`docs/screenshots/phase3/`): `reference-preview-{320,390,768,1024,1440}.png` and `reference-menu-{stores,categories,holidays}-1440.png`.

## Phase 3: official brand assets (2026-12-14, assistant-run, Node.js 24.24.0)

Changes: D-056. All results were measured in this session with Node.js 24.24.0.

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **323/323** (21 files). New `tests/unit/brand.test.ts` (9): every configured asset exists in `public/` and is byte-identical to the supplied pack; `public/` holds nothing else; logos are 4:1 RGBA PNGs at the declared widths; icon, touch-icon, sharing-image and organization-logo dimensions; `favicon.ico` is a real ICO with 16–256 px images; Open Graph and X defaults; the brand identity and Organization JSON-LD (stable `@id`, absolute 512 px logo, no extra fields); no `icon.svg`, `LogoMark` or text wordmark left in `src/`. Component tests: the logo's accessible name, `alt=""`, `srcset`, `sizes`, `width`/`height`, eager or lazy loading, and the dark variant. |
| Production build | exit 0. The `/icon.svg` route is gone. |
| `npx playwright test` (Edge) | **96/96** (dev 75, prod 21). |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code". Read-only, no writes. |
| `docs/MASTER_PROMPT.md` | unchanged |

**Browser tests added:**
- **Dev, `tests/e2e/dev/brand.spec.ts`:**
  - At 320, 390, 768, 1024 and 1440 px: the header logo box is 160×40 (below 640 px) or 168×42; the image is loaded and 4:1; at least 8 px separates it from every other header control; no horizontal overflow; a header screenshot.
  - No layout shift inside the header while the page loads (PerformanceObserver).
  - The mobile menu logo at 320 and 390 px; the footer logo (lazy, 176×44) at 390 and 1440 px.
  - The real-reference preview and the component showcase (light and dark variants, axe clean).
  - A 1× screen loads `logo-400x100.png` and a 3× screen loads `logo-600x150.png`.
- **Production, `tests/e2e/prod/production.spec.ts`:**
  - All 18 brand URLs return 200 with `image/png` or `image/x-icon`; `/icon.svg` and the default SVGs return 404.
  - The rendered `<head>` of `/` and of the 404 page has exactly the expected icon, Apple touch icon, `og:image` (absolute, width, height, type, alt), `twitter:card` and `twitter:image` tags, and no manifest or SVG icon.
  - The header and footer logos at all five widths: loaded, 4:1, linking to `/`.
  - The old test that required `/icon.svg` was replaced. The 404 test now uses the new name "WorthACent homepage".

**Defect found and fixed:** a 176×44 header logo made the signed-in desktop search 219 px instead of 224 px at 1280 and 1440 px (existing showcase test). The header logo is now 168×42 from 640 px.

**Rendered `<head>` evidence** (`next start`, `curl http://localhost:3300/`):
```html
<link rel="icon" href="/favicon.ico" sizes="any"/>
<link rel="icon" href="/brand/favicons/favicon-16x16.png" type="image/png" sizes="16x16"/>
<link rel="icon" href="/brand/favicons/favicon-32x32.png" type="image/png" sizes="32x32"/>
<link rel="icon" href="/brand/favicons/favicon-48x48.png" type="image/png" sizes="48x48"/>
<link rel="icon" href="/brand/favicons/favicon-64x64.png" type="image/png" sizes="64x64"/>
<link rel="icon" href="/brand/favicons/favicon-256x256.png" type="image/png" sizes="256x256"/>
<link rel="apple-touch-icon" href="/brand/apple/apple-touch-icon-180x180.png" type="image/png" sizes="180x180"/>
<link rel="apple-touch-icon" href="/brand/apple/apple-touch-icon-167x167.png" type="image/png" sizes="167x167"/>
<link rel="apple-touch-icon" href="/brand/apple/apple-touch-icon-152x152.png" type="image/png" sizes="152x152"/>
<link rel="apple-touch-icon" href="/brand/apple/apple-touch-icon-120x120.png" type="image/png" sizes="120x120"/>
<meta property="og:image" content="https://worthacent.com/brand/social/og-image-1200x630.png"/>
<meta property="og:image:type" content="image/png"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:image:alt" content="WorthACent logo"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="https://worthacent.com/brand/social/og-image-1200x630.png"/>
<meta name="robots" content="noindex, nofollow"/>
<link rel="preload" as="image" imageSrcSet="/brand/logos/light/logo-400x100.png 400w, /brand/logos/light/logo-600x150.png 600w, /brand/logos/light/logo-1200x300.png 1200w" imageSizes="(min-width: 640px) 168px, 160px" fetchPriority="high"/>
```
There is no JSON-LD (it waits for launch, D-053) and no canonical link.

**Screenshots** (`docs/screenshots/phase3/brand/`): `header-{320,390,768,1024,1440}.png`, `mobile-menu-{320,390}.png`, `footer-{390,1440}.png`, `showcase-brand-1440.png`, and `browser-favicon.png`. The last is a real Edge window with a temporary empty profile, captured with the Windows PrintWindow API, because headless browsers have no tab strip. The full-page `prod-home-*`, `home-preview-*` and `reference-preview-*` screenshots at all five widths were regenerated in the same run.

**Not verified:** how Facebook, LinkedIn, WhatsApp and X actually render the preview. Their crawlers cannot reach localhost, and the absolute image URL points at the production domain, which is not deployed. Use their preview or debugging tools after deployment.

## Phase 3: wide merchant logos and reference-data consistency (2026-12-14, assistant-run, Node.js 24.24.0)

Changes: D-057. All results were measured in this session with Node.js 24.24.0. The dev browser tests ran against the review server on port 3001 (`PW_DEV_URL=http://localhost:3001`), because it holds the `.next-e2e` folder that the test dev server would otherwise use.

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **351/351** (21 files). New: the wide logo box (square, wide and initials share one full-width 56 px box; `object-contain`); profile cards use it while offer cards keep the 44 px tile; 17 dev-only logo files, each safety-scanned, with Lenovo and Newegg absent; holiday ordering and annual rules for every year 2026–2050 (weekday rules, last Monday of May, fourth Thursday of November, OPM observed days, no date for seasons); the complete 2027 calendar, and New Year's Day 2028 observed on Fri, Dec 31, 2027. |
| Production build | exit 0. No merchant logo or other SVG in the output. |
| `npx playwright test` (Edge) | **98/98** (dev 77, prod 21). |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code". Read-only, no writes. |
| `docs/MASTER_PROMPT.md` | unchanged |

**New browser tests (`tests/e2e/dev/reference-preview.spec.ts`):**
- At 1440 and 390 px, every category tab: all visible profile cards have one logo box size (56 px tall, widths equal within 1 px), each logo is `object-contain` and loaded; PUMA, Sephora, Wayfair, Staples, Nike and Walmart show logos; Lenovo and Newegg show initials.
- Search suggestions (desktop header and mobile search), the mobile menu and the footer show the same real merchants and categories, with no "Sample" or "Example" text.

**Defects found in the new tests and fixed (test code only):** cards hidden behind "Show N more" were measured at 0 px (now expanded first); the first Escape in mobile search clears the text rather than closing the dialog (the test now reopens the page).

**Screenshots** (`docs/screenshots/phase3/`): `reference-logos-{sportswear-shoes,electronics,beauty,home-furniture,office-supplies}-1440.png`, `reference-logos-beauty-390.png`, `reference-search-1440.png`, `reference-mobile-search-390.png`, `reference-mobile-menu-390.png`. The full-page `reference-preview-*`, `home-preview-*` and `prod-home-*` screenshots and the menu screenshots were regenerated.

## Phase 3: real website content (2026-12-15, assistant-run, Node.js 24.24.0)

Changes: D-058. All results were measured in this session with Node.js 24.24.0 (npm 11.21.3). The dev browser tests ran against the review server on port 3001 (`PW_DEV_URL=http://localhost:3001`). The production browser tests ran on `next start` (port 3200), using the build made after the last source change.

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **364/364** (22 files). 13 new tests: 10 integration and 3 component. |
| Production build | exit 0. Routes: `/`, `/_not-found`, `/api/nav/categories`, `/api/nav/stores`, `/api/search/stores`. |
| `npx playwright test` (Edge) | **98/98** (dev 77, prod 21), no retries |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code". Read-only, no writes. |
| `docs/MASTER_PROMPT.md` | unchanged |

**New integration tests (`tests/integration/real-content.test.ts`).** These run in the isolated `*_test` database only, using the owner's research file.
- **File checks.** The file holds 19 merchants (Etsy excluded), 9 main categories and 24 subcategories. Every merchant is a draft with an `https://` website, a description and no logo URL. The file holds no offer data. The publish file has the same records, with status as the only change.
- **Dry run.** It plans 33 categories and 19 stores and writes nothing.
- **Drafts stay hidden** after the import: no homepage category tabs, menus or search results.
- **Publishing.** `--update` with the publish file changes only `status`. Descriptions and category links are kept. No coupons or verification records exist afterwards.
- **Category tabs.** With the default settings the homepage shows exactly two tabs: Sportswear & Shoes (5 stores) and Electronics (8 stores).
  - Each card is a profile card with the merchant's own description.
  - No card shows a count, verification figure or logo.
  - Every section that needs offers stays hidden.
- **Categories menu endpoint.** It returns 9 published categories with their published subcategories, in admin order, with no-store caching. Unpublishing a subcategory or a category removes it.
- **Stores menu and search** return the real published merchants ("n" → New Balance, Newegg, Nike; "seph" → Sephora).
- **Footer.** The footer's featured-store list is empty until the owner marks stores as featured. The category list is limited to 5, without subcategories.

Two applying steps write 52 records, each with an audit entry, one round trip at a time. Against the remote test cluster this took more than the 30-second default, so those two tests have a 180-second limit. No assertion was relaxed.

**New component tests (`tests/component/layout.test.tsx`).**
- The Categories menu without preview data loads `/api/nav/categories/`, shows the published tree, and offers "Try again" after an error.
- The Holidays menu without preview data shows the next 8 calculated dates. For 2027-11-20 the list starts with Thanksgiving (Thu, Nov 25), Black Friday and Cyber Monday.

**Not run, and why.** There is no production browser test of `/api/nav/categories/`. Calling it on `next start` would write a rate-limit record to the development database, so the handler is covered by the integration tests on the test database instead.

**Defect found and fixed (test code only).** One assertion in the new integration file named a collection that does not exist (`verification_records` instead of `coupon_verifications`), so it could not fail. Typecheck caught it. The assertion was corrected, and the file and the full suite were re-run: 10/10 and 364/364.

## Phase 3: owner decisions D-059, final run (2026-12-15, assistant-run, Node.js 24.24.0)

Changes:
- The default category-tab minimum is now 2.
- The real-merchant preview follows the production tab rules: admin order, stores by name, 2–8 per tab, and a store linked only to a subcategory also counts for its parent.
- `?logos=initials` shows the preview with initials only, as production does.
- The integration test now pins exactly what each import step writes.

Every check below ran on the final code.

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **366/366** (22 files) |
| Production build | exit 0 |
| `npx playwright test` (Edge) | **99/99** (dev 78, prod 21), no retries |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code" |
| `docs/MASTER_PROMPT.md` | unchanged |

**New or changed tests**
- **Integration (`real-content.test.ts`):**
  - Step 1 (draft import) returns exactly `created 52, updated 0, skipped 0, storesRecomputed 19, auditEntries 52`.
  - Step 2 (publish) returns exactly `created 0, updated 52, skipped 0, storesRecomputed 19, auditEntries 52`.
  - Re-running the publish file changes nothing.
  - With the default minimum of 2, the homepage shows 7 tabs in admin order, with store counts 5, 8, 3, 3, 2, 2 and 2. Marketplaces and Office Supplies stay hidden.
- **Unit (`reference-data.test.ts`, 2 new):**
  - The preview shows the same 7 tabs and counts as production. Best Buy counts for Home Improvement through its Appliances subcategory.
  - The initials view sends no logo.
- **Browser (`reference-preview.spec.ts`):**
  - Checks the exact tab list and that the one-store tabs are absent.
  - New: the initials view at 1440 and 390 px has no merchant logo image and no horizontal overflow.
  - New screenshots: `reference-initials-1440.png` and `reference-initials-390.png`.

**Defect found by the browser tests and fixed.** The preview counted a store only under categories it was linked to directly, so it left out the Home Improvement tab that production shows (Best Buy is linked only to Home Improvement › Appliances). Fixed in the dev-only preview data. Production code was already correct, as the integration test shows. Before the fix the browser run was 98/99 (1 failure); after it, 99/99.

**Screenshots** (`docs/screenshots/phase3/`), regenerated in this run:
- `reference-initials-{1440,390}.png`;
- `reference-preview-{320,390,768,1024,1440}.png`;
- `reference-logos-{sportswear-shoes,electronics,beauty,home-furniture,pet-supplies}-1440.png`;
- `reference-logos-beauty-390.png`;
- the menu, search and mobile-menu screenshots.

`reference-logos-office-supplies-1440.png` was removed, because that tab no longer qualifies.

## Phase 3: D-060 changes and the reported "Export LogoMark doesn't exist" error (2026-12-15, assistant-run, Node.js 24.24.0)

**Changes (D-060):**
- How We Verify recheck text: "eligible, independent shoppers", with correct wording for a threshold of 1. The numbers still come from the configured settings.
- Dev-preview label changed to "Approved wording … hidden in production".
- Footer trademark line added.
- Featured-candidates file `data/research/merchant-candidates-featured.json` (not applied).

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **368/368** (22 files) |
| Production build | exit 0 |
| `npx playwright test` (Edge) | **100/100** (dev 78, prod 22), no retries |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code" |
| `docs/MASTER_PROMPT.md` | unchanged |

**New tests**
- **Unit:** recheck wording for thresholds 3 and 1; configured numbers replace the defaults.
- **Integration:**
  - Run too early, the featured file would also change `status`, and its dry run shows that.
  - After publishing it changes only `featuredOnHome` and `featuredOrder` (8 updated, 8 audit entries).
  - The footer's featured list is Nike, adidas, Best Buy, Newegg, Walmart.
  - Featured status alone adds no chips, popular stores, featured merchants, statistics or activity.
- **Production browser:** the footer shows the tagline, affiliate line, trademark line and current year. It has no legal entity name and no external links.

**"Export LogoMark doesn't exist in target module" (owner's terminal): not a current defect.**
- `src/components/layout/site-footer.tsx` imports `Logo`, which `logo.tsx` exports. No `.ts`/`.tsx` file references `LogoMark`. The only mention is a test asserting that it is gone.
- The quoted line (`site-footer.tsx:7`, `import { LogoMark } from "./logo"`) is the file as committed in Phase 2 (`03ce66f`).
- The error is in the port-3000 dev server's log (`.next/dev/logs/next-development.log`). That log was last written on 2026-12-14 at 20:58. Its timestamps count from server start (18:37), and the error at +02:21 is its last entry, at 20:58.
- **Cause:** that server recompiled during the D-056 brand change, while `logo.tsx` no longer exported `LogoMark` and the footer still imported it. The server stopped right after, so its terminal still shows that message.
- Nothing runs on port 3000 now. The review server (port 3001) logged no such error today. Its only errors are Grammarly and LastPass hydration attribute mismatches (`data-gr-ext-installed`, `data-new-gr-c-s-check-loaded`, `data-lastpass-icon-root`, `data-lastpass-icon-for`), as documented earlier.
- The homepage, `/dev/home/`, `/dev/home/reference/`, `/dev/components/` and a 404 page all return the expected status. Each footer renders the official logo link and the trademark line.
- **No application code was changed for this.**

## Phase 3: after the owner's publication of the researched merchants (2026-12-15, assistant-run, Node.js 24.24.0)

**Publication (owner-run, approved).** The owner's terminal shows the publish apply with "created 0, updated 52, skipped 0. Audit entries 52. Store stats recomputed: 19.", every row `(status)`. Two later re-runs reported all 52 `unchanged`.

**Read-only database inspection (`worthacent_dev`):**
- 19 stores and 33 categories, all `published`, matching the approved file: names, websites, domains, descriptions, category links, parents and order.
- No duplicates. No logo URLs. No featured stores. Statistics all zero.
- 52 `import.create` and 52 `import.update` audit entries. Every update records only `status` draft → published.
- 0 coupons, deals, verification records, votes, reviews, submissions, clicks, affiliate links and redirects.

**Real homepage (Edge, 1440 and 390 px).** The 7 tabs in admin order:
- Sportswear & Shoes 5, Electronics 8, Beauty 3, Home & Furniture 3, Home Improvement 2, Department Stores 2, Pet Supplies 2.
- Marketplaces and Office Supplies hidden.
- Cards show initials, website and description, with no counts, verification or links.
- No menus, search, A–Z or footer store links. No console errors.
- Screenshots: `docs/screenshots/phase3/home-real-data-{1440,390}.png`.

**Defects found and fixed**
1. **Production tests passed without the data.** In one run, the `next start` server used by the production tests could not resolve the database host (`querySrv ECONNREFUSED`). The homepage fell back to the hero only (by design), so the tests passed without exercising the published data.
   - A temporary production server on port 3300 (started and stopped by the assistant) served the 7 tabs on every request.
   - A rerun connected normally and showed the real problems below.
   - Each validation run is now checked for this error. Earlier production runs used an empty database, where both cases render the same page, so they were unaffected.
2. **Five production tests still assumed an empty database.** They now accept either the hero-only page or exactly the "Stores by category" section with the 7 qualifying tabs. Unchanged: no logo images, no counts or verification wording, no links except the logo and the skip link, and only "Show N more" buttons besides the tabs.
3. **Layout shift (CLS 0.327, target ≤ 0.1)** on the throttled mobile load: the streamed section pushed down a footer that was already painted. Fixed with a loading skeleton that reserves space (D-061). Measured afterwards with the published data:

| Load | CLS | LCP | Before the fix |
|---|---|---|---|
| Mobile 390 px, throttled | 0 | 840 ms | CLS 0.327 |
| Desktop 1440 px | 0 | 132 ms | n/a |

**Final run on the final code**

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **369/369** (22 files; new: the loading-state component test) |
| Production build | exit 0 |
| `npx playwright test` (Edge) | **100/100** (dev 78, prod 22), 0 database connection errors |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code" |
| `docs/MASTER_PROMPT.md` | unchanged |

## Phase 3: closing (2026-12-15)

The owner accepted the final run above (Node.js 24.24.0: 369/369 Vitest, 100/100 Playwright, lint and typecheck clean, build exit 0, audit 0, schema matches) and approved closing Phase 3 (D-062). No code changed after that run; the closing changes are documentation only.

**Secrets check before the checkpoint:** only `.env.example` is tracked; `.gitignore` ignores `.env*` except `.env.example`. A scan of every tracked and untracked, non-ignored file for MongoDB URIs with credentials and `HASH_SECRET` values matched only two unit tests, which use fake values (`u:p@cluster.example.net`, `alice:s3cr3t@cluster0.example.net`) to test configuration parsing and log redaction.

**Deferred (D-062):** comprehensive Lighthouse testing, until the core customer journey exists. The manual instructions above still apply.

## Phase 4: store pages and the coupon journey (2026-12-15, assistant-run, Node.js 24.24.0)

**Final run on the final code**

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **407/407** (25 files; new: `tests/unit/store-page.test.ts`, `tests/component/store.test.tsx`, `tests/integration/store-page.test.ts`) |
| Production build | exit 0; new routes `/store/[slug]` (partial prerender), `/out/c`, `/out/d`, `/out/s`, `/api/offers/[offerId]/vote` |
| `npx playwright test` (Edge) | **120/120** (dev 90, prod 30), 0 database connection errors |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code" (no schema or index changes) |
| `docs/MASTER_PROMPT.md` | unchanged |
| Development database | read-only count after all runs: 19 stores, 33 categories, 0 coupons, deals, verifications, votes, clicks, affiliate links and rate-limit records; audit entries unchanged (104) |

**What the tests cover**
- **Integration (isolated `*_test` database):** store page data (published, live records only, never codes; categories, history, feedback, related stores); reveal returns a code only for a live offer of that store; destination order and scoped affiliate links; redirect status and headers; one click recorded with only ids, type, destination kind and a dedupe HMAC, and none for bots, prefetches and HEAD; gone offers go to their store page; the feedback API rejects cross-site, malformed, oversized and code-less requests, issues the cookie, keeps one vote per visitor, never changes verification, and returns 429 with `Retry-After`.
- **Unit:** view rules (best offer, sections, counts, no percent vs dollar comparison, success rate threshold, expiry at request time, recommended order, empty state, FAQs, activity), SEO (canonical for reveal URLs, gated until launch, JSON-LD content), click rules and the session cookie.
- **Component:** Show Code two-tab behaviour, popup-blocked and modified clicks; Copy only on click, failure fallback, code-less reveal; feedback states; filters.
- **Browser (dev preview):** layouts at 320, 390, 768, 1024 and 1440 px (no overflow, 44 px targets, axe), the whole journey in Edge (new tab plus redirect, no auto-copy, Copy, feedback, focus trap, Esc back to the clean URL), popup blocked, clipboard failure, mobile reveal, Get Deal in a new tab, filters and sorting, and the empty state.
- **Browser (production build, real merchants):** Nike and Best Buy pages, Visit Store `HEAD` → 302 to the stored website, no codes or ratings, related links return 200, axe at 390 and 1440 px, invalid offer ids, unknown stores, `/out/` 404s, feedback rejections, and the preview absent in production. These tests never write: redirects are checked with `HEAD` and feedback only with requests rejected before any write.

**Defects found and fixed during Phase 4**
1. The left sidebar started far below the merchant card on desktop (the main column stretched the first grid row). Fixed with an `auto`/`1fr` row template.
2. Small touch targets (breadcrumb link, top-offer links, website link). Fixed with 44 px minimum targets; the shared breadcrumb component changed.
3. "How to use a A-Sample Store…": article-free wording.
4. Filtered-out sections showed empty headings. They are now hidden, with one "No offers match these filters." message.
5. **Test fix, not a product change:** the feedback rate-limit test crossed a one-minute window boundary on the slow remote test cluster during the full run. The test now passes one fixed time to the handler. The limit and the expected 429 are unchanged.
6. **Tests updated for the new state:** four tests encoded "no store pages yet" (route list, homepage links, desktop and mobile header). They now assert the Phase 4 state just as strictly: only `home` and `store` available; every homepage link is a store page (and returns 200 in production); the headers show only the store search, with no menus or links.

**Not run:** Lighthouse (deferred, D-062). The journey with genuine offers (none are published).

## Phase 4: closing (2026-12-15)

The owner accepted the Phase 4 results above and approved closing the phase (D-064), subject to their manual localhost review. No code changed after the final run; the closing changes are documentation only.

**Secrets check before the checkpoint:** only `.env.example` is tracked, and `.gitignore` still ignores `.env*`. The credential-pattern scan of tracked and untracked, non-ignored files matched only the two unit tests with fake values (as in Phase 3). The new test fixtures use `.example` domains and `TESTCODE`/`SAMPLE` codes only.

**Carried forward:** the HTTP 200 response for unknown store URLs is a mandatory Phase 10 fix; Lighthouse remains deferred (D-062).


## Phase 5: directories, categories and search (2026-12-15, assistant-run, Node.js 24.24.0)

**Final run on the final code** (awaiting owner review; not committed)

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **443/443** (28 files; new: `tests/unit/directory-search.test.ts`, `tests/component/directory.test.tsx`, `tests/integration/directory.test.ts`) |
| Production build | exit 0; new partial-prerender routes `/stores`, `/stores/[letter]`, `/categories`, `/category/[slug]`, `/category/[slug]/[subcategory]`, `/search` |
| `npx playwright test` (Edge) | **163/163** (dev 117, prod 46), 0 database connection errors |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | "Schema matches code" (no schema or index changes) |
| `docs/MASTER_PROMPT.md` | unchanged |
| Development database | read-only count after all runs: 19 stores, 33 categories, 0 coupons, deals, verifications, votes, clicks, affiliate links and rate-limit records; audit entries unchanged (104) |

**What the tests cover**
- **Unit:** search normalization, escaped database patterns, exact/prefix/word/mid-word classification, the top-level-domain rule, one-character queries, ranking; strict `?page` parsing; titles and descriptions; canonical and noindex gating (D-053, D-066); JSON-LD content.
- **Integration (isolated `*_test` database):** A–Z order with "#" first, pagination and page-past-end, letter counts, live counts (verified only with a fresh success), category filter including subcategories, de-duplicated category counts, subcategories resolved within their parent (same slug under two parents), drafts and unpublished categories hidden, deals and verified coupons on category pages without codes, search by name, alias, domain and mid-word, regex characters treated literally, autocomplete limit and public fields.
- **Component:** A–Z nav (empty letters unlinked, current letter marked), pagination URLs, nofollow filter links, empty states, "No active codes right now", breadcrumbs, no codes, the GET search form, no-results and notice states, query escaping in links; updated header, homepage and combobox tests assert the Phase 5 state.
- **Browser (dev preview, fictional samples):** every view at 320–1440 px (no overflow, 44 px targets, axe), pagination, letter navigation and the search form.
- **Browser (production build, real merchants, GET only):** the 19 stores listed with honest "no active codes", every linked letter non-empty, store and category links return 200, the category filter and category page list the same stores, subcategory breadcrumbs, mid-word search ("ike" → Nike), no TLD matches ("com"), no-results, special characters, header search "See all results" and Enter, header menus, not-found handling (noindex) for unknown letters, categories and page numbers, axe and no console errors at 390 and 1440 px.

**Measured:** search query plans by read-only `explain` on the development database (D-065): prefix "n" examined 8 of 54 index keys; mid-word queries examined all 54 keys; all under 1 ms.

**Defects found and fixed during Phase 5**
1. **Build failure once menus rendered:** `DisclosureMenu` read `usePathname()` outside Suspense, which blocks prerendering on dynamic routes. The route-change watcher now has its own Suspense boundary (behaviour unchanged).
2. The coupon card's "View offer at …" link was 17 px tall (below 24 px). It is now a 44 px target (shared with the homepage).
3. Chip counts on the active chip were below the contrast minimum.
4. ".com" matched every .com store mid-word; mid-word matches must now end before a key's first ".".
5. One-character prefix searches scanned every index key because of a regex group; they now use tight index bounds.
6. Store cards were cramped in two columns below 640 px; one column now.
7. **Tests updated for the new state:** route list, header (menus now shown), homepage links (A–Z and category links allowed, and checked for 200), the combobox "See all results" row in production, autocomplete ranking (prefix before word matches), and the production planned-routes list (`/stores/` removed).

**Not run:** Lighthouse (deferred, D-062). Journeys with genuine offers (none are published).

## Phase 5: closing (2026-12-16)

The owner approved Phase 5 (D-067). No code changed after the final run above; the closing changes are documentation only.

**Secrets check before the checkpoint (passed):** only `.env.example` is tracked (`.env.local` is ignored); a credential-pattern scan of the tracked files matched only the fake values in `tests/unit/env.test.ts` and `tests/unit/security.test.ts`; no build output is tracked.

**Carried forward:** HTTP 200 for unknown store, letter and category URLs and out-of-range pages (mandatory Phase 10 fix); search scalability review before about 10,000 stores (D-067); Lighthouse deferred (D-062).

## Phase 6: deals, holidays and special discount pages (2026-12-16, assistant-run, Node.js 24.24.0)

**Final run on the final code** (awaiting owner review; not committed)

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **483/483** (31 files; new: `tests/unit/deal-pages.test.ts`, `tests/component/deals.test.tsx`, `tests/integration/deal-pages.test.ts`) |
| Production build | exit 0; new partial-prerender routes `/deals`, `/deal/[slug]`, `/holidays`, `/holidays/[slug]`, `/student-discounts`, `/military-discounts` |
| `npx playwright test` (Edge) | **204/204** (dev 144, prod 60), 0 database connection errors. The full run had 2 failures on the production homepage at 320 and 390 px: the test's list of allowed buttons did not include the new mobile footer "Savings" group (expected behaviour). After the test was updated, `production.spec.ts` was re-run: 20/20 |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` | **"Schema does not match code"**: coupons and deals validators differ, and four indexes are missing (`occasion_active`, `audience_active`, `occasion_latest`, `audience_latest`). Expected: the Phase 6 schema change (D-068) waits for the owner's approval of `npm run db:init` |
| `docs/MASTER_PROMPT.md`, `AGENTS.md` | unchanged |
| Development database | read-only count after all runs: 19 stores (all published), 33 categories, 0 coupons, deals, verifications, votes, clicks, affiliate links and rate-limit records; settings 1; audit entries unchanged (104, latest `import.update` 2026-12-15) |

**What the tests cover**
- **Unit:** deal filter parsing (every invalid value rejected, explicit defaults accepted), one URL per view and round trip, page reset on change; canonical and noindex rules; deal titles and descriptions from stored prices; Product + Offer only for live deals with a price, without ratings; request-time expiry (state, coupon, related deals); holiday next dates in US Eastern time, calendar order, this year's and next year's dates with observed dates, "When is …?" answers and FAQPage; titles that never promise missing offers; special discount wording; `entityHref`; import columns for occasions and audiences.
- **Integration (isolated `*_test` database):** live deals of published stores only (ended, future, draft and unpublished-store deals excluded); store, category-family, price and discount filters; the five sorts with missing values last; not found for unknown or unpublished stores, subcategory slugs and pages past the end; deal page with attached coupon (no code), categories, occasions, amount off and related deals; ended deals kept as expired; holiday offer counts (published stores only), holiday and audience pages; validators reject unknown occasions and audiences; deal search (title, product name, literal matching, live only).
- **Component:** deals directory (hottest, latest, pagination URLs, nofollow filter and sort links, applied-filter removal, empty states), deal page (Get Deal to `/out/d/`, new tab, `nofollow sponsored`; Show Code through the store reveal; affiliate notice; ended state without actions), holiday calendar, holiday page with and without offers, special discount page; updated header, homepage, combobox and route-list tests for the Phase 6 state.
- **Browser (dev preview, fictional samples):** every view at 320–1440 px (no overflow, 44 px targets, axe), filters, sorting and pagination between preview URLs, every link in the previews returns 200 and never points at a production URL with a sample slug, Get Deal opens the redirect preview in a new tab, the ended deal has no actions, homepage preview deal cards open the deal preview.
- **Browser (production build, real data, GET only):** deals, holidays, Christmas, student and military pages at 390 and 1440 px (H1, noindex, no overflow, 44 px targets, axe, no console errors); honest empty states; all 17 holiday links return 200; header Deals link, Holidays menu and footer Savings links; not-found handling (noindex) for unknown deals and holidays and invalid filters; the homepage only links built pages.

**Defects found and fixed during Phase 6**
1. The holiday calendar showed next year's date when this year's was still ahead (the map kept the last date per holiday); it now keeps the soonest.
2. Holiday and special discount pages failed when the new indexes did not exist yet (an index hint naming a missing index); the queries no longer name those indexes.
3. A single-column store grid could be pushed wider than a 320 px screen by a long domain (shared with the directories); explicit `grid-cols-1`.
4. Deal card Get Deal buttons were 36 px; now 44 px, one link per card.
5. Small detail links and a non-wrapping button on the deal page; a contrast failure on the coupon box.
6. Preview links pointed at production URLs with sample slugs (homepage, directory, header and footer previews, including Phase 5's coupon links and the planned review links); they now open the preview pages.
7. **Tests updated for the new state:** route list, footer groups, header menus (Holidays, Deals), homepage links (deal pages), combobox and nav panel preview links, production planned-routes list (`/deals/` and `/deal/` removed), allowed homepage buttons (Holidays, Savings), import templates (two new columns).

**Not run:** Lighthouse (deferred, D-062). Journeys with genuine deals or holiday-linked offers (none are published). `db:init` on the development database (awaiting approval).
## Phase 6: closing (2026-12-16)

The owner approved `db:init` (D-068 scope only) and closing Phase 6 (D-070).

**Database:** `db:init` updated the coupons and deals validators and created the four new indexes; `db:check` then reported "Schema matches code". A read-only snapshot (counts and SHA-256 of every collection) was identical before `db:init`, after it, and after the final test runs: 19 published stores, 33 categories, 104 audit records, 1 settings record, nothing inserted.

**Final runs (Node.js 24.24.0):** `npm run test:all` 483/483. `npx playwright test` 203/204: the one failure was a timeout while setting up the browser context, before the test started (`brand.spec.ts`, header at 1024 px); re-running `brand.spec.ts` passed 12/12, and the 1024 px header screenshot shows the logo, Stores, Categories, Deals and Holidays with room to spare. 0 database connection errors.

**Secrets check before the checkpoint (passed):** only `.env.example` is tracked (`.env.local` is ignored); a credential-pattern scan of every staged file found no match; no build output or test artifacts are staged.
## Phase 7: accounts, community and moderation (2026-12-16, assistant-run, Node.js 24.24.0)

**Final run on the final code** (awaiting owner review; not committed)

| Check | Result |
|---|---|
| Lint | clean |
| Typecheck | clean |
| `npm run test:all` | **525/525** (33 files; new: `tests/unit/accounts.test.ts` 20, `tests/integration/accounts.test.ts` 22). Unit and component re-run after the last header change: 375/375 |
| Production build | exit 0; account pages are partial prerenders with the private part streamed; `/api/account/me` and `/api/account/saved` dynamic |
| `npx playwright test --project dev --project prod` (Edge) | **205/205** (dev 144, prod 61). GET-only against `worthacent_dev`; prod confirms accounts stay closed there |
| `npx playwright test --project accounts` (Edge) | **12/12** against an isolated `next dev` on 127.0.0.1:3002 with `worthacent_e2e_test`, the development outbox and per-run random secrets (never printed or stored) |
| `npm audit` | 0 vulnerabilities |
| `npm run db:check` (worthacent_dev) | **"Schema does not match code"**, as expected: the 6 account collections are missing and the reviews and submissions validators and 3 indexes differ. This is the proposed change D-072, waiting for approval. Read-only counts: reviews 0, submissions 0 |
| `docs/MASTER_PROMPT.md` | unchanged |

**What the tests cover**
- **Unit:** password rules, display-name rules (reserved and email-like names), no role on registration, safe return paths (no open redirect), same-origin check, HMAC rate-limit keys (no email or IP stored), role ranking, device labels, log redaction, the signed-in hint carries no identity, telemetry guard, email settings (outbox refused in production, full SMTP settings required), one-time tokens only in the URL fragment, submission schemas (required fields, store-domain links, duplicate keys, prices, staff-only labels, review length, reject reason).
- **Integration (isolated `worthacent_test`):** schema and readiness; new accounts are always `user` (a sign-up with a role field cannot escalate); duplicate sign-up answers like a new one and emails the owner; unconfirmed sign-in refused; same error for a wrong password and an unknown email; tampered, expired and reused confirmation links; sessions stored with an empty IP and a device label, and the validator rejects an IP; device list without tokens; revoking another member's session refused; sign out one, others and everywhere; reset tokens stored hashed, single use, expire, end all sessions; unknown-address reset sends nothing; sign-in limit (HMAC keys only); duplicate and live-duplicate submissions; own content cannot be moderated; approval creates one unverified coupon, audited and notified; rejection reason; one review per store, edits return to pending, rating recomputed; saved items; account deletion cleanup, wrong password and staff deletion refused; **Better Auth builds no indexes of its own**.
- **Browser (isolated accounts server):** guest rules (account pages redirect to sign-in, the staff page is not found, contribution pages ask to sign in, private headers); identical sign-up answers for a new and an existing address; announced form errors tied to fields; unconfirmed sign-in refused, confirmation by the emailed link, the token removed from the address bar, an invalid link rejected; wrong password message, sign-in, member in the header; members cannot open moderation; **a Server Action with a forged Origin header is rejected** (Next.js aborts it) and changes nothing; coupon submission (other-site link refused), review, saving a store, pending history; moderator approves and rejects with a required reason, the member sees both notifications and the coupon on the store page; devices list, 320 and 768 px without overflow, 24 px targets; password reset by link, the other device signed out, the link refused a second time, old password refused; account deletion (no duplicate ids with both password forms open). axe (WCAG 2.2 AA tags) clean on every page visited; screenshots at 390 and 1440 px in `docs/screenshots/phase7/`.

**Defects found and fixed during Phase 7**
1. Better Auth's MongoDB adapter created its own indexes on start-up (conflicting with ours, and able to create missing collections); it now gets a database view without index builds.
2. Field ids came from field names, so the delete-account labels pointed at the change-password inputs (and typing went into the wrong form); ids are now unique per field.
3. The account navigation made the page 748 px wide at 320 px; the grid column is now constrained.
4. The header kept showing "Sign in" after signing in (it stays mounted across the redirect); it re-reads the signed-in hint after each route change without making cached pages dynamic (the first attempt broke the production build and was replaced).
5. A link token captured on one page could be reused on another page after client navigation; a token now belongs to the page it was opened on, and a new link in the same tab is picked up.
6. Guests were sent to sign-in from the staff page, which advertised it; everyone who is not staff now gets the not-found page.
7. A decided item left the queue with no announcement; the queue summary is now a live status.
8. The account API routes caught Next.js's prerender bail-out signal; they now rethrow it (`unstable_rethrow`).
9. **Tests updated for the new state:** route lists, header (Sign in, Submit), footer, store page review links, production planned-routes list (`/blog/` and `/research/` only), allowed production links and buttons.

**Test-run notes (not product defects):** repeated browser runs within an hour hit the real sign-up and sign-in limits; the tests were changed to stay inside them (the limits were not raised). One isolated run of `tests/integration/accounts.test.ts` failed in its set-up before any test ran (the error text was not captured); the immediate re-run and the full `test:all` passed.

**Not run:** Lighthouse (deferred, D-062). Real SMTP delivery (no provider chosen; no emails sent). Accounts against `worthacent_dev` (waiting for D-072).
## Phase 7: schema applied and final validation (2026-12-16, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| `npm run db:init` on worthacent_dev (owner-approved D-072) | exactly the proposed changes; "Schema matches code" |
| Existing records | read-only snapshot (count + SHA-256 per collection) identical before `db:init`, after it, and after all browser runs |
| Lint, typecheck | clean |
| `npm run test:all` | **525/525** (new explicit checks: an unapproved coupon creates no coupon record and no public offer) |
| Production build | exit 0 |
| `npx playwright test --project dev --project prod` | **205/205** against the loopback review server (worthacent_dev, accounts open, GET only) and `next start` (accounts closed: the outbox is refused in production mode) |
| `npx playwright test --project accounts` | **12/12** on the isolated database (new checks: the pending coupon and review are not on the public store pages before approval) |
| `npm audit` | 0 vulnerabilities |
| Integration file `accounts.test.ts` repeated | 4/4 runs passed |
| Logs | accounts server (3,650 lines) and review server (556 lines): no email address, token, link, password, IP address or secret |
| Outbox exposure | both review servers listen on 127.0.0.1 only; a request with a forged Host gets the not-found result |

**The earlier integration set-up failure:** reproduced and explained. "Vitest failed to find the runner" at the first hook, before any test or database code. It happened only with `npx vitest` started directly, intermittently after the test file was edited (about 7 of 18 direct runs); never through `scripts/vitest.mjs` (0 of 7), which every `npm run test:*` script uses. It belongs to the Vitest 5.1.2 Windows runner-duplication problem behind D-027. No product change needed; run tests through the npm scripts.

**Not run:** real SMTP delivery (no provider yet); account sign-ups in worthacent_dev (kept free of test accounts; flows verified on the isolated databases with the same code).

## Phase 8A: admin shell, staff roles and two-factor authentication (2026-12-18, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| `npm run test:all` (through `scripts/vitest.mjs`) | **555/555** (525 before + 30 new) |
| New unit tests `tests/unit/admin.test.ts` | 13: the permission table against the approved §2 matrix (every permission × every staff role), members and unknown roles get nothing, 2FA required only for admin/super_admin, role-change rules (self, escalation, last super administrator), setup-key and code parsing, the test TOTP helper against RFC 6238 vectors, new rate-limit scopes |
| New integration tests `tests/integration/admin.test.ts` (worthacent_test) | 15: `two_factors` validator and unique index; users validator accepts the five roles and nothing else; secret and recovery codes stored encrypted (neither the key nor any code appears in the record); wrong code does not enable; sign-in with 2FA creates no session until a code is entered; challenge is single-use; 5 codes per challenge; 10 failures lock for 15 minutes; recovery code works once; regenerated codes replace old ones; disabling removes the record; deletion cleanup; role CLI (first super administrator, last super administrator, last administrator, dry run, audit, sessions ended); dashboard counts from fixtures with the public verification rule, moderator/editor visibility; zeros for an empty catalog; no plugin-built indexes |
| Production build | exit 0; `/admin`, `/admin/moderation`, `/admin/security`, `/login/two-factor` are partial-prerender shells with dynamic content in Suspense |
| `npx playwright test --project dev --project prod` | **205/205** (regression; review server restarted with the new code, worthacent_dev, GET only) |
| `npx playwright test --project accounts` | **20/20** on worthacent_e2e_test (12 Phase 7 + 8 new: guests get not-found on all admin pages with no-store/noindex; expired 2FA step; moderator dashboard and optional 2FA; editor dashboard; administrator forced to set up 2FA, wrong password and wrong code refused, setup, dashboard with the audited action; two-step sign-in with wrong and right codes; recovery code once; forged Origin creates no session) |
| Accessibility | axe WCAG 2.2 AA: 0 violations on every new page state tested; targets ≥24 px in the admin main area |
| Responsive | no horizontal overflow at 320, 390, 768, 1024, 1440 px on the moderator, editor and administrator dashboards |
| Screenshots | `docs/screenshots/phase8/` (14 files, mobile 390 and desktop 1440). The setup key, setup link and recovery codes are masked in every screenshot (checked visually) |
| Secrets in logs | isolated server log scanned: no otpauth URI, setup key, recovery code, password value, test email address, session token or challenge cookie |
| Schema upgrade rehearsal (worthacent_test) | built the current schema, rolled it back to the worthacent_dev Phase 7 state with fixture records, then `initDatabase`: exactly the 3 differences `db:check` reports on worthacent_dev were applied (users validator updated, `two_factors` created with `user_unique`, `audit_logs.recent_activity` added); 0 collections with changed documents (SHA-256 snapshots); verify OK; a second run changed nothing. The first attempt ended with a network reset (ECONNRESET) from the database server before any result; the re-run passed |
| worthacent_dev | read-only checks only: 19 stores, 33 categories, 1 settings record, 104 audit records, no user accounts, no `two_factors`; `db:check` lists the 3 pending differences (D-075) |
| `npm audit` | 0 vulnerabilities |

**Defects found by the new tests and fixed:** (1) the dashboard's "Open the moderation queue" link was 20 px tall (now 44 px); (2) after 2FA setup replaced the session, the re-rendered page saw the deleted session and showed not-found; `getViewer` now reads `cookies()` (D-076); (3) recovery codes vanished in that re-render; they are now shown with the setup key, before confirmation (D-076). The Phase 7 unit assertion `isRole("editor") === false` was updated because decision B adds that role.

**Not run:** 2FA on worthacent_dev (its schema change awaits approval); real authenticator apps (the TOTP algorithm is checked against RFC 6238 vectors and accepted by the library); QR codes (none are shown).

## Phase 8A: approval follow-ups and schema applied (2026-12-18, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| worthacent_dev before `db:init` | read-only snapshot (per-collection document hashes, indexes, validators): 20 collections; 104 audit records, 33 categories, 1 settings record, 19 stores, no users |
| `npm.cmd run db:init` (worthacent_dev, owner-approved D-075) | applied exactly: `two_factors` created (validator, `user_unique`), users validator updated, `audit_logs.recent_activity` added. "Verification: schema matches code" |
| `npm.cmd run db:check` | "Schema matches code" |
| Snapshot comparison | all 20 existing collections hold identical documents; differences are only the new index and the new, empty `two_factors` collection |
| Authenticator code replay (`tests/integration/admin.test.ts`, now 21 tests) | a code that signed in once is refused a second time ("That code was already used"), with no session created; two simultaneous sign-ins with the same code: exactly one succeeds; the claim is stored only as an HMAC key; a wrong code does not consume a claim (5-per-challenge and lockout counts unchanged); CLI 2FA reset (dry run, applied, audited, sessions ended) |
| Recovery-code reuse | sequential reuse refused (existing test); two simultaneous uses of one recovery code: exactly one succeeds (new) |
| All five roles on the server (`tests/integration/admin-guards.test.ts`, 7 tests, new) | real sessions for member, moderator (with and without 2FA), editor, administrator and super administrator (each with and without 2FA): `adminGuard` matches the permission table for every permission; `requireAdmin` gives not-found / Security redirect / allowed exactly as specified; forged or missing Origin refused; direct calls to the moderation Server Action refused for a member and for administrators without 2FA, allowed for an enrolled administrator; security actions follow the same rules |
| Browser (accounts project) | 22/22 at that point, including replaying a captured moderation POST with an un-enrolled administrator session (refused, nothing changed) and replaying a used sign-in code (refused) |

## Phase 8B: merchants, categories, coupons and deals (2026-12-18, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| `npm run test:all` | **594/594** (38 files) |
| New unit tests `tests/unit/admin-catalog.test.ts` | 9: form fields to import rows (checkbox and one-per-line lists), Eastern-time conversion including daylight saving and the non-existent spring-forward hour, version stamp parsing, SEO block limits, page clamping, audit diff (changed fields only, ids and dates as strings, coupon codes never written), cents to dollars, fixed icon list |
| Updated unit test `tests/unit/admin.test.ts` | the admin navigation lists only pages that exist on disk; moderators see no catalog pages; editors and above see all sections |
| New integration tests `tests/integration/admin-catalog.test.ts` (worthacent_test) | 17: members, moderators, guests and forged Origins cannot write (nothing stored); store create with server-computed domain, search keys and letter (posted `searchKeys`, `stats`, `domain` ignored), audited, cache tags refreshed; field errors (unsafe URL, duplicate slug, duplicate domain, SEO length); stale version refused with no change; slug changes leave a 301, chains flattened, a reverted slug does not loop; merge needs MERGE and the correct password, is refused on a shared live code (code not shown), then moves coupons, reviews and saved stores (a conflicting review stays with the duplicate), disables the duplicate, adds the alias, redirects, recomputes counters and audits once without codes or passwords; categories: two levels only, unknown icons refused, a category with children cannot get a parent, up/down renumbering, moderators refused; coupons: start unverified (posted verification ignored), code never in the audit log, duplicate code refused, past expiry refused for new dates but an expired coupon can still be edited; deals: percentage computed (posted value ignored), unapproved image host and sale above original refused, slug change redirects |
| Production build | exit 0; the 12 new admin routes are partial-prerender shells; `ƒ Proxy (Middleware)` registered |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev, GET/HEAD only) |
| `npx playwright test --project accounts` | **27/27** on worthacent_e2e_test (12 Phase 7, 10 Phase 8A, 5 new: a moderator cannot open any catalog page; an editor creates a store, sees the invalid field focused with its message and values kept, renames it, and the old address answers **301** to the new one through the proxy; adds a category and reorders it with the keyboard; adds a coupon (expiry shown back in Eastern time, Not verified yet) and a duplicate code is refused on the field; adds a deal with a calculated 25%) |
| Accessibility | axe WCAG 2.2 AA: 0 violations on every catalog page state tested; targets ≥24 px in the main area |
| Responsive | no horizontal overflow at 320, 390, 768, 1024, 1440 px on every catalog page tested (wide tables scroll inside their own labelled region) |
| Screenshots | `docs/screenshots/phase8/admin-*.png` (12 new files, mobile 390 and desktop 1440; TEST FIXTURE data only) |
| worthacent_dev | not written. `db:check`: "Schema matches code" (8B needs no schema change); a new snapshot is identical to the post-`db:init` snapshot for every collection |
| Secrets in logs | both server logs scanned: no auth secret, database URI, otpauth URI or test password |
| `npm audit` | 0 vulnerabilities |

**Defects found by the new tests and fixed:** (1) table links in the admin lists were 17 px tall (now at least 24 px); (2) at 320 px the screen-reader-only status of the category move buttons escaped the table's scroll box and widened the page (the table region is now the positioning context).

**Test changes (not weakening):** the shared touch-target helper now measures a checkbox or radio by its wrapping `<label>`, which is the element that activates it (WCAG 2.5.8 measures the target, and these labels are 44 px tall). The 8A admin-navigation assertion now includes the four 8B sections. The catalog browser tests sign the editor in once per file, because sign-in is rate limited (10 per address, 30 per network address per 15 minutes) and the limits were not changed.

**Notes:** the old store address redirects after at most one minute, because the proxy reloads its redirect table once a minute; the browser test waits for it. The build log shows `[public-api]` messages for `/api/nav/categories` during prerendering; that route code is unchanged by Phase 8, the route builds as dynamic and its tests pass.

**Not run:** catalog writes on worthacent_dev (by design, nothing was written there); logo and product image uploads (milestone 8D).

## Phase 8C: moderation, users and affiliate links (2026-12-19, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| `npm run test:all` | **625/625** (40 files) |
| New unit tests `tests/unit/admin-8c.test.ts` | 9: rejection reasons (preset sentence, details, Other needs text, stored length limits); correction diff lists only changed, added and removed fields; administrators manage only lower ranks and nobody manages a super administrator; no network hosts approved yet (O-9); tracking parameters parsed strictly; links and parameters joined and split without loss; destinations accepted only as https public hosts on the merchant domain or an approved network host; review reports limited per member per day |
| New integration tests `tests/integration/admin-8c.test.ts` (worthacent_test) | 22: readiness of the new schema; guests, members and forged Origins refused on every 8C action with nothing written; staff roles follow the §2 matrix (direct Server Action calls); submissions listed and filtered, waiting oldest first; a corrected coupon is published with the corrected values and the originals stay in the audit log; corrections pass the public rules (store domain, valid code); a moderator cannot decide their own submission or decide one twice; rejection with a preset reason and details shown to the submitter; duplicate warnings and spam hints from real records; members report a published review once each, never their own; dismissing reports keeps the review, removal needs a reason, notifies and recomputes the rating; user search and filters; suspension ends sessions, refuses sign-in and treats the account as signed out; actions only on lower-ranked accounts, never oneself or a super administrator; role changes by the matrix with the password, ending sessions; staff roles refused for unconfirmed emails, and a super administrator demoted only by another; affiliate destination validation; a store-level link with tracking parameters (password needed) used by outbound clicks; one active link per scope, fallback to the merchant website when deactivated, only real clicks counted; offer-level links limited to offers of the same store and conflicting edits refused; store merge writes nothing when a step inside the transaction fails, and otherwise moves every related record exactly once with nothing duplicated or lost |
| Updated tests | `tests/unit/admin.test.ts` and `tests/e2e/accounts/admin.spec.ts`: navigation now lists 11 sections (moderators: Dashboard, Moderation queue, Submissions, Reviews, Users, Security). `tests/integration/admin-guards.test.ts`: the 152-request role matrix test got a 120 s timeout (it took about 25 s alone and timed out at 30 s in the full suite); no assertion changed |
| Production build | exit 0; 9 new admin routes are partial-prerender shells; **no `[public-api]` lines** (cause and fix in D-079) |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev, GET/HEAD only) |
| `npx playwright test --project accounts` | **34/34** on worthacent_e2e_test (27 earlier, 7 new in `staff.spec.ts`: the super administrator sets up 2FA and sees every 8C section; a member's submission and review reach the moderation pages; a moderator corrects a submission before approving and the history shows it; a member reports a published review and a super administrator removes it with a reason; affiliate link with a validated destination, password, a refused off-domain link, and deactivation falling back to the merchant; a moderator can view users but not manage them or open affiliate links; suspension signs the moderator out at once, sign-in is refused, reinstatement restores it) |
| Accessibility | axe WCAG 2.2 AA: 0 violations on every 8C page state tested; targets ≥24 px |
| Responsive | no horizontal overflow at 320, 390, 768, 1024, 1440 px on every 8C page tested |
| Screenshots | `docs/screenshots/phase8/`: 12 new pairs (mobile 390, desktop 1440): submissions, submission detail, approved with corrections, review report, reported reviews, review detail, affiliate links (empty, new, detail), users, user profile, suspended user. TEST FIXTURE data only |
| worthacent_dev | not written. A new snapshot is identical to the 8B snapshot for all 21 collections (counts and content hashes). `db:check` reports exactly the proposed 8C change as drift: `click_events` index `affiliate_clicks`, `users` validator, `review_reports` collection |
| Secrets in logs | 7 secret values from the environment files checked against 924 log, result and doc files: none found |
| `npm audit` | 0 vulnerabilities |

**Defects found by the new tests and fixed:** (1) React 19 resets a form after its action returns, so after a failed rejection the radio buttons showed Approve while the form would send Reject; the decision and scope radios are now uncontrolled and re-keyed on the value the server returns. (2) The report form hint failed colour contrast on the grey panel (panel now white). (3) At 320 px the detail pages were 335 px wide, because the mobile grid had an implicit column sized by the widest control (now one explicit column, `min-w-0`). (4) "1 reviews" on the user profile (plural fixed).

**Not run:** suspension and review reporting on worthacent_dev (they need the proposed schema change; until then suspension says it is not available yet and the Report button is hidden). Affiliate network hosts: the list is empty until O-9, so only merchant-domain links can be saved.

## Phase 8C: schema applied to worthacent_dev (2026-12-19, assistant-run)

Owner-approved. Read-only snapshot before; `npm run db:init` created the `click_events` index `affiliate_clicks`, updated the `users` validator and created `review_reports` with its two indexes ("Verification: schema matches code"); `db:check`: schema matches code. Snapshot after: 20 of 22 collections identical in count and content hash; the only differences are the new index (same documents) and the new empty collection. The 19 published stores, 33 categories, the settings document and the 104 audit entries are unchanged.

## Phase 8D: media library, homepage settings, verification records, import and export (2026-12-19, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| `npm run test:all` | **666/666** (43 files; 625 before 8D) |
| New unit tests `tests/unit/admin-8d.test.ts` | 10: the file type is read from the first bytes, not the name; images are rotated upright from the orientation tag before the size check; small images are never enlarged and keep transparency; animated images are refused; every purpose has a size box (logos at most 200 KB, others at most 1 MB); sizes formatted and public and staff addresses built; uploaded file names cleaned; only approved hosts and published library paths are displayable; a store logo resolves to its published library image or nothing (initials); unpublished library deal images are skipped and the deal's own description wins over the image's alt text |
| New integration tests `tests/integration/admin-8d-media.test.ts` (worthacent_test) | 14: the media collections exist; guests, members, moderators and forged Origins refused with nothing stored; type detected from the bytes; size, dimension and frame limits; alt text and rights confirmation required, rights notes for anything but own work; EXIF removed and WebP output within limits; files stored in GridFS and removed with the item; duplicates found by hash; search and filters; public route serves published items only (304 on ETag) and the staff route needs `content.manage`; store logo and deal image attachment shown only when published, placeholders otherwise; archive and delete refused while in use; delete race keeps a reference saved at the same moment; changing the rights needs a new confirmation |
| New integration tests `tests/integration/admin-8d.test.ts` (worthacent_test) | 17: homepage settings refused for members, moderators and forged Origins; every value validated, unknown or unpublished pinned coupons refused; save audited, homepage cache refreshed, a stale form refused; hidden sections removed without adding any; banner links internal only and banner-kind images only; banner shown only when on, in its dates and published, and its image cannot be deleted while used; invalid stored settings fall back to the defaults. Verification records refused for guests, members and forged Origins; method, result, date (not future, within 365 days), note and confirmation validated; a recorded check updates the coupon's status, is audited, and a double submit is refused; a later failed merchant confirmation wins; the queue lists failed, reported (distinct unflagged votes only) and never-checked live coupons, never drafts; rules for administrators only, versioned and audited. Exports 404 for guests, members, moderators and unknown files; import columns; codes only for published coupons; no email addresses; audited; formula cells guarded. Import dry run writes nothing and reports per line; refused record types and wrong file types never reach the plan; commit for administrators only, with the password, the reviewed file and options, and unchanged counts; records audited with the administrator as actor |
| Updated tests | navigation lists in `tests/unit/admin.test.ts`, `tests/e2e/accounts/admin.spec.ts` and `staff.spec.ts` (Verifications, Media, Homepage, Import and export) |
| Production build | exit 0; new admin routes are partial-prerender shells; `/media/[publicId]/[file]` and `/admin/export/[file]` are dynamic; **no `[public-api]` lines**; no warnings |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev, GET/HEAD only) |
| `npx playwright test --project accounts` | **38/38** on worthacent_e2e_test (34 earlier, 4 new in `content.spec.ts`: an editor uploads a banner (generated TEST FIXTURE image), sees the preview and publishes it; turns on the homepage banner (an external link is refused) and the homepage shows it from `/media/{id}/full.webp` as WebP; records a verification from the queue and sees it in the history, without access to the rules; runs an import dry run with errors, then a clean one, cannot commit, and downloads a stores export) |
| Accessibility | axe WCAG 2.2 AA: 0 violations on every 8D page state tested; targets ≥24 px |
| Responsive | no horizontal overflow at 320, 390, 768, 1024, 1440 px on every 8D page tested |
| Screenshots | `docs/screenshots/phase8/`: 6 new pairs (mobile 390, desktop 1440): media detail, media list, homepage settings, verifications, verification recorded, import dry run. TEST FIXTURE data only |
| worthacent_dev | not written by 8D. A new snapshot is identical to the post-8C snapshot for all 22 collections (counts, content hashes, indexes). `db:check` reports exactly the proposed 8D change as drift: `media`, `media_files.files`, `media_files.chunks` missing |
| Secrets in logs | 7 secret values from the environment files checked against 472 source, test, script and doc files: none found |
| `npm audit` | 0 vulnerabilities |

**Defects found by the new tests and fixed:** (1) Atlas refuses `$in` in a `listCollections` filter ("can't get regex from filter doc"); the media readiness check now lists the names and compares them in code. (2) The first verification-rules save in the test hit a real version conflict, because `db:init` seeds the rules document; the test now posts the loaded version (the action was right). (3) Moderators now see Verifications in the admin navigation; the end-to-end expectation was updated. (4) On desktop the five offer-group selects in homepage settings were too narrow to read; they now use two columns. (5) The verification page showed the raw coupon status; it now shows the label.

**Not run:** the media library, store-logo and deal-image pickers and the homepage banner on worthacent_dev (they need the proposed schema change; until then the media pages say the library is not available yet and the site keeps its placeholders). Import commit and rules editing in the browser (administrator-only and 2FA-protected; covered by the integration tests, not the end-to-end suite, to keep sign-ins within the rate limit). No third-party images were uploaded anywhere.

## Phase 8D: schema applied to worthacent_dev (2026-12-19, assistant-run)

Owner-approved. Read-only snapshot before; `npm run db:init` created `media`, `media_files.files` and `media_files.chunks` with their validators and indexes; `db:check`: schema matches code. Snapshot after: 22 of 25 collections identical in count and content hash; the only differences are the three new empty collections. The 19 published stores, 33 categories, the settings document and the 104 audit entries are unchanged. No media was uploaded to worthacent_dev.

Approval follow-ups, verified on worthacent_test and worthacent_e2e_test (authentication and rate limits unchanged):

- **Import approval checks the file, not the counts.** The commit must match the SHA-256 hash of the exact file bytes that were reviewed and a SHA-256 fingerprint of the reviewed plan (the update option, every planned action and change, and the version of each existing record). The integration test `commit compares the exact file bytes and a fingerprint of the plan, not only the counts` confirms a file with one character changed is refused, and a store edited in the database after the dry run is refused although the counts are identical, with nothing written; a fresh review then commits. A changed option alone is not tested separately; it is part of the fingerprint.
- **Import commit in the browser:** dry run, then a wrong password (refused, the reviewed report stays on screen), then a commit with the password. The imported store is a draft and its public page shows the not-found page.
- **Verification rules editing in the browser:** an invalid value is refused, then a valid change is saved and audited and the original value is restored.
- **Images:** upload, WebP optimization, publication, staff-only access before publication, `content.manage` permission, refusal to delete while in use and public display are covered by the 8D tests above, and in 8E for article, author and sharing images.

## Phase 8E: content, authors, research, SEO, redirects, audit log and settings (2026-12-19, assistant-run, Node.js 24.24.0)

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| `npm run test:all` | **697/697** (45 files; 666 before 8E). The first run was 695/696; the homepage component test expected no `/blog/` links and was updated for the now-available guides band. A Markdown link-parsing defect was then fixed and a test added |
| New unit tests `tests/unit/content-8e.test.ts` | 17: Markdown output escapes HTML and script; only safe link targets (internal paths, https); balanced parentheses in link targets; heading levels; article and author form parsing (publish needs at least 300 characters of text, at least one author, at most five, source lines "label \| https URL"); author consent rules; redirect source and target rules (private prefixes refused, listings refused); audit filters; SEO page keys; navigation permissions |
| New integration tests `tests/integration/admin-8e.test.ts` (worthacent_test) | 13: collections and validators (the database refuses a published author without consent and a published article without authors, excerpt or date); permissions for every action; consent recorded and audited; publish rules, public visibility and homepage guides; unpublishing refused while it would break a published page; slug change creates a redirect; only drafts can be deleted, with the password; featured image attachment and media usage; SEO save with version check and internal canonical paths; redirects (loops, chains and live pages refused, repoint, deactivate, three audit entries); the audit viewer shows only the viewer's own entries for moderators and editors; the CSV export bytes start with a BOM and contain account ids only |
| Updated tests | `admin-8d.test.ts` (rules save now returns to Settings; a wrong-password commit keeps the reviewed report); navigation lists in `admin.test.ts`, `admin.spec.ts`, `staff.spec.ts`, `navigation-and-design.test.ts`, `store-page.test.ts`; `home.test.tsx`; `production.spec.ts` content-pages test (below) |
| Production build | exit 0; new admin routes are partial-prerender shells; `/admin/audit-logs/export` is dynamic; **no `[public-api]` lines**; no warnings |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev, GET/HEAD only). The content-pages test now checks that `/blog/`, `/research/` and article and author addresses show the not-found page with noindex and no article while none is published |
| `npx playwright test --project accounts` | **42/42** on worthacent_e2e_test (38 earlier, 4 new in `staff.spec.ts`: import commit; verification rules in Settings; author with recorded consent, research article, preview and public article, research, blog, author pages and homepage guides; SEO settings applied to a page, a redirect behind the password answering 301, and the audit log with CSV). One earlier run failed once: the login page took 10.4 s on the dev server against a 10 s limit. Reseeded and rerun with no limits changed: 42/42 |
| Accessibility | axe WCAG 2.2 AA: 0 violations on every 8E page state tested; targets at least 24 px |
| Responsive | no horizontal overflow at 320, 390, 768, 1024, 1440 px on every 8E page tested |
| Screenshots | `docs/screenshots/phase8/`: 14 new pairs (mobile 390, desktop 1440): import committed, settings, author new, author edit, article edit, articles, public article, public research, public author, SEO list, SEO page, redirect, audit log. TEST FIXTURE data only, on worthacent_e2e_test. Earlier-phase screenshots rewritten by the test runs were restored |
| worthacent_dev | not written by 8E. A new snapshot is identical to the post-8D snapshot for all 25 collections. `db:check` reports exactly the proposed 8E change as drift: `articles`, `authors`, `seo_metadata` missing |
| Secrets in logs | 7 secret values checked against 515 files: none found |
| `npm audit` | 0 vulnerabilities |

**Defects found and fixed:** (1) a wrong password at import commit showed no error and dropped the reviewed report; the report is now kept with the password error. (2) Markdown links whose target contained parentheses left a stray ")". (3) Small targets on the public article (list links, sources, author link) and on "Manage redirects"; now at least 24 px. (4) Two fields shared an accessible name with their section ("Sources"); the field is now "Source links", and the sharing-image picker has its own legend. (5) Homepage component test and production content-pages test updated for the now-available content routes.

**Known limitation:** in dev and production, a not-found content page streams with HTTP 200 (not 404) and noindex. This is the same issue as D-064, which is already a mandatory Phase 10 launch fix; that item now also covers the content addresses.

**Not run:** content, authors, SEO and redirect management on worthacent_dev (they need the proposed 8E schema change; until then the pages say the feature is not available yet, and `/blog/` and `/research/` show the not-found page). No real articles or authors exist: none were written or invented. Authors need real people with recorded consent (D-047).

## Phase 8: closing (2026-12-20, assistant-run, Node.js 24.24.0)

Owner-approved: the 8E implementation and its schema change.

**8E schema applied to worthacent_dev.** Read-only snapshot before (identical to the post-8D snapshot, 25 collections); `npm run db:init` created `articles` (indexes `slug_unique`, `published_recent`, `kind_published_recent`, `author_published_recent`, `featured_media`), `authors` (`slug_unique`, `status_name`) and `seo_metadata`, each with its validator; `db:check`: schema matches code. Snapshot after: 25 of 28 collections identical in count, content hash and indexes; the three new collections are empty. The 19 published stores, 33 categories, the settings document and the 104 audit entries are unchanged. A further snapshot after every test run below is identical to the post-init snapshot (28 of 28).

**New and admin content pages on worthacent_dev (guest, GET only):** `/blog/`, `/research/`, `/blog/{unknown}/`, `/author/{unknown}/` and every 8E admin page show the not-found page with `noindex`; `/admin/audit-logs/export/` answers 404. No article or author exists on worthacent_dev, so the content pages stay not found (HTTP 200 while streaming, D-064). The signed-in flows were tested on worthacent_e2e_test (below).

| Check | Result |
|---|---|
| New regression test (`admin-8d.test.ts`) | "commit is refused when an option is changed after the dry run, in either direction, and nothing is written": reviewed with updates allowed and committed with updates off, reviewed with updates off and committed with updates on, and the same file committed as a different record type are all refused; the store and the `import.commit` audit count are unchanged. 19/19 in the file |
| Lint, typecheck | clean |
| `npm run test:all` | **698/698** (45 files). An earlier run was interrupted when the computer went to sleep (two two-factor tests reported durations of hours); it was stopped and rerun from the start |
| Production build | exit 0; no warnings, errors or `[public-api]` lines |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev with the 8E collections, GET/HEAD only) |
| `npx playwright test --project accounts` | **42/42** on worthacent_e2e_test (reseeded) |
| `npm audit` | 0 vulnerabilities |
| Secrets in logs | 7 secret values checked against 997 files (source, tests, scripts, docs, test results and the session's logs): none found |
| `MASTER_PROMPT.md`, `AGENTS.md` | unchanged |

Earlier-phase screenshots rewritten by the test runs were restored; only `docs/screenshots/phase8/` changed.

## Phase 9: verification and analytics (2026-12-20, assistant-run, Node.js 24.24.0)

Implemented per D-082; pending owner review. The schema change (`daily_statistics`) is tested on worthacent_test, worthacent_e2e_test and worthacent_bench_test only; it is **not applied** to worthacent_dev. *(Later: applied on 2026-12-21 after a verified backup; see "Phase 9: `daily_statistics` applied to worthacent_dev".)*

| Check | Result |
|---|---|
| Lint, typecheck | clean |
| New tests | `tests/unit/analytics-9.test.ts` 11/11 (report periods and days, retention window, countable days, the feedback endpoint's origin check); `tests/integration/analytics-9.test.ts` 9/9 (closed validator, click privacy, click report, retention window, rollup permissions and audit, rollup totals, idempotence and retention, snapshot and history, verification report from trusted records only, vote set-aside and restore, catalog report) |
| `npm run test:all` | **717/718** (47 files). The one failure is `tests/unit/brand.test.ts` "no temporary SVG icon, ¢ mark component or text wordmark remains in the source": **timed out at 5 s** (9.6 s) while every worker was starting; it walks the whole source tree. Its time limit was not changed. Run alone it passes in 0.35 s, and the whole unit project passes **344/344** in 1.6 s. The same timeout happened in an earlier interrupted run when free memory was low (about 1.3 GB of 16 GB); no source file matches its pattern. Earlier attempts: one lost DNS to the database mid-run (every database file failed to connect; not a code failure), one was cut off when the session ended |
| Production build | exit 0; no warnings, errors or `[public-api]` lines; `/admin/reports` built |
| `npx playwright test --project dev --project prod` | **205/205** (worthacent_dev, GET/HEAD only; no `ECONNREFUSED`) |
| `npx playwright test --project accounts` | **44/44** on worthacent_e2e_test (reseeded); new: vote set-aside and restore, reports and the daily statistics update |
| `npm audit` | 0 vulnerabilities |
| worthacent_dev | read-only snapshots before and after every run: 28 of 28 collections identical to the Phase 8 close snapshot. `db:check`: the only difference is the missing `daily_statistics` collection |
| Secrets | 7 secret values checked against 1,037 files: none found (one scratchpad log holding the database host name from a DNS error was deleted first) |
| `MASTER_PROMPT.md`, `AGENTS.md` | unchanged |

**Performance** (`npm run bench:analytics`, isolated `worthacent_bench_test`, BENCH FIXTURE data, dropped afterwards; 300,000 clicks, 5,000 coupons, 20,000 votes, 5,000 checks):

| Query | Time | Plan |
|---|---|---|
| Click report, 7 / 30 / 90 days | 777 / 820 / 2,185 ms | IXSCAN `retention_ttl` |
| Verification report | 538 ms | COUNT_SCAN `live_feed` |
| Expiry and discounts | 675 ms | |
| History | 253 ms | IXSCAN `day_metric_store_unique` |
| Rollup, first full run / 2-day run | 87.5 s / 9.9 s | `$merge` on the unique index |

**Defects found and fixed during Phase 9:**
1. **Feedback refused for genuine visitors (Phase 4 code).** The same-origin check compared `Origin` only with the host in `request.url`; `next dev --hostname 127.0.0.1` rebuilds that URL as `localhost`, so a real vote got 403 (a reverse proxy can do the same). It now also accepts the host the browser addressed (`Host`). Other sites, a missing or `null` Origin and lookalike hosts are still refused: unit tests, a live probe (`127.0.0.1` → accepted, other site → 403) and the prod test "feedback rejects cross-site and unknown offers".
2. **Rollup speed.** One upsert per row took 391 s for a full backfill of the benchmark; moved to `$merge` (88 s). The admin button covers the last 7 days; the command takes `--days`.
3. **Rollup update pipeline.** A scripted edit had turned `$$new.value` into `$new.value` (JavaScript replacement strings treat `$$` as `$`), so the second run failed validation; fixed and covered by the idempotence test.
4. **Report chart labels** were cut off ("No…", "De…") on 30- and 90-day charts; the first and last labels now overflow their narrow columns inward.
5. Test-only: a locator matched both the period form and its select (`exact: true`); the vote test expected a member name, but votes are keyed to the browser session (D-017) and listed as "Guest".

**Environment note:** two development servers started earlier in the session had grown to 7.4 GB and 2.6 GB and left 2 MB free, which made browser tests time out; they were restarted. No limit or timeout was raised.

Earlier-phase screenshots rewritten by the test runs were restored; only `docs/screenshots/phase9/` is new.

## Phase 9: approval-readiness checks (2026-12-21, assistant-run, Node.js 24.24.0)

Conditional approval by the owner (2026-12-21): investigate the remaining timeout, review the `daily_statistics` migration, document the open decisions. No database change, commit or Phase 10 work.

| Check | Result |
|---|---|
| `test:all` (unchanged configuration and limits, JSON timings recorded) | **718/718** (47 files, 997 s). The brand source-scan test passed in 345 ms |
| The earlier timeout (`tests/unit/brand.test.ts`, "no temporary SVG icon, ¢ mark component or text wordmark remains in the source") | **Not a test defect.** It checks the intended requirement (no `LogoMark`, `/icon.svg` or `>ACent<` in any `.ts`, `.tsx` or `.css` file under `src/`) in one synchronous pass: 641 `stat` calls and 424 file reads, about 0.2–0.4 s normally. It is the first unit file to start (0.0 s), while every worker is starting. In the two failing runs, test-environment setup took 24% of the run time against 2–3% in the passing runs (Phase 8 close and this run), and free memory was 1.3–2.8 GB: start-up contention. No limit was raised and the test was not changed. A run interrupted on 2026-12-20/21 while the computer slept (durations of 6–9 hours, dropped database connections) is not counted; in it, too, the brand test passed (200 ms) |
| worthacent_dev | read-only inventory (counts, document hashes, validators and full index definitions): 28 collections, 19 of 19 stores published, 33 of 33 categories published, 104 audit entries, settings `verification_rules`; identical to the Phase 8 close snapshot. `db:check`: MongoDB 8.0; the only difference is the missing `daily_statistics` |

**Findings from the migration review (no change made):**
- `npm run db:init` visits every collection: it creates missing ones with their validator, runs `collMod` only where a validator differs (none today), calls `createIndex` for every defined index (a no-op when an identical index exists), changes the click-retention TTL in place only if `CLICK_EVENT_RETENTION_DAYS` differs from the live index (it matches today), and inserts the `verification_rules` settings document only if missing (it exists). It never drops anything. The steps are not one transaction: a failure part-way leaves the earlier steps applied, and a rerun completes them.
- A store merge moves the source store's `click_events` to the target (`src/features/admin/catalog/stores.ts`), but not its `daily_statistics` rows. Site-wide totals are unaffected; per-store rows already written stay under the merged store, and days older than the click retention cannot be recounted for the target. No page shows per-store history yet. A fix (moving and summing those rows in the merge transaction) awaits the owner's approval. *(Later: approved and implemented on 2026-12-21; see "Phase 9: corrections".)*
- The rollup groups the "distinct browsers per day" count by day and browser key; at large volumes this group can exceed MongoDB's 100 MB per-stage memory and must spill to disk (allowed by default on MongoDB 8.0; whether the Atlas cluster tier permits it is unverified). The benchmark had at most 20,000 browser keys. *(Later: the rollup now counts one day at a time; see "Phase 9: corrections". The click report is unchanged, a known limitation.)*

## Phase 9: corrections (2026-12-21, assistant-run, Node.js 24.24.0)

Two narrowly scoped corrections approved by the owner on 2026-12-21. No database change to worthacent_dev, no commit, Phase 9 stays open.

**1. Store merge moves per-store daily statistics** (`src/features/analytics/merge.ts`, new; called from `mergeStores` in `src/features/admin/catalog/stores.ts`; `STORE_METRICS` in `src/features/analytics/model.ts`). Inside the existing merge transaction, every `daily_statistics` row of the duplicate store for `clicks.coupon_reveal|deal_out|store_visit|affiliate` is added (`$inc`, upsert on the unique day + metric + store key) into the kept store's row for the same day and metric, then the duplicate's rows are deleted. Site-wide rows (no `storeId`) and snapshot metrics are not touched, so site-wide totals cannot change. A second merge of the same duplicate finds no rows and changes nothing. When the collection does not exist yet (worthacent_dev today) the step is skipped (`analyticsReady`), because a write inside a transaction would create the collection without its validator. Permissions, password check, audit entry and redirect are unchanged.

**2. Rollup counts distinct browsers one day at a time** (`distinctDailyCounts` in `src/features/analytics/rollup.ts`). The previous single aggregation grouped every (day, browser key) pair of the whole range at once, which at large volumes can exceed MongoDB's 100 MB per-stage memory. It is now one aggregation per Eastern Time day (same `$match` on `createdAt` and string `dedupeKey`, same `retention_ttl` index), four days at a time. `allowDiskUse` was not chosen: whether the Atlas tier permits spilling is unverified, and it would not bound memory. The metric definition is unchanged.

| Check | Result |
|---|---|
| New integration tests (`tests/integration/admin-8c.test.ts`, TEST FIXTURE rows on worthacent_test) | merged counts summed per day and metric, including an overlapping day; duplicate keeps no row; site-wide row unchanged; one row per key; a repeated merge moves nothing more; the existing mid-transaction failure test now also proves `daily_statistics` is rolled back; a merge never creates the missing collection |
| New integration test (`tests/integration/analytics-9.test.ts`) | `distinctDailyCounts` returns exactly the same per-day counts as the previous single aggregation (kept in the test as reference) over day boundaries (first and last millisecond), repeated keys, keyless clicks; a day without clicks returns nothing |
| Mutation check | with the merge call disabled, 2 of the new tests fail; restored |
| Affected files | 35/35 (admin-8c + analytics-9) |
| `npm run bench:analytics` (isolated worthacent_bench_test, dropped) | full rollup 95.5 s (448 site-wide rows) against 87.5 s earlier; 2-day rollup 9.9 s against 9.9 s; report timings within earlier range; same index plans. One measurement each on a day when seeding was also slower (170 s against 121 s): **no speed claim**; the change bounds memory per aggregation |
| `test:all` run 7 (after both fixes) | 715/722: 7 failures, all in `tests/integration/real-content.test.ts` (import and publish workflow, not touched by either fix): two timeouts (one test took 228 s where it normally takes about 21 s) and five assertions that depend on them |
| `real-content.test.ts` alone, unchanged | 11/11 (76 s; the 228 s test took 21 s) |
| `test:all` run 8, unchanged configuration and limits | **722/722** (47 files, 884 s) |
| lint, typecheck (`next typegen && tsc`) | exit 0, exit 0 |
| `npm run build` | exit 0, no warnings, 89/89 pages |
| Playwright dev + prod | **205/205** |
| Playwright accounts (isolated worthacent_e2e_test, reseeded) | **44/44** |
| `npm audit` | 0 vulnerabilities |
| Secret scan | 0 hits in 1,058 files; `.env.local` ignored by git |
| worthacent_dev (read-only inventory) | identical to the pre-migration baseline: 28 collections, document hashes, validators and indexes; 19/19 stores and 33/33 categories published, 104 audit entries |

Not changed (owner decision): the click report on `/admin/reports/` still counts distinct browsers for up to 90 days in one aggregation; per-day processing there would mean up to 90 queries per page view.

## Phase 9: backup before the `daily_statistics` migration (2026-12-21, assistant-run, owner-approved option B)

| Step | Result |
|---|---|
| Export of worthacent_dev (read-only: `listCollections`, `listIndexes`, `find`) | 28 collections, canonical EJSON per collection plus a manifest (counts, SHA-256, validator options, full index definitions); 217 KB, kept privately outside the repository, never committed. Non-empty: stores 19, categories 33, audit_logs 104, settings 1 |
| Restore test into the separate `worthacent_restore_test` (did not exist beforehand) | every one of the 28 collections restored with matching documents (SHA-256), validator options and index definitions; the test database was dropped afterwards (confirmed absent) |
| worthacent_dev after the export | read-only inventory identical to the pre-migration baseline (0 of 28 collections differ); `db:check` reports only the missing `daily_statistics` |

Atlas snapshot availability is still unverified (dashboard check by the owner). `db:init` has not been run.

## Phase 9: `daily_statistics` applied to worthacent_dev (2026-12-21, assistant-run, owner's conditional approval)

| Step | Result |
|---|---|
| Backup preserved | the verified export copied to a private local folder outside the repository and outside temporary folders (not synced: the Documents folder is local, not redirected to OneDrive; not in any git repository); 29 of 29 files identical by SHA-256 to the original; all 28 collection files match the hashes in the manifest (database `worthacent_dev`) |
| Target and environment | `.env.local` `MONGODB_DB="worthacent_dev"`; no `MONGODB_DB`, `MONGODB_URI` or `CLICK_EVENT_RETENTION_DAYS` override in the shell (retention default 90, equal to the live TTL index) |
| Code | `src/lib/db/init.ts` unchanged since Phase 1; collection, validator and index definitions identical to commit 759722f (the reviewed state) |
| Other processes | no Node.js or MongoDB tool process running |
| Before | read-only inventory identical to the baseline (0 of 28 differ); `db:check` reported only `daily_statistics — missing collection` |
| `npm.cmd run db:init` | exit 0. 28 collections "collection exists · validator unchanged", no index created on them; `daily_statistics` "collection created · validator set · indexes created: day_metric_store_unique, store_history"; `settings.verification_rules: exists`; "Verification: schema matches code." |
| `npm run db:check` | exit 0, "Schema matches code." |
| After | 29 collections; the 28 existing ones identical to the baseline (documents, validator options, indexes); stores 19/19 and categories 33/33 published, audit_logs 104, settings `verification_rules` |
| `daily_statistics` | 0 documents; validator strict / error, required `day, metric, value, computedAt`, no other fields allowed; indexes `_id_`, `day_metric_store_unique` {metric, day, storeId} unique, `store_history` {storeId, metric, day↓} partial on `storeId` of type objectId |

No discrepancy. No data was seeded and the rollup was not run, so `daily_statistics` stays empty until an administrator runs it.

## Phase 9: closure (2026-12-21, owner approval)

The owner approved closing Phase 9 under its approved revised scope, on the evidence recorded in the Phase 9 sections above (latest: `test:all` 722/722, build exit 0, Playwright dev + prod 205/205, accounts 44/44, `npm audit` 0, secret scan 0 hits; verified backup with restore test; `daily_statistics` applied with 28 of 28 existing collections unchanged). No test, build, migration or data change was run for the closure itself. Closure-readiness check before it: worthacent_dev read-only inventory identical to the post-migration snapshot (29 collections, 0 differ); backup files unchanged by SHA-256.

Deferred, not completed: public historical charts on store pages, community checkout evidence submission. Not verified: behaviour at high click volumes (the click report's 90-day distinct count is a known limitation, to be re-evaluated at about 1 million clicks in 90 days).
