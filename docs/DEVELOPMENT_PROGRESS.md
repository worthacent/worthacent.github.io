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
## Phase 3 — Homepage  ·  first `'use cache'` usage (D-019). **Proposal APPROVED 2026-12-12 (D-044 to D-048). Started 2026-12-14. **COMPLETE 2026-12-15 (D-062): approved by the owner; local checkpoint created.** H1 approved by the owner: "Find Coupon Codes, Promo Codes & Shopping Deals".**
- [x] Import tool, CSV and JSON, with templates (D-045): `npm run data:import`, `data/templates/`, `docs/IMPORT_GUIDE.md`
- [x] Settings, indexes, store-stats recompute, section queries, configurable ranking (D-052); indexes applied to the dev database
- [x] All §8 sections as production components, gated by data thresholds (D-044) and route availability
- [x] Development-only full homepage preview with labeled synthetic fixtures (D-046): `/dev/home/`, `/dev/home/?state=empty`
- [x] How We Verify draft text presented for approval (P3-5)
- [x] Descriptive H1 (D-048), metadata; JSON-LD implemented but off until the canonical host is decided
- [x] Report: screenshots (`docs/screenshots/phase3/`), tests, accessibility, performance, database validation. Lighthouse: manual owner run (D-043)
- [x] **Owner review round 2 (D-053):** approved metadata (canonical and JSON-LD at launch only), status colours, mobile initial counts with Show more, footer A–Z hidden on the homepage, single fixture catalogue, How We Verify revision 2 (awaiting approval), query and index improvements measured on an isolated benchmark database, 320px search fix. Node 24.24.0: 289/289 Vitest, 69/69 Playwright, build, audit 0, schema matches
- [x] **Merchant branding and affiliate research (D-054):** research report, image asset register and draft merchant import files (not imported). 0 logos and 0 product photos implemented, because permission is not confirmed
- [x] **Real reference data preview (D-055):** `/dev/home/reference/` with 19 real merchants, 33 real categories, computed US holidays in the Holidays menu, and 13 checked logos (dev only). Research files updated (not imported). Node 24.24.0: 313/313 Vitest, 78/78 Playwright, build, audit 0, schema matches
- [x] **Official brand assets (D-056):** the supplied logo replaces the temporary ¢ mark and wordmark in every header, the mobile menu, the footer, the 404 and error pages, the previews and the showcase (`Logo`, `src/config/brand.ts`). Official favicons (ICO and PNG 16–256), Apple touch icons (180 primary), the default 1200×630 sharing image (Open Graph and X) and the 512×512 Organization logo configuration. `app/icon.svg` and the default create-next-app SVGs removed. No manifest or PWA. Node 24.24.0: 323/323 Vitest, 96/96 Playwright, build, audit 0, schema matches
- [x] **Wide merchant logos and consistency (D-057):** `MerchantLogo wide`; PUMA, Sephora, Wayfair and Staples added to the dev-only preview (17 logos; production 0); Lenovo and Newegg pending; reference data consistent across menus, search, footer and sections; holiday ordering tested 2026–2050 and the 2027 calendar pinned. Node 24.24.0: 351/351 Vitest, 98/98 Playwright, build, audit 0, schema matches
- [x] **Real website content (D-058):**
  - **Homepage category tabs:** read published stores. Stores without offers show factual profile cards.
  - **Categories menu:** database-backed endpoint `/api/nav/categories/`.
  - **Holidays menu:** calculated calendar.
  - **Footer:** links from published records.
  - **Hide-until-built** kept throughout.
  - **Data:** publish file and offer research (`docs/OFFER_RESEARCH.md`), Not verified and Unpublished.
  - **Docs:** publishing workflow in `IMPORT_GUIDE.md`, and completion audit baseline `docs/PROJECT_COMPLETION_AUDIT.md`.
  - **Node 24.24.0:** 364/364 Vitest, 98/98 Playwright, build, audit 0, schema matches.
