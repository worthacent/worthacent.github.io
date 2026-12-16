# WorthACent — Project Requirements Analysis

The full, verbatim requirements are in [MASTER_PROMPT.md](MASTER_PROMPT.md). That file is the source of truth.
This file sorts those requirements into three groups:

- **Confirmed:** stated as fixed by the owner, or confirmed through the owner's manual competitor testing.
- **Proposed:** described as proposed or recommended. Each needs approval before it is treated as final.
- **Outstanding:** a decision the owner must make. Some block specific phases.

Section numbers (§) refer to MASTER_PROMPT.md.
Visual references from the owner's competitor screenshots are analyzed in [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md).

Last updated: 2026-12-12 (Phase 1 approvals and competitor analysis added).

---

## 0. Owner approvals of 2026-12-12 (Phase 1 authorization)

These approvals are final. Section 3 below shows each item as resolved.

| Topic | Approved decision |
|---|---|
| Database | **MongoDB Atlas** for development. Development database `worthacent_dev`. Official driver, Zod, no ORM. Credentials only in `.env.local`, never printed or committed. |
| Architecture | App Router, TS strict, Tailwind, MongoDB, Zod, feature modules in `src/`, clean URLs with trailing slashes, server-side authn/authz, connection reuse, server-rendered public pages. |
| Runtime | Must be compatible with the eventual Hostinger deployment. Prefer a supported Node.js LTS for production. |
| Market | United States, **USD**, US English. Timestamps stored in **UTC**. US date formatting. Extensible to more markets and currencies. |
| Verification rules (initial, admin-editable) | Stale after **30 days**. **3** eligible independent failed votes trigger a manual recheck. Success % shown only with **≥5** eligible verification records. Anonymous votes alone never mark a coupon verified or failed. Community feedback is kept separate from confirmed checkout verification. All thresholds editable in admin settings. No fabricated usage, activity or percentages. |
| Guest voting | Visitors may vote Yes/No without registering, with rate limiting, duplicate-vote prevention and spam protection. Coupon, deal and review **submission** permissions are decided in their own phases. |
| Privacy | Privacy-conscious **session-based** deduplication. **No raw IP addresses** persisted in analytics. **IP-derived identifiers for abuse prevention need a separate approval** before persistent use. Detailed click events kept for a configurable period (initially **90 days**). Clicks, votes, confirmed redemptions and affiliate conversions are **separate metrics**. |
| Scope | Phase 1 only. No homepage, merchant pages, auth UI or admin UI yet. No fake records in the development or production databases. Test fixtures isolated. |
| IP rate limiting (approved later on 2026-12-12) | Guest votes are limited by session and by a daily-rotating **HMAC of the IP**, never the raw IP. Records live at most 24 h with TTL cleanup, and expiry is also enforced in code. They are never used for analytics, advertising or profiling. Forwarded IP headers are trusted only after the proxy is verified (`TRUSTED_PROXY_HOPS`). See D-023. |
| Display time | Store UTC. Display **America/New_York** (configurable) with correct DST, US date format and relative times. See D-024. |
| Coupon visibility | Codes revealed **only through Show Code** (two tabs). No full codes on homepage cards or in activity feeds. No auto-copy. Restrictions and details stay accessible. See D-025. |
| Branding (Phase 2 approval) | Light theme, the revised accessible palette, self-hosted Inter, 1200px content width, the proposed spacing, borders and radii, a **temporary** wordmark and ¢ mark, the tagline "Every cent counts.", and footer Option A. See D-029. |
| Phase 2 dependencies | lucide-react, @testing-library/react, jsdom, Playwright, axe tools. Subject to compatibility and security checks. No unrelated install scripts. See D-030. |
| Navigation | Centralized config. Production shows only links whose pages exist. The component showcase is development-only and disabled in production. See D-032. |
| Competitor Q-1 to Q-10 | Answered. See D-031. |
| Phase gates | Phase 2 starts only after the Node 24 test passes and the Phase 1 checkpoint exists. After Phase 2: desktop and mobile screenshots, functionality and accessibility results, files changed, unresolved issues. Phase 3 waits for approval. Responsive checks at 320, 390, 768, 1024 and 1440px. |
| Competitor references | Use the screenshots as visual references throughout. Document observed vs. confirmed vs. unverified behavior. No frontend until approved. |

---

## 1. Confirmed requirements

