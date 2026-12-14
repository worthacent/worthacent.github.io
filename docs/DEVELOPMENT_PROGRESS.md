# WorthACent — Development Progress & Checklist

Legend:

- `[ ]` not started
- `[~]` in progress or partially verified
- `[x]` done **and tested** (Definition of Done, §37)
- `[!]` blocked (see the reason given)

## Phase 0 — Inspection and planning (2026-12-12) ✔
- [x] Inspect workspace, versions, bundled Next 16.5 docs
- [x] Store the master prompt verbatim (`docs/MASTER_PROMPT.md`)
- [x] Requirements analysis, architecture, schema strategy
- [x] Owner approval of the foundation (2026-12-12)

## Competitor visual analysis (2026-12-12) ✔
- [x] 15 screenshots analyzed → `docs/COMPETITOR_ANALYSIS.md` (OBSERVED / CONFIRMED / UNVERIFIED)
- [x] Q-1 to Q-10 answered (D-031)
- [~] Screenshots: batch 2 received. G-1 and G-2 mostly answered, G-11, G-13 and G-14 partly. Open: G-3 to G-10, G-12, G-15 to G-20

## Phase 1 — Foundation  ·  ✔ **COMPLETED 2026-12-12**: validated on Node 26.15.0 and Node 24.24.0
- [x] Project moved to `src/`, `@/*` → `./src/*`
- [x] Runtime target Node 24 LTS (Hostinger-supported): `engines`, `.nvmrc`, `@types/node` ^24
- [x] Dependencies: mongodb 7.10.0, zod 4.6.7, server-only (runtime). vitest 5.1.2, tsx 4.23.15, @next/env 16.5.1 (dev). `npm audit`: 0 vulnerabilities
- [x] `trailingSlash`, `poweredByHeader: false`, baseline security headers (verified on `next start`)
- [x] Validated env (`src/lib/env.ts`) and `.env.example` (placeholders only)
- [x] Reusable MongoClient (`src/lib/db/client.ts`)
- [x] Zod document models for 14 collections, `$jsonSchema` validators, named indexes
- [x] Idempotent `db:init` (never drops anything, seeds only configuration) and read-only `db:check` with drift detection
- [x] Repositories: stores, categories, coupons, verification records, votes, settings, clicks, audit logs, rate limiter
- [x] Verification rules as pure functions (approved thresholds, admin-editable via settings)
- [x] Guest-vote rate limiting: session plus daily-rotating IP HMAC, trusted-proxy parsing, 24 h expiry enforced by TTL and in code (D-023)
- [x] Display time zone America/New_York, US formats, relative times (D-024)
- [x] Atlas connection, `db:init` (owner), `db:check`: schema matches code
- [x] Integration tests 48/48 (validators, indexes, repositories, rate limits). Dev DB contains no fixtures
- [x] Unit tests 72/72, full suite 120/120, ESLint clean, typecheck clean, build OK, audit 0
- [x] Vitest drive-letter failure root-caused (duplicate ESM loading under `d:` and `D:` URLs). **Temporary** launcher workaround (D-027)
- [x] ESLint 10 with no peer conflicts: eslint-config-next replaced by ESLint-10-compatible plugins, same rule coverage (D-026)
- [x] **Node 24.24.0 run (owner):** clean install, audit 0, lint, typecheck, unit 72/72, integration 48/48, build, `db:check` all passed (TESTING_REPORT N1–N9)
- [x] Local git checkpoint "Complete Phase 1: validated project foundation and MongoDB integration" (not pushed)
- [x] Moved to Phase 2: base UI primitives (built in Phase 2)

