# WorthACent: Project Completion Audit

**Date:** 2026-12-15. **Type:** read-only audit. No application code, database content or `MASTER_PROMPT.md` was changed to produce it.

**Compared against:** `docs/MASTER_PROMPT.md` (§1–§38), `docs/PROJECT_REQUIREMENTS.md`, `docs/DECISIONS.md` (D-001 to D-058) and `docs/DEVELOPMENT_PROGRESS.md`. These were checked against the actual source tree (`src/`, 10,503 lines in `.ts`/`.tsx`), `scripts/`, `tests/` (4,711 lines) and the build output.

**Repository state at audit time:**
- Phases 1 and 2 are committed locally (`85c3e69`, `03ce66f`), not pushed.
- All Phase 3 work, D-044 to D-058, is uncommitted and awaiting owner approval.

## Baseline and update rule

This report is the **development progress baseline of 2026-12-15**, adopted by the owner. After each phase the owner approves, it is updated with the **same phase weights and evidence rules** (§2), so progress is measured consistently. Each update reports four measures separately:

| Measure | Baseline (2026-12-15) | What it means |
|---|---|---|
| Overall development completion | ≈ 30% | Effort-weighted implementation, including tested backend work not yet visible |
| Working customer-facing functionality | ≈ 3% | What a shopper can actually use on the production build today: the homepage hero, logo and footer. Data sections show only once real records are published. |
| Production readiness | ≈ 5% | Whether the site could launch: data, pages, legal, indexing, hosting, backups |
| Remaining launch blockers | 11 groups (§9) | Items that must be resolved before launch |

### Update 1: Phase 3 closed (2026-12-15, D-062)

Same weights and evidence rules. Changes since the baseline: Phase 3 approved and committed locally; 19 stores and 33 categories published in `worthacent_dev` by the owner; How We Verify revision 2 and the footer wording approved (How We Verify still hidden); the homepage loading state fixed CLS (D-061). Featured stores and Lighthouse are deferred (D-062).

| Measure | Baseline | After Phase 3 | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 30% | **≈ 30%** (29.3 → 30.0) | Phase 2 98 → 100%, Phase 3 85 → 92%. The rest of Phase 3 depends on later phases (guides, verified data) |
| Working customer-facing functionality | ≈ 3% | **≈ 4%** | The homepage shows real published merchants in 7 category tabs. Shoppers still cannot open a store, see an offer or reach a merchant |
| Production readiness | ≈ 5% | **≈ 5%** | The content is published in the development database only. No hosting, legal pages, indexing or production data |
| Remaining launch blockers | 11 groups | **10 groups** | Blocker 9 (pending Phase 3 approvals) is resolved; blocker 2 is reduced to genuine offers |

### Update 2: Phase 4 closed (2026-12-15, D-063, D-064)