- [x] **Owner decisions (D-059):** category-tab minimum 2 (configurable); canonical `https://worthacent.com/`; initials in production until logo rights are confirmed; researched offers unpublished and never verified without qualifying evidence; legal details hidden. Preview aligned with the production tab rules; `?logos=initials`. Node 24.24.0: 366/366 Vitest, 99/99 Playwright, build, audit 0, schema matches
- [x] **Owner decisions (D-060):** How We Verify revision 2 approved with corrections (eligible, independent shoppers; configured numbers), still hidden until its processes exist; footer trademark line; 8 featured candidates prepared, not applied. Node 24.24.0: 368/368 Vitest, 100/100 Playwright, build, audit 0, schema matches
- [x] **Owner draft-import dry run** on `worthacent_dev`: 33 categories and 19 stores to create, 52 valid, no errors, nothing written (2026-12-15)
- [x] **Owner approved applying the draft import** to `worthacent_dev` (33 categories, 19 stores, drafts only), 2026-12-15. The owner runs it. Publishing and the featured file are not approved
- [x] **Draft import applied by the owner** to `worthacent_dev`, 2026-12-15 17:51 PKT (12:51 UTC): created 52, audit entries 52. Two later re-runs skipped all 52. Read-only inspection: 19 stores and 33 categories, all draft, match the approved file, no duplicates, no coupons, deals or verification records
- [x] **Publish dry run by the owner** (approved), 2026-12-15 18:12 PKT: 33 categories and 19 stores `update (status)`, 0 create, 0 errors, nothing written
- [x] **Owner approved applying the publication** in `worthacent_dev` (status only), 2026-12-15. The owner runs it
- [x] **Publication applied by the owner** (52 status-only updates, 52 audit entries). Read-only inspection: all 52 published, matching the approved file. Real homepage shows 7 category tabs with profile cards
- [x] **Layout-shift fix (D-061):** homepage loading skeleton; CLS 0.327 → 0 with published data. Production tests updated for the published-data state. Node 24.24.0: 369/369 Vitest, 100/100 Playwright, build, audit 0, schema matches
- [x] **Owner's final approval (D-062)**, 2026-12-15. Local Phase 3 checkpoint created; not pushed or deployed
- [~] Featured-store file: **deferred** until genuine offers are available (D-062)
- [~] Manual Lighthouse run: **deferred** until the core customer journey exists (D-062)
- Noncritical limitations carried forward: listed in D-062
## Phase 4 — Store pages and coupons  ·  G-6 to G-10, Q-5, Q-6. Set `TRUSTED_PROXY_HOPS` only after ARCHITECTURE §12. **Started 2026-12-15 (D-062). COMPLETE 2026-12-15 (D-064): approved by the owner, subject to the owner's manual localhost review; local checkpoint created.**
- [x] `/store/{slug}/` for the 19 published merchants: breadcrumbs, H1, direct answer, section tabs, merchant card with Visit Store, description, categories, related stores, FAQs, How to use, About (D-063)
- [x] Offer listings: Today's best offer (featured, else top verified), verified codes, other codes with accurate labels, deals, recently expired; filters (coupon type, discount type) and sorting; Show more
- [x] Verification status, freshness, success rate (≥5 records), verification history, recent checks, shopper feedback shown separately
- [x] Show Code two-tab flow, reveal modal (`?offer=`), popup-blocker fallback, manual Copy with confirmation and select-to-copy fallback, "Did this code work?" feedback API
- [x] Get Deal and Visit Store via `/out/c/`, `/out/d/`, `/out/s/`; destinations from records only; affiliate-link selection (none exist, O-9); privacy-preserving click tracking
- [x] Canonical handling for reveal URLs, BreadcrumbList and FAQPage JSON-LD (emitted at launch, D-053)
- [x] Responsive layouts (320–1440 px), accessibility (axe, keyboard, focus trap, 44 px targets)
- [x] Store route enabled: search, homepage cards and related stores now link to store pages
- [x] Development preview `/dev/store/` with a fictional merchant and labelled sample offers (not in MongoDB)
- [x] Node 24.24.0: lint and typecheck clean, 407/407 Vitest, 120/120 Playwright, build, audit 0, schema matches; development database unchanged (read-only check)
- [ ] Genuine offers: researched offers stay unpublished until the owner reviews them
- [x] Get Deal: current behaviour accepted as our implementation decision, not confirmed competitor behaviour (D-064). G-20 (mobile reveal) still unconfirmed
- [~] Real 404 status for unknown store slugs: **mandatory Phase 10 launch fix** (D-064)
- [~] `wac_sid` cookie: privacy-policy disclosure and O-18 consent decision before launch (D-064)
- [x] **Owner approval (D-064)**, 2026-12-15. Local Phase 4 checkpoint created; not pushed or deployed
## Phase 5 — Directory and search  ·  **Started 2026-12-15 (D-064). COMPLETE 2026-12-16 (D-067): approved by the owner; local checkpoint created.**
- [x] `/stores/` All Stores directory: 19 published merchants, live active and verified counts, best verified offer, category filter, pagination (48 per page), honest empty states
- [x] `/stores/{letter}/` A–Z and "#" navigation; letters without stores are not linked
- [x] `/categories/` directory with de-duplicated store counts; `/category/{slug}/` and `/category/{slug}/{sub}/` with description, subcategories, stores, verified coupons and deals (shown only when real ones exist)
- [x] `/search/?q=` results page: stores by name, alias and domain with mid-word matching (D-065), categories, verified coupons; pagination; honest no-results state; rate-limited; noindex
- [x] Autocomplete uses the same matching; "See all results" row now shown in production
- [x] Breadcrumbs everywhere; store pages link their categories; responsive layouts 320–1440 px; axe clean; 44 px targets
- [x] SEO: titles and descriptions, canonical and noindex policy, BreadcrumbList and ItemList JSON-LD (emitted at launch, D-053)
- [x] Header Stores and Categories menus, footer groups and homepage A–Z enabled
- [x] Development preview `/dev/directory/` with fictional sample stores (not in MongoDB)
- [x] Node 24.24.0: lint and typecheck clean, 443/443 Vitest, 163/163 Playwright, build, audit 0, schema matches; development database unchanged (read-only check)
- [~] Real 404 status for unknown letters, categories and page numbers: part of the **mandatory Phase 10 fix** (D-064, D-066)
- [x] **Owner approval (D-067)**, 2026-12-16. Local Phase 5 checkpoint created; not pushed or deployed
- [~] Search scalability review before about 10,000 published stores or p95 > 150 ms (D-065, D-067), tracked in Phase 10
## Phase 6 — Deals and seasonal pages  ·  **Started 2026-12-16 (D-067). COMPLETE 2026-12-16 (D-070): approved by the owner; local checkpoint created.**
- [x] `/deals/` directory: live deals of published stores, Today's hottest deals, latest deals; filters by store, category, price range and minimum discount; five sorts; 24 per page; strict URLs, one URL per view; honest empty states
- [x] `/deal/{slug}/`: stored original and sale prices, calculated discount and amount off, Get Deal through the existing click-out and affiliate selection (`/out/d/`), attached coupon with Show Code through the store reveal, related deals and similar stores
- [x] Expired deals keep their page (ended notice, no Get Deal or coupon, noindex); expiry re-checked per request
- [x] `/holidays/` calendar and the 17 `/holidays/{slug}/` pages: calculated dates, "When is …?" answer, linked live offers, other upcoming dates
- [x] `/student-discounts/` and `/military-discounts/` (§9): offers staff marked for each audience; eligibility left to the merchant
- [x] Data model: optional `occasions` and `audiences` on coupons and deals (validators, indexes, import columns) (D-068)
- [x] `db:init` applied on the development database with owner approval (D-070): validators and four indexes; `db:check` matches; all records unchanged (snapshot comparison)
- [x] Deal search on `/search/` (title and product name, live deals only)
- [x] SEO, AEO, GEO: titles, descriptions, canonical and noindex policy, BreadcrumbList, ItemList, Product + Offer (live deals with a price), FAQPage for holiday dates (all emitted at launch, D-053)
- [x] Navigation: header Deals link and Holidays menu, footer Savings group, homepage "View more deals", Get Deal on deal cards
- [x] Development preview `/dev/deals/` with fictional sample data (not in MongoDB); preview links in all previews now open preview pages (fixes the Phase 5 limitation)
- [x] Responsive 320–1440 px, axe clean, 44 px targets (previews and production pages)
- [x] Node 24.24.0: lint and typecheck clean, 483/483 Vitest, Playwright 204/204 at the checkpoint (final rerun 203/204 with one context set-up timeout, passing on rerun), build, audit 0; `db:check` matches after the approved `db:init`; development database records unchanged (snapshot comparison)
- [~] Real 404 status for unknown deals, holidays and invalid deal filters: part of the **mandatory Phase 10 fix** (D-064, D-069)
- [x] **Owner approval (D-070)**, 2026-12-16. Local Phase 6 checkpoint created; not pushed or deployed
## Phase 7 — Auth and community  ·  O-4, O-5, O-6, O-7, O-13, O-14. **Started 2026-12-16 (D-070). Schema applied to worthacent_dev (D-073); local checkpoint created; owner's manual review pending.**
- [x] Better Auth 1.7.30 with the official MongoDB adapter; Nodemailer 10.6.7; exact pins, audit 0, telemetry disabled and guarded (D-071)
- [x] Register, confirm email (required), sign in, sign out, forgot and reset password, profile, change password, delete account
- [x] Sessions: signed-in devices list (device label only, no IP), sign out one device, all other devices, or everywhere
- [x] Roles user / moderator / admin enforced on the server; roles only via `npm run admin:role` (no default credentials)
- [x] Rate limits on every auth and community action (HMAC keys, no raw IPs); Better Auth's IP-based limiter disabled
- [x] Origin checks on every action, account enumeration protection, hashed single-use reset tokens, tokens only in URL fragments
- [x] Submit a coupon, submit a hot deal, write or edit a store review (one per store), save coupons, deals and stores
- [x] Member dashboard: overview, profile and security, saved items, my coupons, my deals, my reviews, notifications
- [x] Store reviews page `/store/{slug}/reviews/`, rating summary from approved reviews only; review links on store pages
- [x] Minimal moderation queue `/admin/moderation/`: approve, or reject with a reason; no self-moderation; audited; member notified
- [x] Email: disabled / development outbox / SMTP (TLS in production); outbox page only in `next dev` from loopback
- [x] Private pages: no-store, noindex, no-referrer; header shows the member without making cached pages dynamic
- [x] Isolated browser-test database `worthacent_e2e_test` with clearly labelled TEST FIXTURE stores and a generated moderator password
- [x] Node 24.24.0: lint and typecheck clean, 525/525 Vitest, Playwright 217/217 (dev 144, prod 61, accounts 12), build, audit 0
- [x] Responsive 320–1440 px and axe clean on the auth, account, contribution and moderation pages; screenshots in `docs/screenshots/phase7/`
- [x] worthacent_dev schema change (D-072) applied with owner approval (D-073): `db:check` matches, all existing records unchanged (snapshot comparison); `.env.local` configured; review servers bound to loopback
- [~] Deferred: deal image upload (O-7), email change, review reporting and helpful votes, social login, production email provider (before deployment)
- [x] Local Phase 7 checkpoint (D-073); not pushed or deployed
- [ ] Owner's manual localhost review of Phase 7
## Phase 8 — Administration  ·  O-9, O-10. **Also: articles, authors and research (content management), and the public /blog/, /research/ and /author/ pages (D-047). The homepage guides section depends on it**
## Phase 9 — Verification and analytics  ·  O-12
## Phase 10 — SEO and optimization
- [ ] **Search scalability review (D-067, D-069):** re-measure mid-word store search and the deal search, and the deals filter options (read at most 20,000 live deals); choose index-key scan, n-grams or Atlas Search before about 10,000 published stores or search p95 > 150 ms
- [ ] **MANDATORY launch fix (D-064, D-066):** unknown and unpublished `/store/{slug}/` URLs, unknown `/stores/{letter}/`, `/category/…/`, `/deal/{slug}/` and `/holidays/{slug}/` URLs, invalid `/deals/` filters and out-of-range `?page=` URLs, must return HTTP 404 (today: 200 with noindex, because the response streams)
## Phase 11 — Final testing
## Phase 12 — Deployment  ·  O-8 (requires owner approval)
