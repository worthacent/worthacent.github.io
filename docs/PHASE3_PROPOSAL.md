# WorthACent — Phase 3 Proposal: Homepage

**Status: APPROVED 2026-12-12 with the owner's decisions in §A (D-044 to D-048). Implementation starts only after the Phase 2 completion gate: the owner's Node.js 24.24.0 results and the local Phase 2 checkpoint.**

## A. Owner decisions (these override the proposal text below where they differ)

| Item | Decision |
|---|---|
| P3-1 | Approved, extended: **CSV and JSON** import for stores, categories, coupons and deals, with dry-run by default, explicit confirmation, duplicate, required-field, URL and relationship validation, error reports, audit logs, no destructive overwrite by default, and blank CSV templates with documented columns. **Never** verification records or reviews (D-045) |
| P3-2 | Approved. Genuine information without links until pages exist; no broken links, fake destinations or nonfunctional buttons |
| P3-3 | Approved, **with the owner's defaults**: activity 1 event; stats only accurate nonzero metrics; popular stores 4; featured coupons 3; category stores 4 and ≥1 category; hottest picks 3; latest deals 3; guides 1 article; reviews 3; methodology after approval. Configurable later. No empty sections |
| P3-4 | Approved. Clearly distinguish approved coupon submissions, community feedback and confirmed successful verification |
| P3-5 | Approved. The draft text is **presented for approval** before publication |
| P3-6 | Approved. Explicitly approved sources, host allowlist, responsive sizes, alt text and fallbacks; no hotlinking without permission; no paid storage without approval |
| P3-7 | §8 order approved |
| Ranking | Pinned first; automatic by verification recency, eligibility, restrictions and value; no % vs $ comparison without a valid common basis; configurable and documented |
| Preview | **Development-only full homepage preview** (D-046) with every section, the production components, labeled synthetic fixtures kept outside MongoDB, original placeholder visuals, 404 in production; full-page desktop and mobile screenshots |
| Guides | Assigned to **Phase 8** (content management), SEO in Phase 10 (D-047). The homepage section is built now and hidden in production until ≥1 published article |
| SEO | Descriptive H1 about coupon codes and shopping deals; "Every cent counts." stays as supporting branding; noindex kept until launch (D-048) |
| End of Phase 3 | Deliver full-page desktop and mobile screenshots, functionality tests, accessibility results, Lighthouse results, database validation results and the full development report. Phase 4 needs approval |
Sources: MASTER_PROMPT §8 (homepage), §11 (coupon card), §12–13 (reveal, Get Deal), §22 (verification and live feed), §24 (SEO/AEO/GEO), §25 (performance); COMPETITOR_ANALYSIS §2, §7, §8, §12.6; decisions D-009, D-025, D-029 to D-043.

---

## 0. Summary

The homepage follows the §8 section order. It combines the **SimplyCodes search-first two-column hero and category tabs** with the **WorthEPenny brand cards, featured coupons, hottest picks, deal feed with sidebar and review carousel**. Everything is in the approved WorthACent design system (no redesign, D-043).

Every section is built from database records. **A section with no qualifying real data is not rendered** (or shows an honest empty state where noted). Nothing is invented: no counts, activity, testers, ratings or claims.

**Two facts shape this phase:**

1. **The database is empty.** A read-only count on 2026-12-12: `worthacent_dev` has 0 stores, 0 categories, 0 coupons, 0 deals, 0 reviews and 0 verification records. Built honestly, the production homepage would still show only the hero text until real records exist. The admin dashboard that creates records is Phase 8. **Decision P3-1** chooses how real data gets in sooner.
2. **Most homepage links lead to pages built later:** store pages (Phase 4), directory and search (Phase 5), deals (Phase 6), reviews and accounts (Phase 7). The hide-until-built rule (D-032) applies, so a card links only when its destination exists. **Decision P3-2** covers this.

---

