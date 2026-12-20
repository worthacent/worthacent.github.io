# Phase 8 — Administration and Content Management: Implementation Plan

Status: **approved 2026-12-18 (decisions A and B, D-074). Milestone 8A approved and its schema applied (D-075, D-077). Milestone 8B approved 2026-12-18 (D-078); it needed no schema change. Milestone 8C approved 2026-12-19 and its schema applied to worthacent_dev (D-079). Milestone 8D approved 2026-12-19 and its schema applied to worthacent_dev (D-080). Milestone 8E (articles, authors, research, public content pages, SEO settings, redirects, audit-log viewer, site settings) approved 2026-12-20 and its schema applied to worthacent_dev (D-081). **Phase 8 is complete** (2026-12-20). Homepage settings are at `/admin/homepage/` rather than a tab of `/admin/settings/` (D-080).** Sources: MASTER_PROMPT §9 (administration URLs), §20 (roles), §21 (collections), §23 (dashboard), §27 (security), §32 (admin testing), §33 (Phase 8), and D-021, D-045, D-047, D-071. Decisions that block work are collected in §9 for one approval.

## 1. Goals and ground rules

- Manage the whole site without editing code: merchants, categories, coupons, deals, moderation, users and roles, affiliate links, imports and exports, verification, homepage, articles and authors, SEO, media, audit logs.
- **Reuse, don't redesign:** the existing repositories (`createStore`, `createCoupon`, `createDeal`, `createCategory`), the import service (D-045, same validation and dry-run), verification rules and records, affiliate selection, homepage settings, `appendAuditLog`, the Phase 7 role checks, moderation queue, form kit, UI primitives and cache tags (`updateTag`).
- **Server-enforced roles everywhere:** every admin page and action checks the role on the server. Hiding a button is never the protection. Nobody can raise their own role.
- **Every change is audited** (who, what, before and after, when), and the public pages update immediately through cache tags.
- **No fabricated data:** statistics are real counts; nothing is "verified" without a verification record; no invented authors, ratings or affiliate links; conversions and revenue are shown only if real affiliate network data exists (§23).
- **No empty public pages** (§9): `/blog/`, `/research/` and `/author/{slug}/` appear only once at least one genuine article by an approved real author is published (D-047).
- **No paid services.** Every addition below uses packages already installed or free, self-hosted libraries.

## 2. Roles and permissions (proposed — decision B in §9)

| Area | Moderator | Editor | Administrator | Super administrator |
|---|---|---|---|---|
| Dashboard | ✓ (moderation figures) | ✓ | ✓ | ✓ |
| Submission and review moderation | ✓ | ✓ | ✓ | ✓ |
| Stores, categories, coupons, deals | — | ✓ | ✓ | ✓ |
| Verification records | ✓ (record evidence) | ✓ | ✓ | ✓ |
| Articles, authors, media | — | ✓ | ✓ | ✓ |
| Homepage settings | — | ✓ | ✓ | ✓ |
| Affiliate links | — | — | ✓ | ✓ |
| SEO settings and redirects | — | — | ✓ | ✓ |
| Bulk import and export | — | — (dry run only) | ✓ | ✓ |
| Users: search, suspend, history | view | — | ✓ | ✓ |
| Roles: moderator and editor | — | — | ✓ | ✓ |
| Roles: administrator, super administrator | — | — | — | ✓ |
| Audit log | own actions | own actions | ✓ | ✓ |
| Site settings (verification rules, retention) | — | — | ✓ | ✓ |

- The first super administrator is created only with the CLI (`npm run admin:role`, extended), never in the browser. The last super administrator cannot be removed or demoted.
- Staff cannot moderate their own content (as in Phase 7), and no one can change their own role.
- Role changes end the account's sessions (as in Phase 7).

## 3. Admin shell and shared building blocks (milestone 8A)

- `/admin/` layout: side navigation filtered by role, private headers (already configured for `/admin/*`), noindex, everyone else gets the not-found page (D-071).
- `requireRole(permission)` with a single permission table (code mirrors §2) used by pages and Server Actions; unit-tested matrix.
- Shared admin components built on the existing UI kit: data table (server-side pagination, sort, filter in the URL), filter bar, record form with field errors (form kit), status badges, confirm dialog for destructive actions, empty states.
- `adminAction()` wrapper for every mutation: role check → Origin check → rate limit → Zod validation → change → audit entry (with before/after) → `updateTag` for affected public pages. Optimistic-concurrency check (`updatedAt`) so two editors cannot overwrite each other silently.
- **Sensitive actions require a fresh confirmation** (password re-entry within 10 minutes): role changes, affiliate destination changes, bulk import commit, redirects, deleting or merging records.