Same weights and evidence rules. Phase 4 is approved (subject to the owner's manual localhost review) and committed locally.

| Measure | After Phase 3 | After Phase 4 | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 30% (30.0) | **≈ 41%** (41.25) | Phase 4 12 → 85%; Phase 5 22 → 25% (search now opens real store pages); Phase 9 30 → 40% (feedback API and UI); Phase 10 20 → 25% (store canonical and JSON-LD) |
| Working customer-facing functionality | ≈ 4% | **≈ 8%** | Shoppers can search for and open the 19 merchant pages, read factual merchant information, browse related stores and visit merchants. The coupon journey works end to end but only in the preview, because no genuine offers are published |
| Production readiness | ≈ 5% | **≈ 7%** | The core journey code exists and is tested. Still missing: genuine offers, legal pages, consent decision, indexing, hosting and backups |
| Remaining launch blockers | 10 groups | **9 groups** | Blocker 3 (core shopper flow missing) is resolved in code, pending approval. Blocker 2 (no genuine offers) now blocks the journey |

### Update 14: Phase 9 closed (2026-12-21, D-082)

Same weights and evidence rules. The owner approved closing Phase 9 under its approved revised scope, based on the recorded implementation, test results, verified backup, development migration and final checklist (Update 13 and TESTING_REPORT "Phase 9: closure"). No new code, test or database change.

| Measure | After Update 13 | Now (Phase 9 closed) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 83% (82.60) | **≈ 83%** (83.20) | Phase 9 90 → 100%: the `daily_statistics` change is applied and the owner approved the phase. Deferred, not counted as completed: public historical charts on store pages and community checkout evidence submission (owner decisions); the health score (O-12) stays deferred |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged: no new evidence |
| Production readiness | ≈ 16% | **≈ 16%** | Unchanged: no new evidence. High-volume scalability of the click report is not verified (known limitation, review at about 1 million clicks in 90 days); the daily rollup is not scheduled (Phase 12) |
| Remaining launch blockers | 8 groups | **8 groups** | None resolved |

Phase table changes (§3): Phase 9 → 100% (6.0).

### Update 13: Phase 9 implemented (2026-12-20, D-082; **pending owner review**; schema change `daily_statistics` applied to worthacent_dev on 2026-12-21)

Same weights and evidence rules. Phase 9 is built and validated on Node 24.24.0 on the isolated test databases. Nothing was written to the development database (28 of 28 collections identical to the Phase 8 close snapshot). Not reviewed or committed.

| Measure | After Update 12 | Now (Phase 9, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 80% (80.20) | **≈ 83%** (82.60) | Phase 9 50 → 90%: staff vote moderation (set aside with a reason, restore, audited); reports from real records (clicks by type, merchant, coupon, deal and affiliate link, distinct browsers per day, weekly checks, live verification states, feedback, expiry, stated discounts, monthly additions); the daily statistics rollup that keeps long-term totals after click deletion; measured performance. The remaining 10% is the `daily_statistics` change on the development database and the owner review. Not counted: the health score (O-12, deferred) and the items awaiting owner decisions (community checkout evidence, public historical charts) |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged: the new features are for staff, and no genuine offer exists for shoppers to give feedback on |
| Production readiness | ≈ 15% | **≈ 16%** | Vote abuse can now be set aside with an audit trail; staff can see expiring offers and real click and verification figures; a latent defect that could refuse every vote behind a proxy is fixed. Still missing: genuine offers, legal pages, robots.txt and sitemaps, real 404 status, CSP, hosting and backups |
| Remaining launch blockers | 8 groups | **8 groups** | None resolved by Phase 9 |

Phase table changes (§3): Phase 9 → 90% (5.4 weighted). If the owner does not approve Phase 9, the overall figure stays ≈ 80% (80.20).

Evidence (Node 24.24.0, 2026-12-20): lint and typecheck clean; `test:all` **717/718** on 2026-12-20 (one source-scan test timed out at 5 s during worker start-up contention), then **718/718** on 2026-12-21 with the same configuration and limits; production build exit 0 with no warnings; Playwright dev + prod **205/205**; accounts **44/44**; `npm audit` 0; `db:check` on worthacent_dev reports exactly the proposed `daily_statistics` drift; secret scan 0 hits in 1,037 files; `MASTER_PROMPT.md` unchanged. After the two approved corrections (2026-12-21: store merge moves per-store daily statistics; per-day distinct-browser rollup): `test:all` **722/722** (run 7 before it: 715/722, timeouts in the import workflow test, which passed alone and in run 8), build exit 0, Playwright **205/205**, accounts **44/44**, audit 0, secret scan 0 hits in 1,058 files, worthacent_dev identical to the baseline. Percentages unchanged.

Reconciliation (2026-12-21, same method): the owner approved the development migration. A verified backup with a restore test was made, `db:init` created only the empty `daily_statistics` (28 of 28 existing collections identical), and `db:check` matches the code. The remaining 10% of Phase 9 was defined as the migration **and** the owner review together, with no separate weight; as with Phase 8 (95 → 100% when its schema change was applied and the phase approved), Phase 9 stays at **90%** until the owner approves closure. On closure: Phase 9 → 100% (6.0 weighted), overall 82.60 → **83.20 (≈ 83%)**. Customer-facing functionality (≈ 17%), production readiness (≈ 16%) and launch blockers (8 groups) are unchanged by the migration.

### Update 12: milestone 8E approved and applied; Phase 8 complete (2026-12-20, D-081)

Same weights and evidence rules. The owner approved 8E and its schema change. It is applied to the development database with every existing record unchanged (28 collections; 25 identical, the 3 new ones empty). The regression test for an import option changed after the dry run was added. Final Node 24.24.0 validation passed. Phase 8 is checkpointed in a local commit (not pushed).

| Measure | After Update 11 | Now (Phase 8 complete) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 79% (79.40) | **≈ 80%** (80.20) | Phase 8 95 → 100%: the 8E schema change is applied and the owner approved the phase |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged: no genuine article, author or offer is published |
| Production readiness | ≈ 15% | **≈ 15%** | Unchanged |
| Remaining launch blockers | 8 groups | **8 groups** | Blocker 10 (no admin area) is now resolved and approved |

Phase table changes (§3): Phase 8 → 100% (16.0).

Evidence (Node 24.24.0, 2026-12-20): lint and typecheck clean; `test:all` **698/698** (45 files); production build exit 0 with no warnings; Playwright dev + prod **205/205**; accounts **42/42**; `npm audit` 0; `db:check` on worthacent_dev: schema matches code; secret scan 0 hits in 997 files; `MASTER_PROMPT.md` unchanged.

### Update 11: milestone 8D approved and applied; milestone 8E implemented (2026-12-19, D-080, D-081; **8E approved 2026-12-20 and its schema change applied**, see Update 12)

Same weights and evidence rules. The owner approved 8D and its schema change; it is applied to the development database with every existing record unchanged (25 collections; 22 identical, the 3 new ones empty). The two outstanding 8D browser tests (committing an import, editing the verification rules) now run on the isolated test database. Milestone 8E (authors with recorded consent, articles and research with a safe Markdown renderer, public `/blog/`, `/research/`, `/blog/{slug}/` and `/author/{slug}/`, SEO settings, redirects, the audit-log viewer and site settings) is built and validated on Node 24.24.0. Its schema change (`articles`, `authors`, `seo_metadata`) is proposed and **not applied**; the development database is identical to the post-8D snapshot (all 25 collections). Every Phase 8 milestone is now built. Not reviewed or committed.

| Measure | After Update 10 | Now (8E, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 76% (76.40) | **≈ 79%** (79.40) | Phase 8 80 → 95%: content management (authors, articles, research, preview, publish rules, consent records), SEO settings, redirect management with loop and chain checks, audit-log viewer and CSV, site settings; the remaining 5% is the 8E schema change on the development database and the owner's review. Phase 3 92 → 95%: the homepage guides band now reads real published articles (still hidden until one exists). Phase 10 33 → 40%: per-page SEO settings with canonical paths, sharing images and a sitemap flag; article canonical and BlogPosting/Article JSON-LD (gated until launch) |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged. No genuine article or author exists, so the content pages answer "not found"; they also need the 8E schema change on the development database |
| Production readiness | ≈ 14% | **≈ 15%** | The site can now be managed without code: content, SEO metadata, redirects and an auditable history. Still missing: genuine offers and content, legal pages, robots.txt and sitemaps, real 404 status, CSP, hosting and backups |
| Remaining launch blockers | 9 groups | **8 groups** | Blocker 10 (no admin area) is resolved in code, pending the owner's approval of 8E. The real-404 fix (blocker 7) now also covers the content pages |

Phase table changes (§3): Phase 3 → 95% (8.55 weighted), Phase 8 → 95% (15.2), Phase 10 → 40% (2.0). If the owner does not approve 8E, the overall figure stays ≈ 76% (76.40, 8D approved).

Evidence (Node 24.24.0, 2026-12-19): lint and typecheck clean; `test:all` **697/697** (45 files); production build exit 0 with no warnings; Playwright dev + prod **205/205** (worthacent_dev, GET/HEAD only); accounts **42/42 passed (exit 0; an earlier run had one timing failure at 10.4 s on a 10 s limit, rerun clean without changing limits)** (worthacent_e2e_test); `npm audit` 0; `db:check` on worthacent_dev reports exactly the proposed 8E drift; secret scan 0 hits in 515 files; `MASTER_PROMPT.md` unchanged.

### Update 10: milestone 8C approved and applied; milestone 8D implemented (2026-12-19, D-079, D-080; **8D approved 2026-12-19 and its schema change applied the same day**, see Update 11)

Same weights and evidence rules. The owner approved 8C and its schema change; it is applied to the development database with every existing record unchanged (D-079). Milestone 8D (media library, homepage settings, verification records, import and export in the browser) is built and validated on Node 24.24.0 on the isolated test databases. Its schema change (`media` and the two GridFS collections) is proposed and **not applied** to the development database, which is unchanged since the 8C change (all 22 collections identical to the post-8C snapshot). It is not reviewed or committed.

| Measure | After Update 9 | Now (8D, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 73% (72.92) | **≈ 76%** (76.40) | Phase 8 62 → 80%: media library with rights records, validation, re-encoding and a replaceable storage layer, used by store logos, deal images and the homepage banner; homepage settings in the admin (thresholds, limits, pinned coupons, ranking, hidden sections, banner); browser import with dry run and password-confirmed commit; catalog CSV exports. Phase 9 40 → 50%: staff can record real checks and merchant confirmations, see a re-verification queue and per-coupon history, and administrators can edit the 30 / 3 / 5 rules. Still to build in Phase 8: 8E (SEO settings and redirects, articles, authors and research, audit viewer) |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged. Logos, deal images and a banner appear only once images with confirmed rights are uploaded and published (none are), and the media library needs its schema change on the development database. A Verified badge needs a real recorded check on a genuine published offer (none exist yet) |
| Production readiness | ≈ 13% | **≈ 14%** | The verification workflow that produces honest Verified states exists; images carry rights records and are served only when published; catalog exports exist. Everything listed in Update 6 is still missing (genuine offers, legal pages, hosting, backups, indexing) |
| Remaining launch blockers | 9 groups | **9 groups** | None resolved. The administration blocker is smaller (8E remains). Image rights: the library enforces a rights record, but no merchant permissions exist yet |

Phase table changes (§3): Phase 8 → 80% (12.8 weighted), Phase 9 → 50% (3.0 weighted). If the owner does not approve 8D, the overall figure stays ≈ 73% (72.92, 8C approved).

### Update 9: milestone 8B approved; milestone 8C implemented (2026-12-19, D-078, D-079; **8C approved 2026-12-19 and its schema change applied the same day**, see Update 10)

Same weights and evidence rules. The owner approved 8B. Milestone 8C (moderation in the admin, review reports, users and roles, affiliate links) is built and validated on Node 24.24.0 on the isolated test databases. Its schema change (user status fields, `review_reports`, one click index) is proposed and **not applied** to the development database, which is unchanged (all 21 collections identical to the 8B snapshot). It is not reviewed or committed.

| Measure | After Update 8 | Now (8C, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 70% (69.75) | **≈ 73%** (72.92) | Phase 8 45 → 62%: staff can moderate submissions (correct before approving, reasons, duplicate and spam hints, history) and reviews (removal with a reason, reports), manage accounts (search, suspension that ends sessions and blocks sign-in, role changes by the approved matrix) and manage affiliate links (store or offer scope, validated destinations, fallback to the merchant website, real click counts). Phase 7 85 → 88%: review reporting, listed as missing in Phase 7, now exists. Still to build: 8D and 8E |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged. The only new shopper feature, reporting a review, stays hidden until its schema change is applied, and no genuine offers or reviews are published yet |
| Production readiness | ≈ 12% | **≈ 13%** | Abusive content and accounts can now be removed or suspended with an audit trail; outbound links fall back to the merchant website when an affiliate link is switched off; a build-log false alarm is fixed. Everything listed in Update 6 is still missing |
| Remaining launch blockers | 9 groups | **9 groups** | None resolved. The administration blocker is smaller (moderation, users and affiliate links exist). Affiliate links still need the owner's network decision (O-9) before any network link can be saved |

Phase table changes (§3): Phase 7 → 88% (13.2 weighted), Phase 8 → 62% (9.92 weighted). If the owner does not approve 8C, the overall figure stays ≈ 70% (69.75).

### Update 8: milestone 8A approved and applied; milestone 8B implemented (2026-12-18, D-077, D-078; **8B approved 2026-12-18**)

Same weights and evidence rules. The owner approved 8A and its schema change; it is applied to the development database with every existing record unchanged (D-077). The authenticator-code reuse gap is closed. Milestone 8B (merchants, categories, coupons and deals in the admin) is built and validated on Node 24.24.0 on the isolated test databases. It needed no schema change. It is not yet reviewed or committed. Nothing was written to the development database by 8B.

| Measure | After Update 7 | Now (8B, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 67% (66.87) | **≈ 70%** (69.75) | Phase 8 27 → 45%. Staff can now manage the catalog in the browser with server-side permissions, version checks and an audit trail: merchants (search, filters, create, edit, SEO, safe merge), categories (two levels, fixed icons, keyboard ordering), and coupons and deals (all §23 fields with the import's rules, duplicate-code detection, calculated discounts). Moved addresses get real 301 redirects. Still to build: 8C–8E, and logo and product image uploads (8D) |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged: nothing new for shoppers. Publishing genuine offers no longer needs the command line, but none are published yet |
| Production readiness | ≈ 11% | **≈ 12%** | The 2FA schema is live in the development database, and sign-in codes cannot be replayed. Catalog changes are guarded, audited and cannot silently overwrite each other. Renamed or merged pages keep their old addresses through 301 redirects. Everything listed in Update 6 is still missing |
| Remaining launch blockers | 9 groups | **9 groups** | None resolved. The administration blocker is smaller (catalog management exists). Genuine offers (blocker 2) can now be entered in the admin once the owner provides them |

Phase table changes (§3): Phase 8 → 45% (7.2 weighted). If the owner does not approve 8B, the overall figure is ≈ 67% (8A approved: 66.87).

### Update 7: Phase 8 milestone 8A implemented (2026-12-18, D-074 to D-076; **approved 2026-12-18**, schema change D-075 applied, D-077)

Same weights and evidence rules. Milestone 8A is built and validated on Node 24.24.0 on the isolated test databases, but is not yet reviewed or committed, and its schema change is not applied to the development database (D-075). Admin features are not shopper-facing, so customer-facing functionality does not change.

| Measure | After Update 6 | Now (8A, pending review) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 65% (64.95) | **≈ 67%** (66.87) | Phase 8 15 → 27%: the approved five-role model with one server-side permission table, authenticator-app 2FA with recovery codes (required for administrators), two-step sign-in, protected role CLI (first super administrator, last super administrator), admin shell with responsive navigation and loading/empty/error states, the dashboard with live counts, the admin action guard and audit helper. Still to build: 8B–8E (catalog management, users and roles screens, affiliate links, import/export in the browser, verification records, homepage settings, media, articles and authors, SEO and redirects, audit viewer) |
| Working customer-facing functionality | ≈ 17% | **≈ 17%** | Unchanged: nothing new for shoppers |
| Production readiness | ≈ 10% | **≈ 11%** | Staff accounts can now be protected with 2FA and every admin action passes one guard; still missing everything listed in Update 6 |
| Remaining launch blockers | 9 groups | **9 groups** | None resolved; the administration blocker is smaller (shell, roles, 2FA and dashboard exist) |

Phase table changes (§3): Phase 8 → 27% (4.32 weighted). If the owner does not approve 8A, Update 6 remains the baseline.

### Update 6: Phase 7 schema applied and local checkpoint (2026-12-16, D-072, D-073)

Same weights and evidence rules. The owner approved the D-072 schema change; it is applied to the development database with every existing record unchanged, accounts work on the local review server, and the local Phase 7 checkpoint exists (not pushed or deployed). The owner's manual review is pending.

| Measure | After Update 5 | Now | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 64% (64.2) | **≈ 65%** (64.95) | Phase 7 80 → 85% (schema applied, accounts usable on the development database, explicit unpublished-until-approved tests) |
| Working customer-facing functionality | ≈ 14% | **≈ 17%** | On the review server shoppers can now register, confirm, sign in, save items, submit coupons, deals and reviews, and follow their status; moderators can decide them. Not yet in production (no email provider, no deployment) |
| Production readiness | ≈ 10% | **≈ 10%** | Unchanged: production email provider, genuine offers, real 404 status, legal pages, consent, robots.txt and sitemaps, hosting and backups are still missing |
| Remaining launch blockers | 9 groups | **9 groups** | No group resolved |

Phase table changes (§3): Phase 7 → 85% (12.75 weighted).

### Update 5: Phase 7 implemented (2026-12-16, D-071; **pending owner approval**, schema change D-072 proposed)

Same weights and evidence rules. Phase 7 is implemented and validated on Node 24.24.0 but **not yet approved or committed**; the account schema is not applied to the development database (D-072), so accounts are closed there.

| Measure | After Phase 6 | After Phase 7 (pending approval) | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 52% (51.7) | **≈ 64%** (64.2) | Phase 7 3 → 80% (registration with email confirmation, sign-in, sessions and devices, password reset, profile, account deletion, roles, rate limits, coupon, deal and review submission, saved items, member dashboard, notifications, store reviews page, minimal moderation queue); Phase 8 9 → 15% (server-enforced roles, role CLI, moderation queue with audit) |
| Working customer-facing functionality | ≈ 14% | **≈ 14%** (≈ 17% once D-072 is applied) | Nothing new is usable yet on the development database: account and contribution pages say "Accounts are not available yet" until the schema change is approved. The store pages already link to reviews and "Write a review" |
| Production readiness | ≈ 9% | **≈ 10%** | Accounts, authorization and moderation exist and are security-tested. Still missing: production email provider, genuine offers, real 404 status, legal pages (now also needed for accounts: privacy policy, terms), consent decision, robots.txt and sitemaps, hosting and backups |
| Remaining launch blockers | 9 groups | **9 groups** | Blocker 1 is smaller: O-4, O-5, O-6 and O-13 are decided (D-071); a production email provider is added to it. Blocker 10 is smaller: a moderation queue exists |

Phase table changes (§3): Phase 7 → 80% (12.0 weighted); Phase 8 → 15% (2.4 weighted). Phase 7 still lacks: the development database schema (D-072), deal image upload (O-7), email change, review reporting and helpful votes, social login (deferred by the owner), and a production email provider (before deployment).

### Update 4: Phase 6 closed (2026-12-16, D-068, D-069, D-070)

Same weights and evidence rules. Phase 6 is approved by the owner and committed locally (not pushed or deployed). The D-068 schema change is applied to the development database (D-070).

| Measure | After Phase 5 | After Phase 6 | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 46% (46.3) | **≈ 52%** (51.7) | Phase 6 10 → 85% (deals directory with filters, sorting and pagination, deal pages with Get Deal and expired handling, holiday calendar and 17 holiday pages, student and military pages, deal search, occasions and audiences data model); Phase 10 30 → 33% (deal and holiday canonical and noindex rules, Product + Offer and FAQPage JSON-LD, gated until launch) |
| Working customer-facing functionality | ≈ 12% | **≈ 14%** | Shoppers can open the deals, holiday and special discount pages from the header and footer, and the holiday calendar is useful on its own (calculated dates). Deal and offer content still appears only in the previews, because none is published |
| Production readiness | ≈ 8% | **≈ 9%** | Every §9 discovery route for deals and holidays exists and is tested. Still missing: genuine offers, real 404 status, legal pages, consent decision, robots.txt and sitemaps, hosting and backups |
| Remaining launch blockers | 9 groups | **9 groups** | No group resolved; blocker 7 now also covers unknown deal and holiday URLs and invalid deal filters (D-069) |

Phase table changes (§3): Phase 6 → 85% (5.95 weighted); Phase 10 → 33% (1.65 weighted). Phase 6 still lacks: genuine deals and holiday-linked offers, real 404 status (Phase 10), product images (image rights), and a scale review of the deal filters and deal search (Phase 10).

### Update 3: Phase 5 closed (2026-12-16, D-065, D-066, D-067)

Same weights and evidence rules. Phase 5 is approved by the owner and committed locally (not pushed or deployed). A search scalability review is required before about 10,000 published stores (D-067).

| Measure | After Phase 4 | After Phase 5 | Why it changed |
|---|---|---|---|
| Overall development completion | ≈ 41% (41.25) | **≈ 46%** (46.3) | Phase 5 25 → 85% (directories, A–Z, categories, search results, mid-word matching); Phase 10 25 → 30% (directory canonical and noindex policy, BreadcrumbList and ItemList JSON-LD) |
| Working customer-facing functionality | ≈ 8% | **≈ 12%** | Shoppers can browse all 19 merchants A–Z, browse 33 categories and their subcategories, search by name, alias or website (including mid-word), and use the header menus. Offers still appear only in the previews, because none are published |
| Production readiness | ≈ 7% | **≈ 8%** | Every discovery route exists and is tested. Still missing: genuine offers, real 404 status, legal pages, consent decision, robots.txt and sitemaps, hosting and backups |
| Remaining launch blockers | 9 groups | **9 groups** | No group resolved; blocker 7 now also covers unknown directory and category URLs (D-066) |

## 1. Summary

| Measure | Result |
|---|---|
| **Overall project completion (effort-weighted implementation)** | **≈ 30%** |
| **Production deployment readiness** | **≈ 5%** |
| Frontend | ≈ 22% |
| Backend | ≈ 20% |
| Database | ≈ 50% |
| Functional features | ≈ 12% |
| Admin dashboard | ≈ 5% |
| SEO, AEO and GEO | ≈ 15% |
| Security and privacy | ≈ 35% |
| Testing and quality assurance | ≈ 30% |

**What a visitor can use in production today:** only the homepage.
- The hero and H1 are static.
- Data sections appear only when real published records meet their thresholds.
- The development database holds no published merchant records, because the owner has not applied an import. So production currently shows the hero, header logo and footer only.
- Search, menus, A–Z and footer store links are built but hidden, because their destination pages do not exist (hide-until-built, D-032).

**Implementation progress is not production readiness.** About 30% of the build effort is done, but almost nothing a shopper needs to use the site exists yet:
- store pages;
- the coupon reveal flow;
- affiliate redirects;
- accounts;
- an admin area;
- legal pages;
- deployment.

## 2. Weighting methodology

1. **Effort weights.** Each of the 12 development phases in MASTER_PROMPT §33 has an effort weight (percentage of total project effort). The weight reflects how many screens, server endpoints, data flows, security surfaces and test cases the phase needs, not its position in the list.
   - Authentication with community features and administration are the largest, because each needs many forms, authorization rules and moderation states.
   - Foundation is smaller, because it is mostly configuration and schema.
2. **Evidence-based completion.** Each phase gets a completion percentage from the requirement table in §5:
   - files that exist and are connected;
   - tests that exercise them;
   - whether the feature works against the database end to end.
3. **What earns credit.**
   - Placeholder interfaces, synthetic dev-preview data and features that only exist in `/dev/*` pages earn **no** completion credit.
   - Backend pieces with tests, but no route or interface, earn partial credit in proportion to their share of the feature.
   - Hidden production components earn credit only for the part that is built and tested.
4. **Overall percentage** = Σ (phase weight × phase completion).
5. **Category percentages** (frontend, backend and so on) are computed separately. Each re-weights the same evidence by the share of that layer's work in the whole project. For example, frontend counts every public, account and admin screen the project needs.
6. **Production readiness** is scored separately. It asks whether a shopper could use the live site, and needs: real published data, store pages, legal pages, indexing decisions, hosting, backups and post-deployment tests.
7. Requirements in MASTER_PROMPT §34 (advanced features) and the unapproved coupon health score (O-12) are **excluded from the denominator** (deferred beyond launch).

Percentages are rounded estimates with roughly ±3 points of judgement. They are not measurements.

## 3. Completion by phase

| Phase | Weight | Completion | Weighted | Evidence summary |
|---|---|---|---|---|
| 1. Foundation | 6% | 100% | 6.0 | Committed and owner-approved. 14 collections with validators and indexes, `db:init`/`db:check`, env validation, repositories, rate limiting. |
| 2. Branding and global layout | 6% | 100% | 6.0 | Committed and approved (D-043). Official brand assets (D-056) and footer wording (D-060) approved; committed with Phase 3. |
| 3. Homepage | 9% | 95% | 8.55 | Approved and committed (D-062). Real merchants published; category tabs live. How We Verify approved but hidden. Guides read published articles (8E, D-081) and appear with the first genuine one. Lighthouse deferred. No genuine offers yet. |
| 4. Merchant pages and coupons | 14% | 85% | 11.9 | Implemented (D-063), awaiting approval: store pages for 19 merchants, listings, filters, verification, two-tab reveal, popup and clipboard fallbacks, Get Deal, redirects, click tracking, feedback, related stores, FAQs, SEO. Missing: genuine offers, real 404 status, G-6/G-20 confirmation, reviews (Phase 7). |
| 5. Directory and search | 8% | 85% | 6.8 | Approved and committed (D-067): `/stores/`, A–Z letter pages, `/categories/`, category and subcategory pages, `/search/` with mid-word matching, pagination, empty and no-results states, header menus and footer links. Missing: real 404 status (Phase 10), merchant logos, deal search (Phase 6), scale re-evaluation threshold (D-065). |
| 6. Deals and seasonal pages | 7% | 85% | 5.95 | Approved and committed (D-070): `/deals/` with filters, sorts and pagination, today's hottest deals, `/deal/{slug}/` with Get Deal through `/out/d/`, attached coupon and expired handling, `/holidays/` and 17 holiday pages, `/student-discounts/`, `/military-discounts/`, deal search, occasions and audiences model. Missing: genuine deals, real 404 status, product images. |
| 7. Authentication and community | 15% | 88% | 13.2 | Implemented (D-071), schema applied (D-073), local checkpoint; owner review pending: Better Auth accounts with email confirmation, sessions and devices, reset, profile, deletion; roles; submissions, reviews, saved items, dashboard, notifications, minimal moderation. Not yet: image upload (O-7), email change, production email provider. Review reporting built in 8C (D-079); its schema is applied to worthacent_dev. |
| 8. Administration | 16% | 100% | 16.0 | **Complete and approved (2026-12-20).** **Milestone 8E (D-081, approved; schema applied):** `/admin/authors/` (real people only; consent recorded once with who and when, required to publish; photo picker), `/admin/articles/` (guide or research, safe Markdown, authors, sources, featured flag and image, SEO fields, staff preview, publish rules, drafts deleted only if never published), public `/blog/`, `/research/`, `/blog/{slug}/`, `/author/{slug}/` (not found without a public article), `/admin/seo/` (title, description, canonical path, sharing image, noindex, sitemap flag, preview; applied over generated metadata), `/admin/redirects/` (password, content addresses only, no live pages, loops or chains), `/admin/audit-logs/` (filters, before/after, own-only for moderators and editors, CSV for administrators), `/admin/settings/` (verification rules, retention and indexing read-only). **Milestone 8D (D-080, approved; schema applied):** `/admin/media/` (upload with preview, search and filters, alt text, attribution, rights basis and confirmation, sharp re-encoding to WebP, type, size and dimension checks, publish/archive, usage, delete only when unused; `MediaStorage` interface with GridFS), pickers in the store, deal and homepage forms, `/admin/homepage/` (thresholds, limits, pinned coupons, ranking, hidden sections, promotional banner), `/admin/verifications/` (queue, history, recording, rules), `/admin/import/` (dry run, password-confirmed commit, CSV exports). **Milestone 8C (D-079, approved; schema applied):** `/admin/submissions/` and `/admin/reviews/` (filters, correct before approving, listed rejection reasons, duplicate and spam hints from real records, history, removal of a published review with a reason, review reports), `/admin/users/` (search, profile, contributions, sessions, suspension and reinstatement, sign out everywhere, role changes by the approved matrix with password), `/admin/affiliate-links/` (store or offer scope, network label, tracking parameters, destination checks, one active link per scope, fallback to the merchant website, real click counts). Store merge tested atomic. **Milestone 8B (D-078, approved):** `/admin/stores/` (list, search, filters, create, edit, SEO, 301 on slug change, safe merge with password), `/admin/categories/` (two levels, fixed icon list, keyboard ordering, SEO), `/admin/coupons/` and `/admin/deals/` (all §23 fields with the import's rules, duplicate-code detection, staff labels, occasions and audiences, calculated discounts), version checks, audit entries, 301 redirects served by the proxy. No schema change. **Milestone 8A (D-074, approved; schema applied D-077):** five roles with one server-side permission table, authenticator-app 2FA (required for administrators) with recovery codes and two-step sign-in, protected role CLI, admin shell (`/admin/`, `/admin/moderation/`, `/admin/security/`), dashboard with live counts, admin action guard and audit helper. Authenticator codes cannot be replayed; `admin:reset-2fa` CLI. |
| 9. Verification and analytics | 6% | 100% | 6.0 | **Closed 2026-12-21 under its approved revised scope (D-082); `daily_statistics` applied to worthacent_dev on 2026-12-21 (owner-approved). Deferred, not completed: public historical charts, community checkout evidence submission.** Vote moderation (set aside with a reason, restore, audited); `/admin/reports/` from real records (clicks, distinct browsers per day, weekly checks, live verification states, feedback, expiry, stated discounts, monthly additions; no revenue or conversion figure); daily statistics rollup (command and admin button, idempotent, keeps totals after click deletion); benchmark. Reused: 8D staff verification workflow, Phase 4 feedback and click tracking, D-016 rules. Not built: health score (O-12), community checkout evidence submission and public historical charts (owner decisions). |
| 10. SEO and optimization | 5% | 40% | 2.0 | Phase 8E: per-page SEO settings (title, description, canonical path, sharing image, noindex, sitemap flag), redirect management, article canonical and BlogPosting/Article JSON-LD (gated until launch). Phase 6: deal and holiday canonical and noindex rules, Product + Offer and FAQPage JSON-LD (gated until launch). Phase 5: directory canonical and noindex policy, BreadcrumbList and ItemList JSON-LD (gated until launch). Phase 4: store canonical (clean URL for reveals), BreadcrumbList and FAQPage JSON-LD, gated until launch. Metadata, OG/Twitter, Organization/WebSite JSON-LD (off until launch), noindex, indexes and caching. **No** robots.txt, sitemaps, canonical tags on dynamic pages or Lighthouse run. |
| 11. Final testing | 4% | 15% | 0.6 | Automated infrastructure and 364 + 98 tests exist for the built features. The final cross-browser, security and performance phase has not started. |
| 12. Deployment | 4% | 5% | 0.2 | Production build passes on Node 24.24.0 and HSTS is configured. Hosting (O-8), backups, domain and SSL not started. |
| **Total** | **100%** | | **≈ 83.20 → 83%** (Phase 9 closed; Phase 9 pending review: 82.60; Phase 8 complete: 80.20; 8E pending review: 79.40; 8D approved: 76.40; 8C approved: 72.92; 8B approved: 69.75; 8A approved: 66.87; Phase 7 checkpoint: 64.95; Phase 7 implementation: 64.2; Phase 6: 51.7; Phase 5: 46.3; Phase 4: 41.25; Phase 3: 30.0; baseline 29.3) | |

## 4. Category percentages

| Category | Completion | Basis |
|---|---|---|
| Frontend | ≈ 22% | **Done:** design system, 30+ UI primitives, header, mobile navigation, footer, homepage, 404 and error pages. **Not started:** store page, directory, A–Z, category, search results, deals, deal, holiday, special pages; auth pages; user dashboard; submission and review forms; legal pages; blog and research; the whole admin UI. |
| Backend | ≈ 20% | **Built:** 4 public GET endpoints (search, letter, categories, plus the homepage server loaders), import CLI, stats recompute, settings. **Missing:** reveal and redirect, votes API, submissions, reviews, auth, admin mutations, sitemaps, cache invalidation hooks. |
| Database | ≈ 50% | 14 of about 23 planned collections, with validators, named indexes and drift checks. Deferred to their phases: users, auth, saved items, notifications, media, articles, authors, SEO metadata, daily statistics. Repositories cover create and read; update, delete and moderation paths are missing. **No real records applied.** |
| Functional features | ≈ 12% | End-to-end working against a database: homepage sections, autocomplete, nav APIs, import and publish workflow. Most §10–§20 features are absent. |
| Admin dashboard | ≈ 5% | No `/admin/` routes. Only CLI equivalents for bulk import, homepage settings and audit append. |
| SEO, AEO and GEO | ≈ 15% | Correct indexing posture (noindex pre-launch), home metadata, brand identity JSON-LD, semantic headings, affiliate line. Missing: robots.txt, sitemaps, canonicals, breadcrumbs JSON-LD, Offer and ItemList markup, FAQ and answer-first content, methodology page, author pages. |
| Security and privacy | ≈ 35% | **Strong where built:** security headers, HMAC-only IP rate limiting with trusted-proxy parsing, Zod validation, safe errors, URL validation, no raw IP stored, audit logs. **Missing:** CSP, authentication and sessions, CSRF, password policy, upload validation, open-redirect route tests, privacy policy and consent. |
| Testing and QA | ≈ 30% | Mature infrastructure: Vitest unit, component and integration on an isolated `*_test` database; Playwright on Edge in dev and prod; axe accessibility checks. Coverage is complete for what exists, but most features (and their tests) do not exist yet. Lighthouse not run. |
| Production deployment readiness | ≈ 5% | Build passes on the target Node LTS and the noindex guard is in place. Nothing else from §31 / Phase 12 is done. |

## 5. Requirement table

**Status key:**
- **FIT:** fully implemented and tested.
- **AWA:** implemented but awaiting approval.
- **PART:** partially implemented.
- **UI:** UI only.
- **BE:** backend only.
- **DEV:** development sample data only.
- **NS:** not started.
- **DEF:** deferred beyond initial launch.

### Phase 1: Foundation

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R1 | Next.js 16 App Router, TS strict, Tailwind 4, ESLint, `src/` structure | 100 | FIT | `package.json`, `tsconfig.json`, `eslint.config.mjs`, `next.config.ts` | Remove the temporary Vitest launcher workaround (D-027) when upstream is fixed | none | lint, typecheck and build pass on Node 24 |
| R2 | MongoDB connection and validated environment | 100 | FIT | `src/lib/db/client.ts`, `src/lib/env.ts`, `.env.example` | none | O-8 for the production URI | client reused; secrets never logged |
| R3 | Collections, `$jsonSchema` validators, indexes, `db:init`/`db:check` | 100 | FIT | `src/lib/db/{collections,validators,indexes,init}.ts`, `scripts/db-init.ts`, `scripts/db-check.ts` | Add the 9 deferred collections in their phases | Phases 7–10 | `db:check` reports "Schema matches code" (passed 2026-12-15) |
| R4 | Repositories for all collections | 55 | BE | `src/features/*/repository.ts` | Update, delete and moderation paths; reviews, submissions and affiliate repositories | Phases 4, 7, 8 | Every collection has tested CRUD guarded by authorization |

### Phase 2: Branding and global layout

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R5 | Design system and UI primitives | 100 | FIT | `src/app/globals.css`, `src/components/ui/*`, `docs/DESIGN_SYSTEM.md` | none | none | Showcase renders; axe clean |
| R6 | Official brand assets (logo, favicons, OG image) | 95 | AWA | `src/config/brand.ts`, `src/components/layout/logo.tsx`, `public/brand/` | Owner approval and commit | Phase 3 approval | Head tags verified on `next start` (done) |
| R7 | Desktop header (Stores, Categories, Deals, Holidays, search, account, Submit +) | 90 | AWA | `src/components/layout/header-desktop.tsx`, `nav-panels.tsx` | Becomes visible as Phases 4–7 create destinations. Account and Submit need auth. | Phases 4–7 | All menus show real data with no dead links |
| R8 | Mobile navigation and full-screen search | 100 | FIT | `src/components/layout/header-mobile.tsx` | none | none | Approved D-043; responsive tests pass |
| R9 | Footer (Option A) with real store and category links | 90 | AWA | `src/components/layout/site-footer.tsx`, `footer-record-links.tsx`, `src/features/navigation/footer-data.ts` | Legal links once the pages exist; D-036 wording | R69, O-16 | Footer shows only links to existing pages |
| R10 | Central navigation config and hide-until-built | 100 | FIT | `src/config/navigation.ts` | Flip `available` as each page ships | each phase | No production link to a missing route (tested) |

### Phase 3: Homepage

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R11 | Search-first hero and H1 | 85 | AWA | `src/components/home/hero.tsx`, `src/app/(site)/page.tsx` | Search box appears once store pages exist | R24 | Hero search returns published stores |
| R12 | Website statistics band | 80 | AWA | `src/components/home/stats-band.tsx`, `src/features/home/view.ts` | Needs real verified data to pass thresholds | R54, real data | Shows only computed, real figures |
| R13 | Popular verified stores | 80 | AWA | `store-card.tsx`, `src/features/home/queries.ts` | Real verified offers | R54, data | Only stores with trusted verification |
| R14 | Today's best coupons (no codes on cards) | 80 | AWA | `coupon-card.tsx`, `queries.ts` | Real offers; card links need store pages | R24, R27 | Codes never sent to the client (tested) |
| R15 | Stores by category tabs (profile cards, D-058) | 95 | FIT | `category-tabs.tsx`, `queries.ts` `loadCategories` | Owner applies and publishes the data | owner approval | Two tabs appear with the default thresholds (integration-tested) |
| R16 | Hottest picks and latest deals | 75 | AWA | `deal-card.tsx`, `product-visual.tsx`, `queries.ts` | Real deals; deal pages | R35, R36 | Only published, unexpired deals |
| R17 | Community reviews section | 55 | PART | `review-card.tsx`, `queries.ts` (section 9) | No way to create reviews yet | R43 | Shows only moderated real reviews |
| R18 | How We Verify section | 70 | AWA | `src/config/how-we-verify.ts` (`HOW_WE_VERIFY_APPROVED = false`) | Owner approval of revision 2 text | owner | Approved text shown; links to the methodology page |
| R19 | Shopping guides and research | 15 | UI | `guide-card.tsx`; `loadHomeData` returns `guides: []` | Articles and authors CMS | R49 | Shows real published articles only |
| R20 | Browse stores A–Z section | 70 | AWA | `sections.tsx`, `/api/nav/stores/` | Letter pages | R33 | Every letter links to a real page |
| R21 | Caching, query budget, performance | 75 | AWA | `src/features/home/cached.ts`, indexes, `scripts/bench-home.ts` | Manual Lighthouse run (D-043) | owner | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 measured |
| R22 | Bulk import tool (CSV and JSON, dry run, update, audit) | 95 | FIT | `src/features/import/*`, `scripts/data-import.ts`, `docs/IMPORT_GUIDE.md` | An admin UI equivalent (R52) | none | Dry run writes nothing; apply audited (tested) |
| R23 | Real merchant and category data | 75 | FIT | `data/research/merchant-candidates-*.json`, `docs/MERCHANT_AFFILIATE_RESEARCH.md` | Owner dry run, apply and publish; logos 0 in production (rights) | owner; image rights | 19 merchants and 33 categories published in the database |
| R23a | Dev previews with synthetic and reference data | n/a | DEV | `src/app/dev/home/*`, `src/app/dev/components/*` | none (excluded from the build) | none | Never compiled into production (tested) |

### Phase 4: Merchant pages and coupons

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R24 | Dynamic store route `/store/[slug]/` | 90 | AWA | `src/app/(site)/store/[slug]/page.tsx`, `src/features/store-page/*` | Real 404 status (Phase 10, Proxy) | none | Published store renders; drafts and unknown slugs show not-found with noindex (tested) |
| R25 | Merchant sidebar (§10) | 85 | AWA | `src/components/store/store-page.tsx` | Ratings once reviews exist (Phase 7); analysts if ever assigned | R43 | Only fields with records are shown (tested) |
| R26 | Coupon cards and filtering on store pages | 90 | AWA | `src/components/store/offer-card.tsx`, `offer-browser.tsx` | Genuine offers | owner data | Type and discount filters, sorting; no codes in the HTML (tested) |
| R27 | Reveal flow: two tabs, `?offer=` modal, canonical | 90 | AWA | `offer-links.tsx`, `reveal-dialog.tsx`, `features/store-page/reveal.ts`, `seo.ts` | G-6/G-20 competitor confirmation | owner | §12 behaviour verified in Playwright, including popup blocked (tested) |
| R28 | Manual copy with confirmation and fallback | 100 | AWA | `reveal-dialog.tsx` | none | none | No auto-copy; "Code copied to clipboard."; select-to-copy on failure (tested) |
| R29 | Affiliate redirect with click logging | 85 | AWA | `src/app/out/*`, `src/features/outbound/*`, `src/features/affiliates/repository.ts` | Approved affiliate links (O-9); retention runs by TTL index | O-9 | Stored destinations only; scoped affiliate links; click ≠ redemption (tested) |
| R30 | Guest "Did it work?" voting | 90 | AWA | `src/app/api/offers/[offerId]/vote/route.ts`, `features/verification/vote-api.ts`, `vote-buttons.tsx` | Moderation tools (Phase 8) | Phase 8 | Same-origin, rate-limited, one vote per visitor, no raw IP (tested) |

### Phase 5: Directory and search

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R31 | Search autocomplete (API and combobox) | 100 | FIT | `src/app/api/search/stores/route.ts`, `search-combobox.tsx`, `public-api.ts`, `features/search/match.ts` | none | none | Rate-limited; published only; mid-word matching; "See all results" (tested) |
| R32 | Search results page | 90 | FIT | `src/app/(site)/search/page.tsx`, `components/directory/search-results.tsx`, `features/directory/queries.ts` | Deal results (Phase 6); real 404 for bad pages (Phase 10) | Phase 6 | Ranked stores, categories, verified coupons; honest no-results; noindex; rate-limited (tested) |
| R33 | Store directory and A–Z letter pages | 90 | FIT | `src/app/(site)/stores/*`, `components/directory/stores-directory.tsx`, `letter-nav.tsx` | Merchant logos (rights); real 404 (Phase 10) | logo rights | Every published store listed A–Z with live counts, category filter and pagination (tested) |
| R34 | Category and subcategory pages | 90 | FIT | `src/app/(site)/categories/`, `src/app/(site)/category/*`, `components/directory/category-*.tsx` | Category icons and images (Phase 8 admin); real 404 (Phase 10) | Phase 8 | Two-level tree; drafts hidden; subcategory resolved within its parent (tested) |

### Phase 6: Deals and seasonal pages

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R35 | Deals directory and filtering | 90 | FIT | `src/features/deal-pages/{filters,queries,cached,seo,links}.ts`, `src/components/deals/deals-directory.tsx`, `src/app/(site)/deals/page.tsx` | Genuine deals; real 404 (Phase 10) | O-7 (images) | Only live deals; filters not indexed ✔ |
| R36 | Individual deal pages | 90 | FIT | `src/components/deals/deal-page.tsx`, `src/app/(site)/deal/[slug]/page.tsx`, `src/features/deal-pages/view.ts` | Genuine deals; product images (rights) | R35 | Product markup only for a genuine, live, priced deal ✔ |
| R37 | Holiday and seasonal pages | 90 | FIT | `src/features/holidays/calendar.ts`, `src/features/deal-pages/holiday-view.ts`, `src/components/deals/holidays.tsx`, `src/app/(site)/holidays/` | Holiday-linked offers (content) | R23 | Offers only when staff link real ones; noindex until then ✔ |
| R38 | Special discount pages (student, military and so on) | 90 | FIT | `src/app/(site)/{student,military}-discounts/`, `audiences` field (D-068) | Audience-marked offers (content) | content decisions | Only offers the merchant limits to the group ✔ |

### Phase 7: Authentication and community

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R39 | Authentication (sign-up, sign-in, reset, sessions) | 90 | AWA | `src/lib/auth/*`, `src/features/accounts/*`, `src/app/(site)/{login,register,forgot-password,reset-password,verify-email}/` | Production email provider; email change | — | Secure cookies, hashing, rate limits (tested) |
| R40 | User dashboard and saved items | 90 | AWA | `src/app/(site)/account/*`, `src/features/saved/*`, `src/features/notifications/*` | — | R39 | Private and noindexed (tested) |
| R41 | Submit a Coupon form | 90 | AWA | `src/app/(site)/submit-coupon/`, `src/features/submissions/*`, `src/features/community/actions.ts` | — | R39 | Fields per §18; pending until approved (tested) |
| R42 | Submit a Hot Deal form | 75 | PART | `src/app/(site)/submit-deal/`, same | Image upload (O-7) | O-7 | Required fields as decided |
| R43 | Reviews (write, display, moderate) | 80 | PART | `src/features/reviews/*`, `src/app/(site)/submit-review/`, `src/app/(site)/store/[slug]/reviews/` | Reporting and helpful votes; AggregateRating eligibility (Phase 10) | R39 | No fake ratings; AggregateRating only when eligible |
| R44 | Moderation workflow | 70 | PART | `src/app/(site)/admin/moderation/`, `decideSubmission`, `moderateReview` | Edit-before-approve, assignment and the full admin tools (Phase 8) | R45 | 8-step workflow per §18 |

### Phase 8: Administration

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R45 | Admin shell, roles and authorization | 35 | PART | `src/lib/auth/roles.ts`, `src/lib/auth/viewer.ts`, `scripts/admin-role.ts` | Admin shell and navigation (Phase 8) | R39 | Server-enforced RBAC; noindex |
| R46 | Store, coupon, deal and category management | 8 | BE | `create*` repository functions, import `--update` | CRUD UI, cache invalidation (`updateTag("home")`) | R45 | Edits audited and visible immediately |
| R47 | Review and user management | 0 | NS | none | Everything | R39, R45 | |
| R48 | Affiliate management | 5 | BE | `src/features/affiliates/model.ts` | UI, link rules | O-9 | No unapproved tracking links |
| R49 | Content management (articles, authors) | 0 | NS | none | Collections, editor, public pages | R45 | Genuine authors only |
| R50 | Homepage management | 40 | BE | `src/features/home/settings.ts`, `scripts/data-home-settings.ts` | Admin UI | R45 | Thresholds editable in admin |
| R51 | SEO settings | 0 | NS | none | Everything | R45 | |
| R52 | Bulk imports in admin | 70 | BE | `src/features/import/*` (CLI) | Upload UI with the dry-run report | R45, O-7 | Same safeguards as the CLI |
| R53 | Audit logs | 40 | BE | `src/features/admin/audit-repository.ts` | Viewer UI; logging for every admin action | R45 | Every admin mutation logged |

### Phase 9: Verification and analytics

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R54 | Verification records, rules, success percentage | 95 | PART | `src/features/verification/{rules,repository,model}.ts`, `src/features/admin/verifications/`, `src/features/admin/reports/` | Deferred: community checkout evidence submission (owner decision) | R45 | Approved thresholds 30/3/5 (tested); staff checks, history, recheck queue, vote moderation, reports from trusted records only (D-080, D-082) |
| R55 | Live activity feed | 60 | PART | `activity-panel.tsx`, `queries.ts` | Real events | R30, R54 | Real events only; no codes |
| R56 | Historical analytics and daily statistics | 70 | PART | `src/features/analytics/`, `/admin/reports/`, `scripts/data-rollup-stats.ts` | Daily schedule (Phase 12); deferred: public charts, which need the owner's "sufficient data" threshold | data volume | Staff history from real daily totals; shown only when data exists (D-082) |
| R57 | Coupon health score | n/a | DEF | none | Needs O-12 approval | O-12 | Excluded from the percentage |

### Phase 10: SEO and optimization

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R58 | Dynamic metadata, Open Graph and Twitter | 55 | PART | `src/app/layout.tsx`, `src/config/brand.ts`, `home-meta.ts` | Per-page metadata for every new route | each page | Unique title and description per page |
| R59 | Canonicals, sitemaps, robots.txt, redirects | 5 | PART | noindex in `src/config/site.ts`; `redirects` collection only | `robots.ts`, `sitemap.ts`, canonicals, redirect middleware | canonical host decision | `?offer=` canonicalised and excluded |
| R60 | Structured data (§24) | 35 | PART | `src/features/home/jsonld.ts`, `features/store-page/seo.ts`, `features/directory/seo.ts` (all off until launch) | CollectionPage, Offer, Article | pages | Markup matches visible content |
| R61 | AEO and GEO content (answer-first, FAQ, methodology, authors) | 10 | PART | descriptive H1; affiliate line in the footer | Store summaries, FAQs, methodology and author pages | R24, R49, R69 | Content verified and server-rendered |
| R62 | Accessibility (§26) | 50 | PART | axe checks in `tests/e2e`, skip link, focus ring, reduced motion | Apply to every new screen | each page | WCAG 2.2 AA checks pass |
| R63 | Performance (§25) | 45 | PART | caching, indexes, bounded queries, self-hosted font | Lighthouse; revalidation for new pages | each page | Core Web Vitals targets met |

### Security, privacy and legal

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R64 | Security headers and CSP | 60 | PART | `next.config.ts` (nosniff, frame-deny, referrer, permissions, HSTS) | Content-Security-Policy | page scripts final | Headers verified on `next start` |
| R65 | Rate limiting and IP privacy | 90 | FIT | `src/lib/security/{rate-limit,request-rate-limit,client-ip,hashing}.ts` | Apply to future write endpoints | none | No raw IP stored; window boundaries tested |
| R66 | Input validation and NoSQL-injection protection | 50 | PART | Zod models, `src/lib/db/validators.ts`, import validation | Validation for every future form and API | Phases 4–8 | All user input validated server-side |
| R67 | Auth security, CSRF, sessions, uploads, SSRF | 0 | NS | none | Everything | O-4, O-7 | Per §27 |
| R68 | Open-redirect protection | 30 | PART | `src/lib/security/url.ts` | Redirect route that uses database destinations only | R29 | Query parameters never select the destination |
| R69 | Legal pages (About, Contact, Privacy, Terms, Affiliate disclosure, Methodology, Guidelines) | 5 | PART | affiliate sentence in the footer only | All pages | O-16 | Real business details only |
| R70 | Consent management | 0 | NS | none | Depends on the analytics chosen | O-18 | |

### Testing, deployment and documentation

| # | Requirement | % | Status | Supporting files | Remaining work | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| R71 | Automated test infrastructure | 85 | FIT | `vitest.config.mts`, `playwright.config.ts`, `tests/*` | Cross-browser projects (only Edge today) | none | Suite green on Node 24 |
| R72 | Final functional, browser, security and performance testing (Phase 11) | 5 | PART | prod e2e smoke (`tests/e2e/prod`) | Full Phase 11 programme | all features | §32 checklists executed |
| R73 | Deployment, backups, domain, SSL, post-deploy tests | 0 | NS | none | Everything | O-8 | Approved by the owner |
| R74 | Documentation set (§36) | 65 | PART | 14 docs present | Missing `API_DOCUMENTATION.md`, `SEO_REQUIREMENTS.md`, `DEPLOYMENT_GUIDE.md`; `README.md` still says "Phase 1" | none | All §36 files current |
| R75 | §34 advanced features | n/a | DEF | none | Not to be built without approval | owner | Excluded |

## 6. Requirement counts

| Status | Count |
|---|---|
| Fully implemented and tested | 17 |
| Implemented but awaiting approval | 16 |
| Partially implemented, UI only or backend only | 31 |
| Development sample data only | 1 (dev previews; not counted as a feature) |
| Not started | 9 |
| Deferred beyond initial launch | 2 |
| **Total tracked requirements** | **76** (73 scored, plus 1 dev-only and 2 deferred) |

- **Completed** (fully implemented and tested): 17 (Phase 6 added R35–R38).
- **Partially completed** (awaiting approval plus partial): 47 (Phase 7: R39–R41 awaiting approval; R42–R45 partial).
- **Pending** (not started): 9.

## 7. Latest test evidence

Measured on 2026-12-15, Node 24.24.0:
- Lint: clean.
- Typecheck: clean.
- `test:all`: **364/364** (22 files).
- Production build: exit 0 (routes `/`, `/_not-found`, `/api/nav/categories`, `/api/nav/stores`, `/api/search/stores`).
- `npm audit`: 0 vulnerabilities.
- `db:check`: "Schema matches code".
- `MASTER_PROMPT.md`: unchanged.
- Playwright, rerun after the D-058 changes on 2026-12-15: **98/98** (dev 77, prod 21).
- Lighthouse: **not run** (manual owner step, D-043).

## 8. Estimated remaining effort

These are estimates for one experienced full-stack developer working with the current review cadence. They are not measurements.

| Work | Estimate |
|---|---|
| Phase 3 close-out | done (Lighthouse deferred to after Phase 4) |
| Phase 4: store pages, reveal flow, redirects, voting | 3–4 weeks |
| Phase 5: directory, A–Z, categories, search results | 2–3 weeks |
| Phase 6: deals and seasonal pages | 2 weeks |
| Phase 7: auth, dashboard, submissions, reviews, moderation | 4–5 weeks |
| Phase 8: admin dashboard (11 modules) | 4–6 weeks |
| Phase 9: verification workflow and analytics | 1.5–2 weeks |
| Phase 10: SEO completion, sitemaps, structured data, CSP | 1–1.5 weeks |
| Legal pages (once business details exist) | 0.5 week |
| Phase 11: final testing and fixes | 1.5–2 weeks |
| Phase 12: deployment | 1 week |
| **Total** | **≈ 21–28 developer-weeks** |

Owner decision time is excluded.

## 9. Critical launch blockers

1. **Owner decisions still open** (O-4, O-5 and O-13 were resolved on 2026-12-16 in D-071; O-7 on 2026-12-18 by decision A, D-074 and D-080):
   - O-6 production email provider (Nodemailer over SMTP is approved; the provider is not chosen);
   - O-8 hosting plan;
   - O-9 affiliate networks;
   - O-14 deal-form fields (implemented with the Q-1 proposal; formal confirmation outstanding);
   - O-16 legal business information;
   - O-18 consent (includes the `wac_sid` feedback cookie, D-064).
2. **No genuine offers.** 19 merchants and 33 categories are published in the development database (owner-applied, 2026-12-15); none in production. No genuine offers have been entered. Offer research (`docs/OFFER_RESEARCH.md`) is unverified and unpublished.
3. ~~**Core shopper flow missing**~~ **Built and approved in Phase 4 (D-063, D-064):** store pages, reveal and copy flow, redirects and feedback. It shows offers only once genuine offers are published (blocker 2).
4. **Affiliate programme approvals** are not obtained. No affiliate links may be used before approval.
5. **Merchant logo rights:** 0 production logos (`APPROVED_IMAGE_HOSTS` is empty).
6. **Legal pages** do not exist (R69). Privacy policy and affiliate disclosure are required before launch.
7. **Indexing:** robots.txt and sitemaps are missing, and unknown store, letter, category, deal and content URLs (and out-of-range pages) return HTTP 200 instead of 404 (**mandatory Phase 10 fix, D-064, D-066**). `SITE.indexable` must stay `false` until they exist. Canonicals and the canonical host are done (D-059, D-063).
8. **CSP** is not configured.
9. ~~**Approvals pending**~~ **Resolved (D-060, D-062):** Phase 3 approved and committed; How We Verify text, brand assets and footer wording approved.
10. ~~**Admin area**~~ **Built in Phase 8 (D-074 to D-081):** every administration area of PHASE_8_PLAN exists; approved and applied (Phase 8 closed 2026-12-20).
11. **Deployment, backups, SSL and post-deployment testing** have not started (Phase 12).