## 1. Decisions needed before coding

| # | Question | Options | Recommendation |
|---|---|---|---|
| **P3-1** | How do real merchants, categories and coupons enter the database before the Phase 8 admin? | **A.** Wait for Phase 8; the homepage stays mostly hidden until then. **B.** In Phase 3, add a **validated command-line import** (`npm run data:import -- file.json`). You supply the real data; it is validated with the same Zod schemas and indexes, writes are recorded in `audit_logs`, and it is **dry-run by default**. **C.** Bring a minimal admin form forward (larger scope; needs auth, O-4). | **B.** Small, safe and reversible, and lets you review the real homepage. Data source and format remain your decision (O-10). |
| **P3-2** | Homepage cards whose destination page is not built yet | **A.** Render the card **without a link** until the route exists. **B.** Hide sections whose items cannot link anywhere. **C.** Build the homepage now and turn sections on as Phases 4–7 ship. | **A + C.** Cards are informative without a link; links switch on automatically when routes become available (one flag each). Show Code / Get Deal buttons appear only once Phase 4 delivers the reveal and click-out flow (below). |
| **P3-3** | Minimum data before a section appears | Fixed numbers or admin-configurable thresholds | **Configurable in `settings.homepage`** with these defaults: stats band ≥ 10 active stores; live activity ≥ 3 events in the last 30 days; Popular Stores ≥ 4 stores; Stores by Category ≥ 2 categories with ≥ 4 stores each; deal sections ≥ 4 deals; reviews ≥ 3 approved |
| **P3-4** | Wording of verification events in the hero activity panel | See §3.2. The wording must match the real source of each record | Approve the labels in §3.2 |
| **P3-5** | "How We Verify" text | Text describing only processes that exist (§8 S10) | I draft it from the implemented rules (D-016, D-017, the sources in §22). **You approve the final wording.** The section is hidden until then |
| **P3-6** | Deal product images (Hottest Picks, deal feed) | Image storage is open (O-7) | Until O-7 is decided, Hottest Picks shows only deals with an image URL on an **allowlisted HTTPS host you approve** (next/image `remotePatterns`). Otherwise the section stays hidden |
| **P3-7** | Section order | §8 order, or move "How We Verify" higher (as SC does) | Keep the §8 order |

---

## 2. Page structure

```
DESKTOP ≥1024px (1200px content width)              MOBILE <768px (single column)
┌─────────────────────────────────────────────┐     ┌──────────────────────┐
│ Header (Phase 2, unchanged)                 │     │ Header               │
├──────────────────────────┬──────────────────┤     ├──────────────────────┤
│ 2 HERO: H1, intro,       │ Recent           │     │ 2 Hero: H1, intro,   │
│   large search + Find    │ verification     │     │   search, popular    │
│   Codes, popular stores  │ activity (real)  │     │   stores             │
├──────────────────────────┴──────────────────┤     │   Activity (below,   │
│ 3 Statistics band (real counts only)        │     │   collapsed list)    │
├─────────────────────────────────────────────┤     │ 3 Stats: 2×2 tiles   │
│ 4 Popular verified stores: 4-col cards      │     │ 4 Stores: 2-col      │
├─────────────────────────────────────────────┤     │ 5 Best coupons:      │
│ 5 Today's best coupons: 3-col cards         │     │   1-col              │
├─────────────────────────────────────────────┤     │ 6 Category tabs:     │
│ 6 Stores by category: tabs + 4-col cards    │     │   scrollable tabs,   │
├─────────────────────────────────────────────┤     │   2-col cards        │
│ 7 Today's hottest picks: carousel           │     │ 7 Picks: swipe row   │
├──────────────────────────────┬──────────────┤     │ 8 Deal feed, then    │
│ 8 Latest deals feed (list)   │ Sidebar:     │     │   sidebar blocks     │
│                              │ featured     │     │ 9 Reviews: swipe row │
│                              │ stores,      │     │ 10 How we verify     │
│                              │ trending     │     │ 11 Guides            │
├──────────────────────────────┴──────────────┤     │ 12 A–Z tiles         │
│ 9 Community reviews: carousel               │     │ Footer               │
│ 10 How we verify (owner-approved text)      │     └──────────────────────┘
│ 11 Shopping guides (when articles exist)    │
│ 12 Browse stores A–Z                        │
├─────────────────────────────────────────────┤
│ Footer (Phase 2, unchanged)                 │
└─────────────────────────────────────────────┘
TABLET 768–1023px: hero stacks (activity below search); grids use 2–3 columns; feed sidebar moves below.
```