## Phase 2 — Branding and global layout  ·  plan approved 2026-12-12 (D-029 to D-034). **COMPLETE 2026-12-14.** Visually approved (D-043); Node 24.24.0 validation passed; test-only fixes D-049 and D-050 approved by the owner; local checkpoint created.
- [x] Branding, palette, typography, footer option and dependencies approved
- [x] Batch-2 competitor screenshots analyzed (COMPETITOR_ANALYSIS §12). Remaining gaps: G-15 to G-20
- [x] G-15 manual menu tests recorded (COMPETITOR_ANALYSIS §13). G-20 deferred to Phase 4, G-18 optional, G-17 not supplied (repeats)
- [x] Design tokens, Inter (self-hosted), base styles, focus ring, reduced motion (DESIGN_SYSTEM.md)
- [x] Root layout (`lang="en-US"`, skip link, metadata, noindex), `(site)` layout, home, error, loading and 404 pages, SVG icon
- [x] UI primitives: 30 exported components in 22 files under `src/components/ui/` (DESIGN_SYSTEM §5)
- [x] Central navigation config (D-032). Production shows only links whose pages exist
- [x] Desktop header: Stores (A–Z + # tabs), Categories, Deals, Holidays, search, Sign in / account, Submit +
- [x] Mobile header: full-screen menu and full-screen search (D-037)
- [x] Search combobox plus two rate-limited, no-store endpoints (D-040)
- [x] Footer: Option A, accordions under 768px, A–Z row, affiliate line
- [x] Development-only showcase `/dev/components/`, absent from production builds (D-035)
- [x] Tests (final): unit 102, component 38, integration **68**, Playwright 52 = **260**. Earlier: integration 63, Playwright 52 (dev 38, prod 14), all passing after review round 1 (TESTING_REPORT Phase 2)
- [x] Screenshots: 37 files in `docs/screenshots/phase2/` (regenerated after review round 1)
- [x] Owner visual review, round 1: design approved in principle. Requested refinements implemented (D-041): tablet footer, mobile menu order, View all stores, account menu height and Sign out, search width and name truncation
- [x] Hydration warning investigated: caused by the test tool, fixed in the tests (D-042)
- [x] Final run after round 1: lint, typecheck, unit 102, component 38, integration 63, build, Playwright 52/52, audit 0, db:check, 0 hydration warnings
- [x] Lighthouse method approved: manual, browser DevTools (D-043). **Lighthouse deferred by the owner until the complete homepage exists (Phase 3).** Automated performance measurement (Playwright, not Lighthouse) recorded
- [x] Node 24.24.0 validation of Phase 2: owner-run 260/260, audit 0, schema matches; production build on Node 24.24.0 exit 0 (TESTING_REPORT)
- [x] Integration tests made deterministic and latency-tolerant, test-only (D-049, D-050), approved by the owner
- [x] **Owner's final visual approval** of Phase 2, including the five refinements and mobile search (D-043)
- [ ] Pending wording in D-036 (entity name, trademark line)
- [x] Local git checkpoint for Phase 2, requested by the owner 2026-12-14. Not pushed or deployed
## Phase 3 — Homepage  ·  first `'use cache'` usage (D-019). **Proposal APPROVED 2026-12-12 (D-044 to D-048). **IN PROGRESS from 2026-12-14** (Phase 2 gate passed). H1 approved by the owner: "Find Coupon Codes, Promo Codes & Shopping Deals".**
- [ ] Import tool, CSV and JSON, with templates (D-045)
- [ ] Settings, indexes, store-stats recompute, section queries, configurable ranking
- [ ] All §8 sections as production components, gated by data thresholds (D-044) and route availability
- [ ] Development-only full homepage preview with labeled synthetic fixtures (D-046)
- [ ] How We Verify draft text presented for approval (P3-5)
- [ ] Descriptive H1 (D-048), metadata, JSON-LD
- [ ] Report: full-page desktop and mobile screenshots, functionality tests, accessibility, Lighthouse, database validation
## Phase 4 — Store pages and coupons  ·  G-6 to G-10, Q-5, Q-6. Set `TRUSTED_PROXY_HOPS` only after ARCHITECTURE §12
## Phase 5 — Directory and search
## Phase 6 — Deals and seasonal pages
## Phase 7 — Auth and community  ·  O-4, O-5, O-6, O-7, O-13, O-14
## Phase 8 — Administration  ·  O-9, O-10. **Also: articles, authors and research (content management), and the public /blog/, /research/ and /author/ pages (D-047). The homepage guides section depends on it**
## Phase 9 — Verification and analytics  ·  O-12
## Phase 10 — SEO and optimization
## Phase 11 — Final testing
## Phase 12 — Deployment  ·  O-8 (requires owner approval)
