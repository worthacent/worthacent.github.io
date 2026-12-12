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
- [ ] Moved to Phase 2: base UI primitives (they depend on the branding approval)

## Phase 2 — Branding and global layout  ·  plan approved 2026-12-12 (D-029 to D-034). **Phase 1 gate passed. Implementation waits for the owner's final approval and the remaining screenshots.**
- [x] Branding, palette, typography, footer option and dependencies approved
- [x] Batch-2 competitor screenshots analyzed (COMPETITOR_ANALYSIS §12). Remaining gaps: G-15 to G-20
- [ ] Implementation (checklist in PHASE2_PROPOSAL §5)
## Phase 3 — Homepage  ·  first `'use cache'` usage (D-019)
## Phase 4 — Store pages and coupons  ·  G-6 to G-10, Q-5, Q-6. Set `TRUSTED_PROXY_HOPS` only after ARCHITECTURE §12
## Phase 5 — Directory and search
## Phase 6 — Deals and seasonal pages
## Phase 7 — Auth and community  ·  O-4, O-5, O-6, O-7, O-13, O-14
## Phase 8 — Administration  ·  O-9, O-10
## Phase 9 — Verification and analytics  ·  O-12
## Phase 10 — SEO and optimization
## Phase 11 — Final testing
## Phase 12 — Deployment  ·  O-8 (requires owner approval)