Section headings are `h2` with a "View all →" link only when the target page exists. There is one `h1`, in the hero. Section spacing uses the existing tokens (`py-10`/`py-12`, `max-w-site`); alternate bands use `bg-alt`.

---

## 3. Sections

For each section: **reference → layout → components → data → behavior → when shown → responsive → accessibility and SEO**.

### 3.1 Section 1: Global header
The Phase 2 header, unchanged. The header search turns on automatically once store pages exist (Phase 4).

### 3.2 Section 2: Search-first hero
- **Reference:** SC two-column hero [OBSERVED], in our light theme.
- **Left column:**
  - **H1** "Every cent counts." Alternative: "Coupon codes, checked and clearly labeled". You choose.
  - **Intro:** one sentence (the approved site description).
  - **Large search:** the Phase 2 `SearchCombobox` in a new `variant="hero"` (56px tall, same behavior), with a **Find Codes** button.
  - **"Popular stores:"** up to 8 store chips.
- **Right column, "Recent verification activity":** up to 6 events from real records, newest first. Each row shows the store logo and name, an event label, and a relative time (e.g. "2 hours ago") with the absolute time in `America/New_York` (D-024). "See all activity →" appears only when a feed page exists (later phase).

**Components (new):** `HeroSearch` (server wrapper plus the existing client combobox), `PopularStoreChips`, `ActivityPanel` (server), `RelativeTime` (client; renders the absolute time on the server and the relative label after hydration, so cached HTML never shows a stale "2 hours ago").

**Data:**
- **Popular chips:** published stores with `featuredOnHome = true`, ordered by `featuredOrder`. If there are none, the top stores by `stats.verifiedCoupons`, then `stats.lastVerifiedAt`. Index: `home_featured` and `category_listing` (existing).
- **Activity:** `coupon_verifications` sorted by `verifiedAt` desc (index `live_feed`), joined to `coupons` (status published) and `stores` (status published). Also recently approved coupons: `coupons` `{status: published, createdAt desc}` (**new index** `{status, createdAt: -1}`).
- **Never shown:** the code, any person's name, the voter, or votes as "verifications" (D-017; votes are feedback).
- **Event labels (P3-4)**, mapped from real fields only:
  - `source=admin, result=success` → "Checked by the WorthACent team: working"
  - `source=admin, result=failure` → "Checked by the WorthACent team: not working"
  - `source=merchant` → "Confirmed by the merchant"
  - `source=community_checkout` with `evidenceStatus=accepted` → "Shopper report with evidence: working / not working"
  - New coupon published → "New code added: not verified yet"
  - Records with `evidenceStatus` `pending` or `rejected` are **not shown**.

**Behavior:**
- **Find Codes:** if a suggestion is highlighted, opens that store. Otherwise goes to `/search/?q=` once the search page exists (Phase 5). Until then, Enter or Find Codes opens the top suggestion; with no suggestion it shows "No stores match".
- **Chips** link to store pages once Phase 4 ships (P3-2).

**When shown:**
- The left column always appears (search only when the store route exists).
- The activity panel needs ≥ 3 qualifying events in 30 days (P3-3). Otherwise the hero becomes a single centered column, with no "coming soon" text.