### Platform and stack (§5)
- Next.js App Router, TypeScript, React, MongoDB as the primary database (no SQL database as primary).
- Light theme only.
- Clean, subdirectory-based URLs, for example `/store/nike/`. No merchant subdomains (§4).
- Server Components by default. Client Components only where interaction requires them.
- SSR, dynamic routing, caching, server-side data access, revalidation.
- Node.js runtime for MongoDB-dependent code.
- No Prisma, Mongoose or other ORM unless justified and approved.
- ESLint and TypeScript strict mode.

### Integrity rules (§2, throughout)
- No fabricated coupons, verification records, reviews, ratings, usage counts, statistics, live activity, prices, social profiles, app links or business details.
- No copying of competitor code, content, logos or design assets.
- No dummy links, broken buttons or unfinished forms in production.
- No empty pages published just to fill the URL list (§9).
- Nothing is reported complete until it has been tested (§37).

### Coupon reveal flow (§12): confirmed by the owner's manual competitor testing
- Clicking **Show Code** does two things in one user gesture:
  1. The **original tab** redirects to the configured merchant destination.
  2. A **new tab** opens the WorthACent store page with the selected coupon in a modal.
- The coupon is identified by a **validated offer ID**. Proposed URL: `/store/[slug]/?offer=OFFER_ID`.
- The code is **never copied automatically**. It is copied only when the user clicks **Copy**, followed by a "Code copied to clipboard." confirmation, with a fallback if copying fails.
- If a popup blocker stops the new tab, the user can still view and copy the code in the current tab, with a merchant link as fallback.
- A Show Code click is **not** a redemption. Clicks and verified usage are tracked separately.

### Header Submit+ menu (§7, §18): visually confirmed on WorthEPenny
- The Submit + dropdown contains Add a Hot Deal, Write a Review and Submit a Coupon.

### Submit a Coupon fields (§18): from an inspected WorthEPenny form
- Offer link (required), coupon code (optional), discount type (required), coupon title (required, max 100 characters), expiration date (optional), Submit, Cancel, public submission disclaimer.

### Submit a Hot Deal fields (§18): from an inspected WorthEPenny form
- Deal title, reasons to recommend, product image upload, product link, product name, product introduction, discount type, original price, sale price, promo code, start date, expiration date, additional details, custom and predefined labels, Submit and Cancel.
- **Which of these fields are required has not been confirmed** (see Outstanding).

### Status model (§22)
- Publication status: Draft, Pending review, Published, Rejected, Disabled.
- Verification status: Unverified, Verified, Failed, Expired (or derived expiry).
- The two are stored and handled separately.
- User feedback is never treated as independent checkout verification.

### SEO rules (§24)
- `?offer=` URLs canonicalize to the clean store URL and are excluded from sitemaps.
- Private, auth, admin, internal search, unpublished and filter-combination pages are not indexed. Access control is enforced on the server, not through robots.txt.
- Structured data must match visible content. No fictional Product markup on store pages.
- No promises of rich results or AI-platform inclusion.

### Security (§27)
- Redirect destinations always come from validated database records, never from query parameters.
- Upload type and size limits, rate limiting, NoSQL-injection protection, no stack traces or secrets in responses.

### Process (§31, §38)
- No production deployment, DNS change or paid service without approval.
- Phased delivery. At the end of each phase: lint, typecheck, tests and build, with results reported as they actually were.

---

## 2. Proposed (needs approval before it is final)

| Area | Proposal | Source |
|---|---|---|
| Market and language | United States, US English, USD | §3 |
| Branding | Colors, Inter, tagline "Every cent counts." | §6 |
| Homepage | 13-section order | §8 |
| Initial categories | Fashion, Electronics, Health & Beauty, Software, Home & Garden, Food & Drinks, Travel, Sports, Gifts, Education, Business Services (editable in admin) | §8 |
| URL list | Full public, community, account and admin route map | §9 |
| Store page | Sidebar contents and 21-part main layout | §10 |
| Reveal URL format | `?offer=UNIQUE_OFFER_ID` | §12 |
| Get Deal flow | Validate → log click → redirect. Competitor behavior not confirmed. | §13 |
| Coupon form extras | Merchant selection, description, minimum order, restrictions, products, evidence | §18 |
| Review form | Merchant, stars, title, description, optional evidence | §18 |
| Moderation workflow | 8-step queue | §18 |
| Community controls | Save, like/vote, comments, share | §8 |
| Helpful voting on reviews | "if approved" | §19 |
| Roles | Visitor, Registered user, Moderator, Editor, Administrator, Super administrator | §20 |
| Collections | Full list in §21 (refined in DATABASE_SCHEMA.md) | §21 |
| Success percentage | Successful eligible records ÷ completed eligible records, with sample size shown | §22 |
| Project structure | `src/` layout | §29 |
| Hosting | Hostinger, subject to compatibility | §31 |
| Testing tools | Playwright plus a unit/integration framework | §32 |