## 4. Feature plan in the owner's priority order

| # | Area | Scope | Reuse | Milestone |
|---|---|---|---|---|
| 1 | **Dashboard** `/admin/` | Real counts (§23): published stores; active, verified and expired coupons; published deals; pending submissions and reviews; registered users; approved reviews; outbound clicks (last 90 days, the retention limit, D-023). "Needs attention" lists: oldest pending items, coupons needing re-verification, expiring offers, broken affiliate links | Existing queries, `click_events`, verification rules | 8A |
| 2 | **Merchants** `/admin/stores/` | List, search, filter by status and category; create and edit (name, slug, aliases, domain and URLs, description, categories, SEO fields, logo); draft / published / disabled; safe merge of duplicates (moves offers, reviews, saved items and affiliate links, leaves a 301 redirect, audited, refused if both have conflicting live offers) | `createStore`, store schema, `redirects` | 8B |
| 3 | **Categories** `/admin/categories/` | Categories and subcategories, description, icon (chosen from a fixed icon list in code, no uploads), display order (drag-free up/down controls, keyboard accessible), SEO fields, publish/unpublish | `createCategory` | 8B |
| 4 | **Coupons and deals** `/admin/coupons/`, `/admin/deals/` | Create and edit with all §23 fields: discount type, restrictions, expiry, store, labels (Hot, Editor's Pick staff-only), featured, occasions and audiences (D-068), publication status; duplicate detection (existing code rules); deal prices and product image (decision A) | `createCoupon`, `createDeal`, `findDuplicateCouponCodes`, deal schemas | 8B |
| 5 | **Moderation** `/admin/submissions/`, `/admin/reviews/` | Move the Phase 7 queue into the admin shell; edit-before-approve; filters; review reports (spam reporting from §23 and §19); removal of policy-violating content with a reason | Phase 7 `decideSubmission`, `moderateReview` | 8C |
| 6 | **Users and roles** `/admin/users/` | Search by name or email (staff only), account status (active / suspended: suspension ends sessions and blocks sign-in), contribution history, role management per §2 | Phase 7 sessions, `admin:role` logic | 8C |
| 7 | **Affiliate links** `/admin/affiliate-links/` | Merchant-level and offer-level links, active/inactive, network label (free text until O-9), destination validation (HTTPS, host matches the merchant or a listed network domain, no redirects to private addresses), outbound click counts per link | `affiliate_links`, outbound selection, `click_events` | 8C |
| 8 | **Imports and exports** | The existing import (D-045) in the browser: upload CSV/JSON, dry-run report, commit (admin). Exports: CSV of stores, categories, coupons, deals (never user data or emails) | `src/features/import/*` | 8D |
| 9 | **Verification** `/admin/verifications/` | Record staff verification evidence (method, result, date, note), view history per coupon, re-verification queue, edit the 30 / 3 / 5 rules (O-11) | verification repository and rules | 8D |
| 10 | **Homepage** `/admin/settings/` (homepage tab) | Featured stores, coupons, deals, articles; category order; section visibility and thresholds; promotional banner (image: decision A) | `home/settings.ts`, `data-home-settings` validation | 8D |
| 11 | **Articles, authors, research** `/admin/articles/`, `/admin/authors/` + public `/blog/`, `/blog/{slug}/`, `/research/`, `/author/{slug}/` | Draft / published, featured, metadata, Markdown body rendered safely (no raw HTML), author profiles of real people only with their consent recorded; homepage guides section switches on with the first genuine article (D-047) | Homepage guides section (built in Phase 3) | 8E |
| 12 | **SEO** `/admin/seo/`, `/admin/redirects/` | Per-page title and description for static and system pages (`seo_metadata`), canonical overrides validated against our own host, social image, indexing control, sitemap inclusion flag (used by Phase 10 sitemaps), redirects (301/308, loop and chain checks), SEO preview | `redirects` collection, SEO helpers | 8E |
| 13 | **Media** `/admin/media/` | Upload, list, alt text, usage, delete when unused; images re-encoded with sharp (already installed) to WebP/PNG, size and type limits, EXIF removed, rights confirmation required for logos | — (decision A) | 8D |
| 14 | **Audit logs** `/admin/audit-logs/` | Searchable, filterable viewer (actor, action, entity, date); before/after diff; append-only (no edit or delete in the app); export for administrators | `audit_logs`, `appendAuditLog` | 8A (writing), 8E (viewer) |

## 5. Data model changes (exact validators and indexes are presented before any `db:init` on `worthacent_dev`)

- **New collections:** `media`, `articles`, `authors`, `seo_metadata` (D-021 deferred them here), and `review_reports` (or a `reports` array on reviews, decided at implementation). `daily_statistics` stays in Phase 9.
- **Changed:** `users` gains `status` (`active|suspended`), and `role` adds `editor` and `super_admin`; `stores` and `categories` gain optional SEO fields and `logoMediaId`/`iconName`; `deals` gain `imageMediaId`; settings gain a homepage banner block.
- Everything optional or defaulted: **no existing record needs rewriting**, as in every earlier phase. Tested first on the isolated test databases.

## 6. Security (§27)

- Server-side role checks, Origin checks, rate limits and Zod validation on every action (Phase 7 pattern).
- Fresh password confirmation for sensitive actions (§3); optional two-factor sign-in for staff (decision B).
- Uploads: type sniffing (not the file name), size limits, re-encoding, random storage keys, served with `Content-Type` and `nosniff`; never SVG uploads (XSS).
- Safe URLs only: affiliate and merchant URLs must be HTTPS public hosts; no server-side fetching of admin-entered URLs (SSRF), except an optional, explicit "check link" action limited to public addresses, no redirects followed to private networks, short timeouts.
- Markdown rendered without raw HTML; links get `rel` attributes; no script or style injection.
- Exports contain no personal data; the audit log never stores passwords, tokens or coupon codes of unpublished items.
- CSP for the admin area (part of blocker 8; the public-site CSP stays in Phase 10).

## 7. Testing (§32 Admin Testing)

- **Unit:** permission matrix, every admin schema, URL and redirect validation, Markdown sanitizing, upload checks.
- **Integration (isolated `*_test`):** each create/edit/publish/merge/import path, audit entries, concurrency check, role escalation attempts, suspension ending sessions, unauthorized access per role.
- **Browser (isolated `*_e2e_test`, TEST FIXTURE data only):** one journey per area, every admin page at 320–1440 px with axe, keyboard-only use of tables and forms, and a role-by-role "cannot open or act" sweep.
- At each milestone: lint, typecheck, all tests, build, audit, `db:check`; screenshots in `docs/screenshots/phase8/`.

## 8. Milestones and checkpoints

| Milestone | Content | Owner checkpoint |
|---|---|---|
| 8A | Admin shell, permissions, `adminAction` + audit, dashboard | Review localhost; approve schema for 8B if any |
| 8B | Merchants, categories, coupons, deals (no images until decision A is implemented) | Review |
| 8C | Moderation in the shell, review reports, users and roles, affiliate links | Approved; schema applied (D-079) |
| 8D | Imports and exports, verification, homepage settings, media | Review; schema for media (D-080, pending) |
| 8E | Articles, authors, research, public content pages, SEO settings, redirects, audit-log viewer | Phase 8 completion and approval |

Each milestone ends with the full validation suite; nothing is committed, pushed or deployed without approval.

## 9. Decisions needed before or during Phase 8 (one approval)

**A. Image storage (O-7): blocks logo uploads, deal images, banners, social images and the media library.** Options without paid services:
1. **MongoDB GridFS in the existing Atlas cluster (recommended):** works on any Hostinger plan (no persistent disk needed), backed up with the database, no new account. Images are re-encoded and size-limited (logos ≤ 200 KB, other images ≤ 1 MB after processing) and served by the app with long cache headers. Uses storage in the current cluster (if it is on the free tier, its 512 MB limit would allow a few thousand images at these limits; the tier should be checked before launch).
2. Local disk on the server: simplest, but depends on O-8 (persistent disk), and is not covered by database backups.
3. No uploads in Phase 8: images only from approved hosts by URL (`APPROVED_IMAGE_HOSTS`, empty today); media library deferred.
Independent of the choice: logos and product photos are uploaded only with a recorded permission or rights note (the existing image-rights rules stay).

**B. Staff roles and admin sign-in security.** Approve:
1. The permission matrix in §2, adding **Editor** and **Super administrator** (§20), with the first super administrator created only by CLI.
2. **Two-factor sign-in (authenticator app, TOTP) for staff:** recommended **required for administrators and super administrators**, optional for moderators and editors. It uses Better Auth's built-in two-factor plugin (free, adds one collection). Alternative: no two-factor sign-in before launch (password re-confirmation only).

**C. Not blocking (proceeding as stated unless the owner objects):**
- Affiliate links stay generic (network label, destination, status) until O-9 is decided; no fake tracking links; no network integrations (§34).
- Imports and exports use the approved CSV/JSON format (D-045, O-10); no automated feeds (§34).
- Article bodies are written in Markdown and rendered safely; authors must be real people who agreed to their profile (no invented analysts). The owner provides the first author profiles when content is ready.
- Published records are archived (unpublished) rather than deleted; hard deletion only for drafts, duplicates after a merge, and unused media.
- The full admin area ships in the milestones above with a review at each.