**Responsive:** two columns (7/5) from 1024px. Below that, stacked: search first, activity after, the list limited to 4 rows on mobile.

**Accessibility and SEO:**
- The activity list is a static `<ol>`, **not** a live region (no auto-updating stream; avoids distraction, WCAG 2.2.2).
- The H1 is the page's only H1. The hero text is the LCP candidate (no hero image, so LCP is fast).

### 3.3 Section 3: Website statistics
- **Reference:** SC stat chips [OBSERVED]. Only the metric types §8 lists.
- **Layout:** a band of up to 5 tiles (number plus label), `tabular` numerals. 5 columns on desktop, 2×2 or 3 on mobile.
- **Metrics (each shown only if it can be computed exactly):**

| Tile | Definition (exact) | Source / index |
|---|---|---|
| Stores with active codes | Published stores with `stats.activeCoupons ≥ 1` | `stores` `{status, stats.activeCoupons}` (**new index**) |
| Active coupons | Published, started, not expired | `coupons` `expiry_sweep` |
| Verified coupons | Active coupons whose display state is **Verified** under the current rules (D-016) | `coupons` `home_featured` |
| Verification checks (30 days) | `coupon_verifications` with `verifiedAt` in the last 30 days and evidence not pending or rejected | `live_feed` |
| Community contributions | **Approved** submissions (coupons, deals, reviews) | `submissions` `moderation_queue` |

- **Rules:**
  - Labels state the time window.
  - Numbers are exact (no "1K+" rounding until values exceed 10,000; then "10.2K" with the exact value in `title` and screen-reader text).
  - A tile with value 0 is hidden; the band is hidden below the P3-3 threshold.
  - "As of {date}" is shown under the band.
- **Caching:** computed by one aggregation per collection, cached 1 hour (`cacheLife("hours")`, tag `home-stats`).
- **Excluded:** cart tests, uses, savings amounts and success rates without a sample size (COMPETITOR_ANALYSIS §8).

### 3.4 Section 4: Popular verified stores
- **Reference:** WEP brand cards [OBSERVED] plus SC fields ("Best: 15% off").
- **Layout:** 8 cards in a 4-column grid (2 on mobile, 3 on tablet). "View all stores →" when `/stores/` exists.
- **Card (`StoreCard`, new, reused in §3.6 and §3.8):**
  - Logo: existing `MerchantLogo`, initials if there is no logo.
  - Name.
  - "**N codes** · **M verified**": shows "M verified" only if M ≥ 1.
  - "**Best:** 20% off": the label of the store's top-ranked **verified** offer (see the ranking in §3.5). Never computed across units.
  - "**Last verified** 3 days ago": only when `stats.lastVerifiedAt` exists.
  - **No tester names or avatars** (no real staff profiles exist; §8 of the analysis).
- **Data:**
  - Selection: stores with `featuredOnHome`, ordered by `featuredOrder`, then filled by `stats.verifiedCoupons` desc and `stats.lastVerifiedAt` desc.
  - Eligibility: published and ≥ 1 active coupon.
  - **New:** `recomputeStoreStats(db, storeId)` keeps `stats.activeCoupons`, `verifiedCoupons`, `activeDeals`, `lastVerifiedAt` and a new `stats.bestOffer {couponId, label}` correct. It is called by every coupon, deal and verification write, plus `npm run data:recompute-stats` for repair. The schema gains `bestOffer` (validator update; `db:check` verifies).
- **Behavior:** the whole card is one link (an `<a>` with an accessible name of the store name plus counts) once `/store/{slug}/` exists. Until then it is plain text (P3-2).
- **SEO:** `ItemList` JSON-LD of the listed stores (names and URLs) **only when the cards link to real store pages**.