---

## 3. Outstanding decisions

The **Blocks** column shows the earliest phase that cannot be finished without the decision.

| # | Decision | Blocks | Notes |
|---|---|---|---|
| O-1 | ~~MongoDB for development~~ | — | **Resolved 2026-12-12:** MongoDB Atlas, database `worthacent_dev`. Tests use a separate `*_test` database. |
| O-2 | **Branding approval**: colors, Inter, tagline, logo | Phase 2 | **Resolved 2026-12-12 (D-029):** branding approved. The logo is a temporary wordmark until a professional logo exists. |
| O-3 | ~~Target market and currency~~ | — | **Resolved 2026-12-12:** US, USD, en-US, UTC storage. **Still open: O-3a** (below). |
| O-4 | ~~Authentication provider~~ | — | **Resolved 2026-12-16 (D-071):** Better Auth with its official MongoDB adapter; email and password with required email confirmation; social login deferred. |
| O-5 | ~~Guest submissions~~ | — | **Resolved 2026-12-16 (D-071):** guests browse and vote (votes resolved 2026-12-12); a confirmed account is required to submit coupons, deals and reviews and to save items. |
| O-6 | Email service | Before deployment | **Resolved in part 2026-12-16 (D-071):** Nodemailer over standard SMTP; development outbox only on loopback. **Still open:** the production SMTP provider, chosen before deployment. |
| O-7 | Image storage (logos, deal images, review evidence) | Phase 7/8 | Depends on whether the Hostinger plan has persistent disk. |
| O-8 | Hostinger plan type and specs (shared Node.js hosting, Cloud or VPS) | Phase 12. It also affects O-7 and scheduled jobs. | |
| O-9 | Affiliate networks and their link rules | Phase 4 (destination logic works without it), Phase 8 | |
| O-10 | Merchant and coupon data sources (manual entry, CSV, network feeds) | Phase 8 (import format) | No merchant or coupon data will be invented. Local development uses clearly labeled test fixtures that never reach production. |
| O-11 | ~~Verification thresholds~~ | — | **Resolved 2026-12-12:** 30 / 3 / 5, admin-editable (see §0). DATABASE_SCHEMA.md §Verification rules 1, 4 and 7 (trusted sources, conflict handling, votes kept separate) were part of the approved draft. |
| O-12 | Coupon health score: whether to have one, and its formula | Phase 9 (optional) | Not built without approval. |
| O-13 | ~~Community moderation rules~~ | — | **Resolved 2026-12-16 (D-071):** everything pending until approved, rejection needs a reason, one review per member per store with controlled editing, Hot and Editor's Pick staff-only, history and notifications for members. |
| O-14 | Required vs. optional fields on the hot-deal form | Phase 7. **Implemented 2026-12-16 with the Q-1 proposal (WorthEPenny's required fields; image deferred to O-7); owner confirmation of the field list still welcome.** | WEP's visual required markers are documented in COMPETITOR_ANALYSIS.md §5. Proposal is Q-1 there. |
| O-15 | Exact competitor interactions not yet tested | Phase 2–7 | 15 screenshots received 2026-12-12. Remaining gaps G-1 to G-14 and questions Q-1 to Q-10 are in COMPETITOR_ANALYSIS.md §9–10. |
| O-16 | Legal business information (entity name, address, contact) | Legal pages (any phase before launch) | |
| O-17 | **IP-derived identifiers for abuse prevention** (rate-limit keys for guest votes and submissions) | Phase 4 | **Resolved 2026-12-12:** session-based dedupe, no raw IP stored anywhere, 90-day configurable click retention, and a daily-rotating IP HMAC kept ≤24 h for rate limiting only (D-023). Applies to submissions as well when those endpoints are built. |
| O-18 | Consent management, which depends on the analytics and tracking chosen | Before launch | No third-party tracking is planned so far. Phase 4 adds one first-party functional cookie, `wac_sid`, set only on coupon feedback (D-063, D-064): it must be disclosed in the privacy policy, and its consent classification needs the owner's decision. |
| O-3a | **Display time zone** for dates such as "Expires Dec 31" and "Verified Dec 12". The server must render deterministically, so one zone is needed. | Phase 3/4 | **Resolved 2026-12-12:** America/New_York, configurable in `src/config/market.ts`, with relative timestamps (D-024). |