### 3.5 Section 5: Today's best coupons
- **Reference:** WEP "Hand-Tested Codes That Work!" layout [OBSERVED], **without visible codes** (D-025, Q-3).
- **Layout:** 6 cards in 3 columns (1 on mobile, 2 on tablet). The first card may be the **pinned "Today's Best Offer"**, with a subtle amber `featured` frame and "Editor's pick" chip.
- **Card (`CouponCard`, compact homepage variant of §11):**
  - Merchant logo and name.
  - Discount headline ("20% OFF", "$15 OFF", "FREE SHIPPING"), from `discount`/`offerType`, never invented.
  - Title (≤100 characters).
  - `VerificationBadge` (Phase 2).
  - Key restriction line when present ("Min. spend $50", "New customers").
  - Expiry date when known.
  - **Show Code** (when the coupon has a code) or **Get Deal**.
- **Ranking (Q-5, configurable in `settings.homepage.bestCoupons`):**
  1. **Pinned** coupons, set by an admin; up to 1 in Phase 3 via the import tool or settings.
  2. **Eligible pool:** published, active, display state **Verified** (fresh per D-016), store published, `featured = true` preferred.
  3. **Scoring within the same unit only:** percent with percent, fixed with fixed (per currency). Free shipping, BOGO and similar form their own groups. Score = value rank within group × weight + recency of last successful verification × weight − restriction penalties (`minSpend`, `appliesTo=specific`, eligibility limits) × weight. Default weights are in settings.
  4. **Merge** groups **round-robin** (the best percent, best fixed, best other, …), so a percentage is never compared with a dollar amount.
  5. **At most 1 coupon per store** in the section.
- **Data:** `coupons` via `home_featured` (existing), limited to 50 candidates and then ranked in code. Codes are **projected out** (existing listing rule).
- **Behavior:** Show Code and Get Deal need the Phase 4 reveal (two-tab flow, D-009) and click-out route. **In Phase 3 the buttons are not rendered**; the card shows "View offer at {store}" only once the store page exists. Phase 4 adds the buttons. The card component and its props are built now and tested in the dev preview.
- **When shown:** ≥ 3 eligible coupons. "Verified" appears only per the approved rules.
- **SEO:** no `Offer` markup on the homepage (Offer markup belongs on store pages in Phase 4 where the full offer is shown).

### 3.6 Section 6: Stores by category
- **Reference:** SC category tabs with a 4-column store grid [OBSERVED].
- **Layout:** a tab bar of top-level categories (icons optional, from `categories.icon`), a 4-column `StoreCard` grid (8 cards), and "All {category} stores →" when the category page exists.
- **Categories:** top-level published categories, ordered by `order`, **editable by admin** (the §8 list is only the initial proposal, created by you via P3-1 import). The first tab is "Popular" (featured stores) only if that set qualifies.
- **Data:**
  - Per category: published stores with `categoryIds` containing it and `stats.activeCoupons ≥ 1`, sorted by `stats.activeCoupons` desc (existing index `category_listing`), limit 8.
  - Parent categories include their subcategories' stores (the IDs are resolved once and cached).
- **Behavior (APG tabs, manual activation):**
  - The first tab is **server-rendered**.
  - Choosing another tab fetches `GET /api/home/category-stores/?category={slug}` (new, cached, published data only, rate-limited like D-040) and replaces the cards. A loading skeleton keeps the height (no layout shift). The error state offers retry.
  - Arrow keys move between tabs, Enter or Space selects.
  - **Without JavaScript**, each tab is also a link to `/category/{slug}/` once that page exists.
- **When shown:** ≥ 2 categories with ≥ 4 qualifying stores each (P3-3). Empty categories are not shown as tabs.
- **Responsive:** tabs scroll horizontally with edge fade and arrow buttons on desktop; 2-column cards on mobile.

### 3.7 Section 7: Today's hottest picks
- **Reference:** WEP carousel [OBSERVED]. §8 requires product cards (WEP shows promo banners).
- **Layout:** a horizontal row of `DealCard`s, 4 visible on desktop, scroll-snap with prev/next buttons, 1.2 visible on mobile (swipe). No autoplay.
- **Card:**
  - Product image (next/image, lazy, fixed aspect ratio).
  - Merchant name.
  - Deal title.
  - **Current price**, original price struck through **if known**, and "−NN%" **only when computed** from both prices (existing `computeDiscountPercent`).
  - "Get Deal" (Phase 4/6 click-out; until then not rendered, per P3-2).
  - Labels ("Hot", "Editor's pick") only when set by staff (Q-1).
- **Data:** `deals` with `{status: published, featured: true}`, active, newest first (index `featured_latest`), limit 12. Requires `images[0]` (P3-6).
- **Accessibility:** a `region` with label; prev/next are real buttons with labels, disabled at the ends; cards stay in normal tab order; carousel controls are not announced as slides.
- **When shown:** ≥ 4 qualifying deals.

### 3.8 Section 8: Latest shopping deals (two columns)
- **Reference:** WEP deal list with a "Top Clicks" sidebar [OBSERVED].
- **Main column:**
  - 10 newest published deals as `DealRow`: thumbnail, merchant, title, price / original / computed %, "Posted {relative time}", Get Deal (when available).
  - "View more deals →" when `/deals/` exists (Phase 6).
- **Community controls (save, like, comment, share):** **not built in Phase 3**. They are proposed features (§8) that need accounts (Phase 7) and deal pages (Phase 6). Space is not reserved.
- **Sidebar:**
  - "Featured merchants": up to 5 compact store rows from `featuredOnHome`.
  - "Trending deals": the deals with the most `deal_out` click events in 7 days. **Shown only once click-out exists (Phase 4/6) and ≥ 5 deals have clicks**; the label says "Most clicked this week" (clicks, not uses).
  - "Popular guides": only when articles exist (§3.11).
- **Data:** `deals` `latest` index (existing); `click_events` `deal_clicks` index; `stores` `home_featured`.
- **When shown:** the main column needs ≥ 4 deals; each sidebar block has its own rule. If the sidebar is empty, the feed takes the full width.
- **Responsive:** the sidebar moves below the feed under 1024px.

### 3.9 Section 9: Community reviews
- **Reference:** WEP "Top Reviews" carousel [OBSERVED].
- **Card:** merchant name and logo, reviewer **display name**, star rating (1–5, shown as stars plus "4 out of 5" text), excerpt (≤180 characters, cut at a word), publication date, "Read full review →" (when review pages exist, Phase 7).
- **Data:** `reviews` with `status: approved`, newest first (**new index** `{status, createdAt: -1}`), joined to the store (published) and user display name (Phase 7 users), limit 10.
- **When shown:** ≥ 3 approved reviews. Reviews arrive with Phase 7, so **this section stays hidden until then**. It is built and tested in Phase 3 with test fixtures only.
- **SEO:** no `Review`/`AggregateRating` markup on the homepage (store-level ratings belong on store pages, when eligible).

### 3.10 Section 10: How we verify coupons
- **Reference:** SC comparison block as a layout idea only. **None of its claims are reused.**
- **Layout:** a short heading, 3–4 steps with icons, and a "Read our verification methodology →" link once `/how-we-verify/` exists.
- **Content (draft, P3-5):** only what exists:
  - Each coupon shows its verification status.
  - A coupon is marked Verified only after a successful check from a trusted source (team check, merchant confirmation, or shopper report with accepted evidence).
  - Verification expires after 30 days.
  - Shopper votes are shown as feedback and never mark a code verified on their own.
  - Failed reports trigger a recheck.
- **No claims** of automated cart testing, hand-testing volumes or checkout testing (§8 S10, §34).
- **When shown:** after you approve the wording.

### 3.11 Section 11: Shopping guides and research
- The `articles` and `authors` collections were deferred (D-021) and have no phase yet.
- **Proposal:** build nothing in Phase 3 except the slot. The section stays hidden until an articles phase is approved. **No placeholder articles.**

### 3.12 Section 12: Browse stores A–Z
- **Reference:** SC A–Z tiles [OBSERVED].
- **Layout:** the same 27 tiles as the footer (A–Z plus "#"), 44px targets, linking to `/stores/{letter}/`.
- **When shown:** when the letter pages exist (Phase 5). Until then hidden, like the footer row.
- **Duplication:** the footer already has the same row. When both are visible, the homepage section uses a heading "Browse stores A–Z" and the footer row remains (as on SC). Optional: hide the footer row on the homepage only (your choice, low priority).

### 3.13 Section 13: Footer
The Phase 2 footer, unchanged.

---

## 4. Data layer changes

| Change | Why |
|---|---|
| `settings.homepage` document (Zod-validated): thresholds (P3-3), pinned offer ID, ranking weights, featured-store override list, category tab order override, section on/off switches | Admin-configurable rules (§8 S5, Q-5); edited by the import tool now and the admin UI in Phase 8 |
| `stores.stats.bestOffer {couponId, label}` and `recomputeStoreStats()` | Store cards need correct counts and best offer without per-request aggregation |
| New indexes: `coupons {status, createdAt:-1}`, `reviews {status, createdAt:-1}`, `stores {status, "stats.activeCoupons":-1}` | Activity, reviews and stats queries without collection scans. Added via `db:init` (non-destructive; existing data untouched) |
| `src/features/home/queries.ts` | One function per section, each with a hard `limit`, published-only filters and projections that **exclude codes** |
| `src/features/home/ranking.ts` | Pure, unit-tested ranking for §3.5 |
| `GET /api/home/category-stores/` | Category tabs; same safety model as D-040 |
| `npm run data:import` (if P3-1 B) | Validated, dry-run by default, `--apply` to write, refuses the `_test` and production databases unless explicitly named, audit-logged. **No sample data is ever imported by the tool's own fixtures** |

No existing collection loses fields, and no destructive operation runs against any database.

---

## 5. Rendering, caching and freshness

- The page is a **Server Component**. Each section is an async server component wrapped in `<Suspense>` with a skeleton fallback of the same height (CLS 0).
- **Section queries use `'use cache'`** with:
  - `cacheLife("minutes")` for activity and latest deals
  - `cacheLife("hours")` for stats, stores, coupons and categories
  - `cacheTag` per entity (`home`, `stores`, `coupons`, `deals`, `reviews`, `settings-home`)
- The import tool and (later) admin writes call `updateTag`/`revalidateTag` (D-019), so changes appear without a rebuild.
- **Times:** cached HTML contains only absolute ISO times. Relative labels ("2 hours ago") are computed on the client (`RelativeTime`), so a cached page is never wrong.
- **Client JavaScript is limited to:** the search combobox (existing), category tabs, carousel buttons and relative time. Everything else is server HTML.

## 6. SEO, AEO and GEO (homepage)

- **Title:** "WorthACent: Coupon Codes & Deals with Verification Status" (≤60 characters; final wording yours). **Description:** from the approved site description (≤155 characters).
- **Canonical:** `/`. Open Graph and Twitter card with a static, original image (the logo mark on brand green; no stock or competitor imagery).
- **JSON-LD:**
  - `Organization`: name, url, logo. Legal fields only after O-16.
  - `WebSite`: `potentialAction` SearchAction **only once `/search/` exists**.
  - `ItemList` for linked store cards only.
  - No `Product`, `Offer`, `Review` or `AggregateRating` on the homepage.
- **Headings:** one H1 (hero), an H2 per section, H3 for card titles where they are headings. Crawlable `<a href>` links (no JS-only navigation).
- **Indexing:** the homepage stays **noindex** while `SITE.indexable` is false (D-036). Switching it on is a launch decision, not part of Phase 3.
- **Not in Phase 3:** `robots.txt` and the XML sitemap (Phase 10). They are noted here so they aren't forgotten.

## 7. Performance and accessibility targets

- **LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1** (§25).
  - Measured with the Playwright method (mobile throttling) on every run.
  - **Repeated with manual Lighthouse in DevTools after Phase 3 (D-043)**, with representative real data if P3-1 B is approved, and also empty.
- Images: next/image with fixed dimensions, lazy below the fold, AVIF/WebP. No image in the hero.
- JavaScript budget: homepage-specific client JS ≤ 30 KB gzipped beyond the Phase 2 baseline.
- WCAG 2.2 AA: axe 0 violations at 320–1440px for every section state (data, empty, loading, error); keyboard-operable tabs and carousels; 44px targets on mobile; reduced motion respected (no smooth-scroll animation when it is set).

## 8. Testing plan

| Level | What |
|---|---|
| Unit | Ranking (pinned first, round-robin across units, one per store, restriction penalties, never compares % with $), stats definitions, label mapping for activity events, threshold logic, excerpt cutting |
| Integration (`*_test` DB, labeled fixtures) | Every section query: published-only, expired excluded, pending or rejected evidence excluded, **no `code` field in any result**, limits enforced, indexes used (`explain` check for the main queries), `recomputeStoreStats` correctness, the category API (validation, rate limit, no-store) |
| Component | Each section's data / empty / hidden states, tabs keyboard behavior, carousel buttons, RelativeTime |
| Playwright (dev) | A **dev-only homepage preview** (`/dev/home/`, `page.dev.tsx` like D-035) rendering every section with labeled sample data ("A-Sample Store 1"), at 320/390/768/1024/1440: overflow, targets, axe, keyboard, screenshots |
| Playwright (prod) | Production homepage with the real (currently empty) database: only qualifying sections render, no links to unbuilt pages, axe, performance; `/dev/home/` returns 404 |
| Data import (if approved) | Dry run makes no writes; invalid rows rejected with reasons; duplicates detected; audit log written; refuses an unexpected database |

Sample data stays inside `src/app/dev/` and test fixtures inside the `*_test` database. Neither reaches development or production data.

## 9. Out of scope for Phase 3 (and where it goes)

- Show Code / Get Deal behavior and click tracking: **Phase 4**.
- Search results page and A–Z pages: **Phase 5**.
- Deal pages, deal community controls: **Phase 6–7**.
- Reviews, accounts, saved items: **Phase 7**.
- Admin UI for homepage settings: **Phase 8**.
- Historical charts, "best time to buy" (Q-9): **Phase 9**, with sufficient data.
- Articles and guides: phase to be decided.
- Browser extension promo (SC): not planned (§34).

## 10. Deliverables checklist (after approval)

1. [ ] Settings schema, indexes, `recomputeStoreStats`, home queries and ranking, with unit and integration tests
2. [ ] Import tool (if P3-1 B)
3. [ ] Hero with search variant, popular chips and activity panel
4. [ ] Stats band
5. [ ] StoreCard and Popular Stores
6. [ ] CouponCard (homepage variant) and Today's Best Coupons
7. [ ] Category tabs, API and cards
8. [ ] DealCard / DealRow, Hottest Picks carousel and Latest Deals with sidebar
9. [ ] Reviews carousel (hidden until Phase 7 data)
10. [ ] How We Verify (after P3-5 text approval)
11. [ ] A–Z section (route-gated)
12. [ ] Metadata and JSON-LD
13. [ ] Dev preview `/dev/home/` and all tests (lint, typecheck, unit, component, integration, build, Playwright, axe, performance)
14. [ ] Screenshots (dev preview at all widths and the real production homepage), testing report, docs (DECISIONS, DESIGN_SYSTEM, DATABASE_SCHEMA, DEVELOPMENT_PROGRESS)
15. [ ] Manual Lighthouse by the owner after Phase 3 (D-043)
