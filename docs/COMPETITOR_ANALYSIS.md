# WorthACent — Competitor Visual Analysis

**Sources:** 49 screenshots and one written manual test of WorthEPenny (WEP) and SimplyCodes (SC), supplied by the owner on 2026-12-12: batch 1 (S1–S15, §1–§8) and batch 2 (M1–M19 mobile, D20–D26 desktop, §12), and batch 3 (D27, D33, D34, plus the owner's G-15 manual test, §13).
**Scope:** visual reference only. WorthACent keeps its own brand, its light theme and clean subdirectory URLs (MASTER_PROMPT §4, §6). No competitor code, copy, logos, illustrations or assets will be reused.
**Not modifying:** `MASTER_PROMPT.md`.

## Evidence labels

| Label | Meaning |
|---|---|
| **[OBSERVED]** | Visible in a supplied screenshot. Shows appearance and content only, not behavior. |
| **[CONFIRMED]** | Behavior the owner tested by hand and stated in MASTER_PROMPT (§12 reveal flow and manual copy, §18 Submit+ menu). |
| **[UNVERIFIED]** | Implied by a screenshot but not shown working, or not shown at all. Must not be copied as if it were known behavior. |

Colors below are **approximate values estimated by eye from screenshots**, not sampled from CSS. Fonts are described by style only; no typeface has been identified.

## Screenshot inventory

| # | Site | Content | Legibility |
|---|---|---|---|
| S1 | WEP | Submit a Coupon page, desktop, full page with footer | Clear |
| S2 | WEP | Submit a Hot Deal page, desktop, full page with extension bar and footer | Clear (small labels readable) |
| S3 | WEP | Submit + dropdown, open (zoomed) | Clear |
| S4 | SC | Footer crop: Browse Stores A–Z, parent-company bar, disclosure | Clear |
| S5 | SC | Homepage, full page | Structure clear, small text partly legible |
| S6 | WEP | Homepage, lower half: deal feed, Top Reviews, Shopping Guides, Top Stores, footer | Structure clear, small text partly legible |
| S7 | WEP | Homepage, upper half: extension bar, hero, brand cards, featured codes, Hottest Picks, deal feed, Top Clicks | Structure clear, small text partly legible |
| S8 | SC | Store page (Vistaprint), bottom: leaderboard, FAQ, footer | Clear |
| S9 | SC | Store page, middle: briefing, expert guide, stats tiles, policies, reviews | Clear |
| S10 | SC | Store page, middle: monthly chart, community hacks, competitor discounts, "locate promo box", veteran discount | Clear |
| S11 | SC | Store page, top: breadcrumb, sidebar, H1, tabs, coupon cards, deals, verification dashboard | Structure clear, small text partly legible |
| S12 | WEP | Store page (Omnisend), bottom: "All you need to know" and footer | Clear |
| S13 | WEP | Store page (Omnisend), full: sidebar, offers, activity, FAQ | Structure clear, small text partly legible |
| S14 | SC | Coupon reveal modal (Vistaprint) after Copy was clicked | Clear |
| S15 | WEP | Coupon reveal modal (Omnisend) | Clear, but the lower edge may be cropped (see Gaps) |

The vertical order of SC store-page sections across S11 → S10 → S9 → S8 is **inferred**, not confirmed. S9 ends and S8 begins with "Show more reviews", which suggests those two connect. Whether S10 directly follows S11 is unknown.

---

## 1. Global header

### WEP (S1, S2, S3, S7, S13) [OBSERVED]
- Order, left to right: script-style red wordmark with the sub-line "Hand-Tested Codes" → **Stores**, **Categories**, **🎁 Holidays** (gift icon) → wide gray rounded search field "Search products and brands..." with a magnifier icon → avatar and **Account** → red filled **Submit +** button.
- White header bar with a thin bottom border or shadow. Page background below is light gray.
- An optional promotional bar sits above the header (S2, S7): "Install WorthEPenny to earn $3 bonus and automatically apply coupons at checkout", with an **Install Now** pill. It is absent on S1 and S13.
- **Submit + dropdown (S3):** white panel with a soft shadow, anchored under the button, with three rows of icon and label: *Add a Hot Deal* (ticket-with-star icon), *Write a Review* (pencil), *Submit a Coupon* (tag with "+"). [CONFIRMED in §18 that these three options exist.]
- [UNVERIFIED] Stores, Categories, Holidays and Account dropdown contents and behavior (hover vs. click, mega-menu vs. list). None are shown open.

### SC (S5) [OBSERVED]
- Logo badge → Stores, **Categories ▾**, Black Friday, How We Verify, Research → search "Search any store (e.g. nike.com)" → "● Live · 20.2K checks a day ▾" pill → green **Add to Chrome** button.
- Dark theme, compact header.
- [UNVERIFIED] Contents of the Categories ▾ menu and the Live pill dropdown.

### WorthACent implications
- Follow WEP's structure, which §7 requires: Stores, Categories, Deals, Holidays, search, Account or Sign In, Submit +. §7 adds **Deals**, which WEP's header does not show.
- SC's "Search any store (e.g. nike.com)" placeholder suggests searching by domain, which §14 already requires. An original placeholder will be written.
- **Excluded:** the extension promo bar and Add to Chrome (§7, §8 S13: no extension exists), and the "Live · N checks a day" pill unless real verification volume exists (§22).

---

## 2. Homepage

### WEP (S7 top → S6 bottom) [OBSERVED]
1. **Hero carousel** (light lavender panel): headline "We Hand Test 1,000+ Codes Every Day To Ensure They Always Work" with the number in red, a short paragraph, a row of round expert avatars, a "Meet our savings experts >" link, a magnifier-on-coupons illustration, and carousel dots.
2. **"Explore Hand-Tested Codes for Your Favorite Brands"**: 7 brand cards. Each has a circular logo on a pastel tile, a "N Codes Verified" badge, the tester's avatar and name, and "Tested N hours ago".
3. **"Hand-Tested Codes That Work!"**: 3 large colorful image cards with a merchant logo, the offer title, a **VERIFIED** badge and a visible **code chip** (the code is shown on the card itself).
4. **"Today's Hottest Picks"** (lavender band): carousel of 5 promo-image cards with title and red discount text ("60% Sale", "Up to 20% Off"), plus prev/next arrows.
5. **"Deals That Make Every Penny Count"** with "View More >". A main-column list sits beside a **"Top Clicks"** right sidebar of article cards (image with overlaid title, author avatar, date).
   - Deal row: square product thumbnail | store chip | optional "Posted N months ago" | title | red price, struck-through original price and red **-NN%** badge, **or** red discount text with "with code XXXX" | heart, comment and share icons with counts | red **Get Deal** button. Some rows have a small flame "hot" marker at top-left.
6. **"Top Reviews"** (pale pink band): carousel of review cards with stars and score, store logo, title, quoted excerpt, reviewer avatar, name and date, arrows and dot pagination.
7. **"Our Latest Shopping Guides & Reviews"**: 4 article cards with image, colored category label ("Shopping Guide" / "Brand Review"), title, author avatar, name and date. A brand-review card shows stars "4.9 / 211 Reviews".
8. **"Top Stores of the Month"**: plain text-link grid, 6 columns.
9. Footer, then a round back-to-top button.

### SC (S5) [OBSERVED]
1. **Search-first hero, two columns.** Left: eyebrow "THE CODE VERIFICATION SERVICE", large H1 "Codes that actually work.", paragraph, search field with green **Find Verified Codes** button, "Verified right now:" row of 6 store logo tiles with counts, then stat chips (active-code stores, stores monitored, monthly cart tests, "$0 paid code placement", confirmed checks in feed). Right: **"LIVE CHECKOUT RECEIPTS"** panel listing store · event ("Code confirmed working · contributor cart check", "New code submitted · waiting on its first cart check") · timestamp in PT, with "Expand stream →" and "Full stream →".
2. **"Tired of promo codes that fail at checkout?"**: two-card comparison, "most coupon sites" (red ✗ list) vs. "the SimplyCodes standard" (green ✓ list), and a link "How our verification works →".
3. **"N stores have active verified codes right now"**: icon category tabs (Popular active, Software, Shopping, Beauty, …), a 4-column store-card grid, and a second row of category chips below. Store card: logo, name, "Category · domain", green "N verified" badge, "Best: 15% off". "Browse all stores A-Z →".
4. Browser-extension promo with a mock checkout widget.
5. **"What our code tests show"** (Research): 3 cards (Research Hub study, live data, "Anatomy of a Verdict") with buttons.
6. Footer (see §6 below).

### WorthACent implications (mapped to MASTER_PROMPT §8)
| §8 section | Reference pattern to adapt | Notes |
|---|---|---|
| 2 Hero | SC two-column search hero | The right column shows **real** verification events only. Hide it or show an empty state when there is no data (§8). No avatars of "experts" unless real authors exist (§10, §24 GEO). |
| 3 Stats | SC stat chips | Only DB-computed counts (§8 S3). No "monthly cart tests" unless cart testing exists. |
| 4 Popular stores | WEP brand cards (logo tile, verified count, last tested) combined with SC fields (best discount) | "Tested by {name} N hours ago" only with a real verification record and a real person (§22). |
| 5 Today's best coupons | WEP "Hand-Tested Codes That Work!" layout | See the **code exposure** decision below. "VERIFIED" badge only per the approved rules. |
| 6 Stores by category | SC tabs and 4-column grid | Categories come from the DB (§16). The tabs must filter correctly (§8). |
| 7 Hottest picks | WEP carousel | §8 requires product image, merchant, price, original price and computed % only. WEP cards here show promo banners, not products. |
| 8 Latest deals | WEP list with right sidebar | Like/comment/share are **proposed** (§8). WEP's counts are [OBSERVED]; how they work is [UNVERIFIED]. |
| 9 Reviews | WEP review carousel | Approved, genuine reviews only (§19). |
| 10 How we verify | SC comparison block, as a layout idea only | Claims must match WorthACent's actual process (§8 S10). SC's claims ("607K+ cart tests") must not be paraphrased. |
| 11 Guides | WEP article cards / SC research cards | Only published articles. Hide the section when there are none. |
| 12 A–Z | SC tile grid (S4) | Links to `/stores/a/` … `/stores/0-9/`. |

---

## 3. Store (merchant) page

### WEP (S13, S12) [OBSERVED]
**Left sidebar (top → bottom):**
- Logo tile, stars "Rating: 4.5 - 130 Reviews", red **"Activate 10.0% Cash Back"** button
- Nav list: "Omnisend Reviews" / "Coupons & Promo Codes" (active, red left border)
- Filters: **Coupon Type** (Coupon Codes, Online Sales) and **Discount Type** (% Off, $ Off) checkboxes
- **Analyst card:** avatar, name, title "Senior Operations Analyst", red "updated … codes 1 month ago", bio paragraph, "View Bio"
- Charity promo banner ("Shop for Good")
- Stats list: "Last Updated: 12/12/2026" · "17 Offers Available" · "16 Coupons Verified" · "397 People Used Today"
- "Today's … Top Offers" bullet links
- Summary table: Total Offers / Coupon Codes / Online Sales / Best Discount
- "Popular Brands": logo, name, stars, "Rating: x - N Reviews"
- "All you need to know about Omnisend" long text: founding year, slogan, social links, CEO, office location, industry, employee count, annual profit, coupon statistics (S12)

**Main column:**
- H1 "Omnisend Discount Codes & Promo Codes Dec 2026", sub-line "Save now with 17 active … coupons & promo codes!", and a charity promo at top-right
- **"TODAY'S BEST OFFER"** card in a purple frame with a header bar showing the date
- **Coupon card:** large red stacked discount ("50% / OFF") in a left column | type label **CODE** or **SALE**, "✓ Verified", optional "99% Success", optional "★ Staff Pick" | title | "Last Used: 1w ago" | button on the right: **Show Code** (red, or purple on the best offer) with a **peeled-corner** graphic, or **Get Deal** for SALE | footer row of small avatars and "Used N Times ▾"
- "View More Offers" button
- **"Live … Coupon Activity"** table: relative time | "user_xxxx used **CODE** successfully" / "confirmed **CODE** still works" / "added **CODE** for …". The codes appear as red underlined text.
- FAQ: 4 questions with answers expanded, red Q icons
- Gray "advertisement" labels in several spots

### SC (S11, S10, S9, S8) [OBSERVED]
**Top (S11):**
- Thin affiliate notice bar at the very top: "SimplyCodes may earn commission on purchases. Learn more"
- **Breadcrumb:** Shop / Software Tools / Business Solutions / Vistaprint (category hierarchy)
- **Left sidebar card:** logo, name, stars "(5 ratings)", "Savings Intelligence" summary paragraph, "Top Savings Hacks" list, "Similar Deals" links with discounts. Below the card: "↗ Shop at Vistaprint" link.
- **H1** "Vistaprint Promo Codes & Coupons December 2026", then a one-line summary: "Top Verified Code: … · 720 codes on file · 20 Verified Codes"
- **Section tabs:** Top codes · Best deals · Activity · Saving hacks · FAQ
- H2 "Today's Vistaprint promo codes & verification report", plus an info banner: "We're tracking 20 verified codes … out of 720 codes on file. Try verified codes first."
- **Coupon card:** green "Top pick" tag on the first card | small logo | "$100 off" heading | chips **CODE**, "✓ Verified" (green), "Storewide" (outlined) | title | meta row "Last used: 19h ago · Uses today: 22 · Health: 75%" | full-width expand bar "See 10 code verifications ▾" with avatars, or "Show details ▾" | green **Show Code** button at right
- "Show 4 more"
- **"More Vistaprint deals"** (no code): heading, tag (e.g. "% Clearance", "Newsletter Offer", "Free Shipping"), description, "Used 1 year ago", green **Get deal**
- **"… code verifications"**: "Code activity 233 — code verifications & uses this week", a daily line chart with a dashed projected segment, then a "Live feed" of avatar, user, time and "reported as working successfully" with a screenshot thumbnail, and "Show 2 more"

**Middle (S10, S9):**
- "When's the best time to buy …?": monthly bar chart of codes per month with an average line and the current month highlighted
- App promo
- "Savings hacks from the community": Pro Tip card (user, quoted tip, Get Deal, thumbs, comment count)
- "Today's … competitor discounts": 3×3 grid of related-store cards (logo, offer title, store name, green Get deal, "Show more ▾")
- "Locate the promo code box at …": screenshots of the merchant's own checkout
- "20% Off veteran discount": special-discounts block with a card
- "…: A Shopper's Intelligence Briefing": logo, rating, domain, and a collapsible analysis ("Today's Savings Analysis", "Key Shopper Policies", Show more)
- "Expert Guide to Saving at …": long-form text with an H3
- "About … coupons today": 4 stat tiles (deals available today, biggest discount, code uses, extension CTA)
- "Shopping & discount policies": 2-column tiles with icons (free shipping, international shipping, payment options with ✓ PayPal ✓ Apple Pay, coupons via email, clearance, military discounts)
- "Customer reviews": average stars "4.6 stars (5 ratings)", a "Share your experience" card with empty stars, then review items (avatar, username, stars, "3 years ago", generated sentence "On {date}, {user} shared a 5-star review …", text, 👍/👎 counts) and "Show more reviews"

**Bottom (S8):**
- "Savings leaderboard": contributors ranked by $ saved, with level badges, beside a "contribute and unlock rewards" app promo
- **FAQ accordion:** 8 collapsed questions with chevrons
- Footer

**Inconsistency observed:** the SC sidebar shows "★★★★★ (1 ratings)" (S9 header) or "(5 ratings)" (S11), while the reviews section shows "4.6 stars (5 ratings)". WorthACent must compute a rating once and display that one value everywhere.

### WorthACent implications (mapped to MASTER_PROMPT §10)
- **Layout:** left sidebar with main column, as both sites do. Use the WEP sidebar order (rating → visit store → coupons/reviews nav → type filters → analyst → updated / offers / verified / best discount → top offers → related merchants → description), which matches §10's list. Add SC's breadcrumb, summary line under the H1 (the "direct answer", §10.3) and section tabs (§10.4).
- **Coupon card (§11):** WEP's large left-column discount (§11 says "similar to WorthEPenny's coupon cards"). Status chips styled like SC (CODE/SALE, Verified, Storewide or specific, Staff Pick). The meta row uses only fields WorthACent actually records:
  - "Last verified {date}" from `coupon_verifications`
  - Community feedback as "N said it worked / M said it didn't" from `coupon_votes`, **never "Uses today" or "Used N times"**, because WorthACent records clicks and votes, not redemptions (§12, approved Phase 1 rule)
  - Success % only with ≥5 eligible records, shown with the sample size
  - **No "Health %"** without an approved formula (O-12)
- **Expandable verification history** (§11): patterned on SC's "See N code verifications ▾". The expanded content is [UNVERIFIED] (not shown).
- **Excluded:**
  - Cash Back button (§34)
  - Charity and Scholarship promos (not in requirements)
  - "advertisement" slots (§34)
  - Contributor leaderboard (§34)
  - Extension/app promos (§7)
  - Third-party company facts (CEO, revenue, employee count) unless sourced. §10 lists "merchant shopping information" and §24 GEO requires trustworthy references, so unsourced numbers like S12's would violate §2.
- **Code exposure in activity feeds:** WEP's activity table prints codes in plain text. Whether WorthACent's activity feed (§10.11, §22) shows codes was Q-7. **Resolved 2026-12-12 (D-025): no codes in feeds.** The event links to the coupon's reveal flow instead.
- **Affiliate disclosure placement:** SC puts a disclosure bar at the top of the store page. WEP puts it in the footer only. Recommendation: top-of-page notice on store and deal pages, plus the footer line (§24 GEO, §28).

---

## 4. Coupon reveal modal

### SC (S14) [OBSERVED]
Dark rounded modal with a dimmed blurred page behind it, from top to bottom:
- Close ✕ at top-right
- Circular merchant logo
- Bold discount heading "$100 off"
- Coupon title
- **Tooltip "Copied to your clipboard!"** above a pill containing a tag icon, the code in green, and a **Copy** button
- Orange "⚠ Code restrictions" panel: "stackability · membership level · customer type"
- "Did this code work?" with **No** (red thumbs-down) and **Yes** (green thumbs-up)
- Full-width green **"Shop at Vistaprint"**

The tooltip state shows a screenshot taken *after* Copy was clicked, which is consistent with §12 [CONFIRMED]: copy happens only on an explicit Copy click.

### WEP (S15) [OBSERVED]
White modal over a gray overlay: close ✕, square merchant logo, offer title as the heading, and a bordered box containing the code "SMART" with an outlined **Copy** button. No restrictions, feedback or shop button are visible. [UNVERIFIED] whether the modal continues below the visible edge.

### Two-tab flow [CONFIRMED in §12]
Show Code redirects the original tab to the merchant and opens a new tab with the modal. The screenshots show only the modal state, which is consistent with this.

### WorthACent implications
§12 already specifies a combination of the two. Content order adapted from SC on a **light** surface:
1. Logo
2. Discount heading
3. Title
4. Code box with Copy, and a "Code copied to clipboard." confirmation
5. Restrictions, minimum order, products, eligibility, expiry and stacking (shown only when known)
6. "Did this code work?" Yes/No
7. Shop at {Store}
8. Close

The modal must be accessible (§12): focus trap, Esc to close, labelled dialog.

---

## 5. Submission forms

### Submit a Coupon, WEP (S1) [OBSERVED]
Page title "Submit a Coupon" above a white card on a gray background:

| Field | Required marker | Control | Placeholder |
|---|---|---|---|
| Offer Link | * | text input | "http://www.business.com/coupon..." |
| Code | — | text input | "Please enter your code..." |
| Discount Type | * | select with red chevron add-on | "Choose a discount type..." |
| Coupon Title | * | textarea with **0/100** counter | "Write a brief descriptive title for your coupon..." |
| Expiration Date | — | date input with red calendar add-on | "MM/DD/YYYY" |

Then a divider, the disclaimer "Please only submit publicly available coupon codes and not private or internal company codes. When in doubt, please obtain permission from the merchant first.", a red filled **Submit** button and an outlined **Cancel** button.
This matches MASTER_PROMPT §18 exactly. ✔

### Submit a Hot Deal, WEP (S2) [OBSERVED]
**"The Essentials":**

| Field | Required marker |
|---|---|
| Title of Your Deal | * |
| Reasons to Recommend (textarea) | * |
| Product Image (dashed drop area with "Upload an image" button) | * |
| Link | * |
| Product Name ("Less than 100 characters...") | * |
| Product Introduction | * |

**"The Details":**

| Field | Required marker |
|---|---|
| Discount Type (select) | * |
| Original Price (0.00 with red $ add-on) | — |
| Sale Price (0.00 with $) | * |
| Promo Code | — |
| Deal Starts / Deal Expires (MM/DD/YYYY with calendar add-on, side by side) | — |
| More Details (input with red "+" add-on, e.g. "Free shipping on orders over $250") | — |
| Labels (toggle chips): + Hot, + New Added, + Free Shipping, + Today's Lowest Price, + Today's Best Deal, + Best Discount, + Editor's Pick, plus a red-outlined "Add a new label..." | * |

Then **Submit** and **Cancel**.

**Relevance to open decision O-14** (required vs. optional fields): the asterisks show WEP's *visual* required markers. Whether its server enforces them is [UNVERIFIED]. **Proposal for owner approval:** adopt the same required set, with one change. The "Editor's Pick" and "Hot" labels should be assignable only by staff, because §11 says Staff Pick is "manually assigned", so community submitters cannot self-award it.

### Write a Review [UNVERIFIED]
Only the menu entry is shown (S3). The form remains unseen, as §18 already notes.

### Shared form styling [OBSERVED]
- Label above each field, with an asterisk for required fields
- 1px light-gray borders, small radius
- Colored add-on buttons for select, calendar and currency
- Character counter under textareas
- Red primary and outlined secondary buttons
- One white card per form, with section headings and dividers

---

## 6. Footers

### WEP (S1, S2, S6, S12) [OBSERVED]
Light-gray band with:
- Logo
- Social icons (X, LinkedIn, Reddit)
- Trustpilot rating widget
- Link columns: About Us, Privacy Policy, Contact Us, Scholarship, Charity | Military Discounts, Student Discounts | Back to School
- "Download the Extension" (Chrome, Edge, Firefox)
- "Get the App" (Google Play, App Store)

Bottom bar:
- "Popular Sites" icons
- Copyright and US flag
- Trademark disclaimer
- "We may earn a commission if you buy through links on WorthEPenny. Learn More"

S6 also shows Creation Logs, Brand Archives, Brand Groups and Logos links, plus a back-to-top button.

### SC (S4, S5, S8) [OBSERVED]
Dark footer with:
- A brand blurb about every code showing its own check history and saying so when there is none
- Stats
- Grouped link columns: Popular Store Codes, Shop by Category, Seasonal & Savings Guides, Verification & Trust, Tools & Company (or Products, How We Verify, Resources, Company on store pages)
- **A–Z tile grid**
- A parent-company card
- The disclosure "SimplyCodes may earn commission on purchases. Merchants cannot pay to change a code's ranking, health score, or verification status. How we make money"
- Copyright

### WorthACent implications (§8 S13)
- Use SC's grouped, SEO-useful link columns (popular stores, categories, resources, verification and trust, company), WEP's simple affiliate line, and SC's A–Z grid.
- **Excluded unless real:**
  - Social icons (only real profiles)
  - Trustpilot widget (only a real profile and rating)
  - App and extension badges (§8 S13)
  - Scholarship and Charity links (not in requirements)
- The SC-style statement "Merchants cannot pay to change …" may be published **only if** the owner adopts that policy (Q-8).

---

## 7. Visual style comparison

| Aspect | WEP [OBSERVED] | SC [OBSERVED] | WorthACent (proposed, pending O-2) |
|---|---|---|---|
| Theme | Light. White cards on a light-gray page (≈#F5F5F5) | **Dark**. Near-black page, dark-gray cards | **Light** (approved). White and #F5F7F8 |
| Accent | Coral red (≈#E8474C) for CTAs, prices and discounts. Lavender/purple for featured bands and best offer | Neon green (≈#00F08A) for CTAs and verified badges | Primary green #059669, amber #F59E0B for featured, red #DC2626 for failed/expired |
| Typography | Neutral humanist/grotesque sans, regular weights, moderate sizes | Geometric sans, heavy bold display H1s, uppercase small eyebrows | Inter (proposed). Restrained heading sizes (§6: no oversized headings) |
| Cards | 1px borders, small radius, little shadow | Rounded (≈12–16px), borderless on dark, subtle outlines | 1px #E2E8F0 borders, medium radius, minimal shadow |
| Density | High: many sections, small text in sidebars | Medium–high, with long-form text blocks | Medium. Fewer sections shown when data is absent |
| Badges | Text labels (CODE / SALE), green Verified tick, star Staff Pick | Pill chips (CODE, Verified, Storewide), "Top pick" tag | Pill chips with icons. Colour is never the only signal (WCAG) |
| Imagery | Colorful photos and illustrations, mascot avatar | Mostly logos and charts | Merchant logos and product images only. Original illustrations only if commissioned |

**Brand-distinctness note for O-2:** the proposed primary green is in the same hue family as SC's accent. On a light theme with a deeper emerald (#059669) the two look clearly different, but the owner may want to weigh this when approving the palette.

---

## 8. Trust and claim patterns to avoid copying

Both sites show figures or claims that WorthACent may display **only if backed by its own records** (§2, §22):

| Pattern | Where | WorthACent rule |
|---|---|---|
| "We hand test 1,000+ codes every day" | WEP hero | No volume claims without measured data |
| "Tested {N} hours ago" with a tester name | WEP brand cards | Only from a real `coupon_verifications` record with a real, consenting staff profile |
| "99% Success" with no sample size | WEP card | Shown only with ≥5 eligible records, plus the sample size |
| "Uses today: 22" / "397 People Used Today" / "Used N Times" | SC / WEP | Not displayable: no redemption data exists. Votes and clicks are labeled as what they are |
| "Health: 75%" | SC | Requires an approved formula (O-12) |
| "607K+ monthly cart tests", "Live · 20.2K checks a day" | SC | Only if automated testing exists (§34) |
| Generated narrative ("800% increase in typical code volume…") | SC briefing | AEO summaries are generated only from real aggregates, with honest wording at small sample sizes |
| Company facts (CEO, revenue, employees) | WEP | Only with cited sources |
| Pseudonymous activity feed | WEP, SC | Generated only from real events. Show anonymized labels; do not show raw codes (Q-7) |

---

## 9. Gaps: screenshots or manual tests needed

| # | Request | Why | Needed by |
|---|---|---|---|
| G-1 | WEP **Stores, Categories, Holidays and Account dropdowns** open (Account logged out and logged in); SC **Categories ▾** open | Header nav behavior (§7) **Batch 2: mostly answered.** WEP Stores (D21), Categories (D20), Account logged-in (D22) and Submit (D23) open. SC Categories open (D24). **Still missing:** WEP Holidays dropdown, WEP desktop Account menu when logged out, and whether menus open on hover or click (needs a manual test, G-15). | Phase 2 |
| G-2 | **Mobile** screenshots (≈390px wide) of both sites: header/menu, homepage, store page, reveal modal | No mobile references supplied **Batch 2: mostly answered.** Mobile header, menu, homepage, deal page, store-reviews page, search and footer for WEP (M1–M7, M18, M19); homepage, store page and footer for SC (M8–M17). **Still missing:** mobile reveal modal (both sites), the SC hamburger menu open, and the WEP mobile store coupon list. | Phase 2–4 |
| G-3 | WEP **Discount Type** dropdown open, on both the coupon and deal forms | Option list unknown | Phase 7 |
| G-4 | WEP **Write a Review** form | Unseen (§18) | Phase 7 |
| G-5 | Form **validation errors** and the **after-submit** screen; whether **login is required** to open or submit each form | Guest submission permissions, error UX | Phase 7 |
| G-6 | **Get Deal** click behavior on both sites (new tab? original-tab redirect? any modal?) | §13 says unconfirmed | Phase 4 |
| G-7 | WEP **Show Code peeled corner**: does it reveal part of the code before the click? | Affects whether codes appear in page HTML | Phase 4 |
| G-8 | WEP reveal modal **full height**: anything below the code box (feedback, shop button)? | S15 may be cropped | Phase 4 |
| G-9 | Expanded **"Used N Times ▾"** (WEP) and **"See N code verifications ▾" / "Show details ▾"** (SC) | Verification history UI (§11) | Phase 4/9 |
| G-10 | What happens after clicking **Yes/No** in the SC modal (confirmation? change vote?) | Vote UX | Phase 4 |
| G-11 | WEP **store reviews tab** ("Omnisend Reviews") page | `/store/[slug]/reviews/` **Batch 2: partly answered.** WEP mobile store reviews/overview page, top part (M18). | Phase 7 |
| G-12 | **Store directory** (`/stores/`, a letter page) and a **category page** on either site | §15, §16 | Phase 5 |
| G-13 | **Deals directory** and a **single deal page** (WEP) | §17 **Batch 2: partly answered.** WEP mobile single deal page (M7) and the homepage deal feed (M5). The `/deals/` directory page is still missing. | Phase 6 |
| G-14 | Confirmation of SC store-page section order (S11 → S10 → S9 → S8) | Order is inferred **Batch 2: partly answered.** SC mobile store-page tabs show the order Top codes → Best deals → Activity → Saving hacks → FAQ (M12), and M16/M17 show the deals and hacks sections. The full-page order is still inferred. | Phase 4 |
| G-15 | **Manual test:** do WEP's and SC's desktop menus open on hover, click or both? Does Esc close them? Do arrow keys work? | D20–D24 show menus open, not how they opened **Batch 3: answered** by the owner's manual test (§13.1). | Phase 2 (we use click/keyboard regardless) |
| G-16 | WEP **Holidays** dropdown open (desktop), and the desktop **Account** menu when logged out | Not in batch 2 **Batch 3: answered.** Holidays menu (D27). Logged-out header shows "Log In" instead of "Account" (D33). What Log In opens is not shown. | Phase 2/6 |
| G-17 | WEP mobile menu: what tapping **Stores / Categories / Holidays** does (expands or navigates?), and the rest of the list below "Charity" | M4 shows the rows but not their behavior or the full list **Batch 3: NOT answered.** Images 28–32 repeat M2, M3, M4, M5 and M7. Not needed for Phase 2 (our menu uses plain links, D-033). Still open as a reference. | Phase 2 |
| G-18 | SC mobile **hamburger menu open**, and the "● 20.2K" pill when tapped | Not shown **Optional** (owner, 2026-12-12). | Phase 2 (reference only) |
| G-19 | Both sites: search **no-results** state; what selecting a suggestion or pressing Enter opens (store page or results page) | M19, D25 and D26 show suggestions only **Batch 3: partly answered.** Results-page URLs and the WEP no-match page (D33, D34). **Still missing:** the dropdown's no-results state before pressing Enter, where clicking a suggestion leads, and WEP mobile search with no results. | Phase 2/5 |
| G-20 | **Mobile reveal modal** on both sites (remaining part of G-2) | Not in batch 2 **Deferred to Phase 4** (owner, 2026-12-12). | Phase 4 |

## 10. Open questions raised by this analysis

| # | Question | Recommendation |
|---|---|---|
| Q-1 | Adopt WEP's visually marked required fields for the hot-deal form (O-14)? | **Owner 2026-12-12:** follow WEP's confirmed required fields for hot deals. "Hot" and "Editor's Pick" are set by authorized staff only. |
| Q-2 | Should community submitters choose labels at all, or should moderators assign them? | **Owner 2026-12-12:** submitters may suggest labels; moderators must approve them. |
| Q-3 | Show codes directly on homepage cards (as WEP does) or always through Show Code? | **Resolved 2026-12-12 (D-025), confirmed again by the owner:** no full codes on homepage cards. Always through Show Code, no auto-copy |
| Q-4 | Deal rows show "with code XXXX" inline (WEP). Same on WorthACent deal cards? | **Resolved 2026-12-12 (D-025):** no inline codes. Show Code button instead |
| Q-5 | A "Today's Best Offer" highlighted card (WEP purple frame / SC "Top pick")? Selection rule? | **Owner 2026-12-12:** admins may pin Today's Best Offer. Otherwise a configurable ranking uses verified discount value, restrictions, eligibility, relevance and verification recency. Percentage and fixed-dollar discounts are never compared blindly. |
| Q-6 | Store-page section tabs (SC) as anchor links within one page? | **Owner 2026-12-12:** approved. Section tabs are jump links within the merchant page. |
| Q-7 | Show coupon codes in public activity feeds? | **Resolved 2026-12-12 (D-025):** no |
| Q-8 | Publish a policy statement that merchants cannot pay to change ranking or verification status? | **Owner 2026-12-12:** do not publish it until the monetization and ranking policies are final. |
| Q-9 | Include a "best time to buy" monthly chart (SC)? | **Owner 2026-12-12:** deferred until enough genuine data exists. |
| Q-10 | Include "Locate the promo code box" merchant-site screenshots (SC)? | **Owner 2026-12-12:** use our own checkout screenshots where permitted. Otherwise, accurate text instructions. |

## 11. Use across phases
| Phase | Sections of this document to apply |
|---|---|
| 2 Branding/layout | §1 Header, §6 Footers, §7 Style, **§12 (batch 2)**, G-15–G-19 |
| 3 Homepage | §2 |
| 4 Store page/reveal | §3, §4, §8, G-6–G-10, G-14 |
| 5 Directory/search | §2 A–Z, G-12 |
| 6 Deals | §2 rows 7–8, G-13 |
| 7 Community | §5, G-3–G-5, G-11 |
| 9 Verification | §3 verification dashboard, §8, Q-9 |

---

## 12. Batch 2: mobile and desktop navigation references (2026-12-12)

The same evidence labels apply. Personal account details visible in D22 (username, email) are deliberately **not** recorded.

### 12.1 Inventory

| # | Site | Content |
|---|---|---|
| M1 | WEP | Mobile homepage, lower part: Shopping Guide and Brand Review content cards, "Top Stores of the Month" two-column list, cookie notice, back-to-top button |
| M2 | WEP | Mobile homepage: "Explore Hand-Tested Codes…" brand-card carousel ("N Codes Verified", tester avatar, "Tested 4 hours ago"), featured-code carousel |
| M3 | WEP | Mobile homepage hero carousel (charity promo, 3 dots) |
| M4 | WEP | **Mobile menu open** |
| M5 | WEP | Mobile deal feed "Deals That Make Every Penny Count" |
| M6 | WEP | Mobile footer |
| M7 | WEP | Mobile single deal page |
| M8 | SC | Mobile homepage top: header, hero, search, "Verified right now" grid, stats chips |
| M9 | SC | Mobile homepage: store rows, category chips, extension promo |
| M10 | SC | Mobile homepage: "stores with working codes" section, filter chips, store rows |
| M11 | SC | Mobile homepage: "Live checkout receipts" feed |
| M12 | SC | **Mobile store page top** (Kohl's): disclosure bar, breadcrumbs, H1, tabs, top-pick coupon card |
| M13 | SC | Mobile homepage: research-hub cards |
| M14 | SC | Mobile footer: links, A–Z tile grid, parent-company card, disclosure |
| M15 | SC | Mobile footer on the store page: blurb, social, app badges, **accordion link groups**, copyright |
| M16 | SC | Mobile store page: "More Kohl's deals" cards |
| M17 | SC | Mobile store page: community "savings hacks" (pro tips) |
| M18 | WEP | Mobile store reviews/overview page (Nike) |
| M19 | WEP | **Mobile search overlay** with suggestions |
| D20 | WEP | **Desktop Categories mega-menu** open |
| D21 | WEP | **Desktop Stores mega-menu** open |
| D22 | WEP | **Desktop Account menu** open (logged in) |
| D23 | WEP | Desktop Submit + menu open |
| D24 | SC | **Desktop Categories dropdown** open |
| D25 | SC | **Desktop search autocomplete** |
| D26 | WEP | **Desktop search autocomplete** |

### 12.2 Desktop navigation menus [OBSERVED]

- **WEP Stores (D21):**
  - A wide panel under the header (≈ container width), with a row of letter tabs **A–Z plus "#"**. The selected letter has a pink background and red text.
  - Under a divider, a **6-column grid of store names** for that letter, truncated with "…". The grid **scrolls inside the panel** (inner scrollbar visible).
  - The "Stores" trigger shows a light-gray rounded background while open.
- **WEP Categories (D20):**
  - The same wide panel, with an "All Categories" link in red at the top left. A **broken-image icon** sits next to it, a defect not to copy.
  - Below, a **4-column grid of parent categories** (bold), each with **4 subcategories** (gray, truncated). Two rows of groups are visible (8 parents).
  - The trigger has a gray background while open.
- **WEP Account, logged in (D22):**
  - A dropdown under the trigger. A header with avatar, username and email (truncated).
  - Icon rows: My Profile, My Rewards, Notifications, Share to Earn, My Favorites, Posted Deals, Posted Coupons, Posted Reviews, Posted Comments.
  - A divider, then a centered "Log Out".
- **WEP Submit + (D23):** as S3. Add a Hot Deal, Write a Review, Submit a Coupon, with icons.
- **SC Categories (D24):**
  - A dropdown panel (not full width) with a **3-column grid of 15 categories, each with a line icon**, and an "All categories" link at the bottom.
  - The trigger shows **a chevron that flips up** and a bordered background while open.
  - Desktop nav: Stores, Categories, Black Friday, How We Verify, Research.
- **[UNVERIFIED]** How any of these open (hover, click or both), keyboard behavior, how they close, and whether WEP's letter tabs switch the list in place or navigate (G-15).

### 12.3 Search [OBSERVED]

- **WEP desktop (D26):**
  - The focused input gets a red border.
  - The dropdown shows **text-only suggestions with the matched characters in bold** and the rest in normal weight. There are no logos, counts or section headings.
  - Up to ~10 rows. One suggestion name appears twice (two stores with the same name).
- **WEP mobile (M19):**
  - Tapping search opens a **full-screen search view**: the input replaces the header, with a clear (⊗) button inside and a close ✕ beside it.
  - Suggestions fill the screen above the keyboard, in the same bold-match style.
- **SC desktop (D25):**
  - The focused input gets a green border and a clear ✕.
  - The dropdown has a "BEST STORE MATCH" heading. Each row shows **logo, name, domain (monospaced, gray) and an active-code count** ("0 codes" in gray, "N codes" in green).
  - The first row is highlighted with an "**Enter ↵**" hint, and a footer row reads "**Open full results for "nike" →**".
- **Matching behavior** [OBSERVED in results, method UNVERIFIED]:
  - Both sites return **substring matches inside words** (e.g. a store whose name contains the query mid-word).
  - WEP also matched a two-word name where the query spans the word boundary. That suggests matching on a space-stripped normalized name.
- **[UNVERIFIED]** Keyboard navigation in the list, what selecting a row opens, and the no-results state (G-19).

### 12.4 Mobile header and menu [OBSERVED]

- **WEP (M1–M7, M18):**
  - White header: **hamburger left, centered logo with sub-line, search icon right**. A thin shadow, and it stays at the top while scrolling.
- **WEP menu (M4):**
  - Tapping ☰ turns it into **✕** and opens a **full-screen panel below the header** (not a side drawer).
  - The panel shows "Welcome to WorthEPenny!" with **Log In (outline) and Sign Up (filled)** buttons, a gray separator, then full-width rows with icons and dividers: **Add a Hot Deal, Write a Review, Submit a Coupon, Stores, Categories, Holidays, Charity…** (the list continues beyond the screenshot).
  - The rows show **no chevrons** (behavior unknown, G-17).
- **SC (M8–M17):**
  - Dark header: logo left, and on the right **three bordered square buttons**: "● 20.2K" (live-count pill), search, ☰.
  - On the store page (M12) the pill is absent and search and ☰ are unboxed icons.
  - The menu was not shown open (G-18).
- **Both:** a round **back-to-top** button at the bottom right (WEP), and a **cookie notice** bar at the bottom (WEP: "By visiting this website, you agree to Cookie Policy." with ✕).

### 12.5 Mobile footers [OBSERVED]

- **WEP (M6):**
  - Social icons (X, LinkedIn, Reddit) and a Trustpilot 4.6/5 widget.
  - A **3-column grid of underlined text links**: About Us, Privacy Policy, Contact Us, Scholarship, Military Discounts, Student Discounts, Charity, Creation Logs, Brand Archives, Brand Groups, Logos.
  - An extension box and app badges.
  - A **trademark disclaimer** paragraph saying third-party trademarks belong to their owners and do not imply a relationship or endorsement.
- **SC (M14, M15):**
  - A brand blurb, social icons, app badges and a Trustpilot button.
  - **Link groups as collapsed accordions** in a 2-column grid (Popular Stores ▾, Products ▾, How We Verify ▾, Resources ▾, Company ▾).
  - A **7-column A–Z + "0-9" tile grid** of square buttons.
  - A parent-company card, the disclosure line, and the copyright with Privacy and Terms links.

### 12.6 Other mobile patterns [OBSERVED] (for later phases)

- **SC store page (M12):**
  - An **affiliate-disclosure bar directly under the header**, then breadcrumbs and a logo with the H1 ("… Promo Codes & Coupons December 2026").
  - A "Top Verified Code" summary line, and **horizontally scrolling section tabs** with an underline on the active one.
  - A "Top pick" tag on the first coupon card. The coupon card shows discount, CODE chip, Verified, "Storewide" chip, Show Code, description, "Last used", "Uses today" and "Health: N%".
- **SC deals (M16):**
  - Cards with logo, value, a **typed label with icon** (Newsletter Offer, Loyalty Program, Free Shipping, Amazon Offer), Get deal / Buy now, and "Used 1 year ago".
- **SC community tips (M17):**
  - "A tip from user '…'" with quoted text, thumbs up/down counts and a comment count.
  - **User tip text can contain a coupon code in plain text.** This is a moderation consideration for us (D-025 covers our own cards, not user prose). It needs a rule in Phase 7.
- **SC live feed (M11):**
  - Store · status · method, with timestamps in **PT** ("Dec 12, 4:36 AM PT"). **No codes shown**, consistent with D-025.
- **WEP deal card and page (M5, M7):**
  - Store chip, image, title, a red discount line, a flame "hot" corner, and like/comment/share counts.
  - One card shows "**with code EV15**" inline (excluded by D-025).
  - The deal page has an image carousel, "Posted 3 months ago", a full-width "**Get Deal at {store}**" button with icon buttons, "About This Deal" with the poster and their stats, and "Log in to leave your comment!".
- **WEP store reviews (M18):**
  - The store page is served on a **per-store subdomain** (not used by us; §9 URL plan stands).
  - It shows logo, favorite button, stars "Rating: 4.8 - 69 Reviews", a full-width **Write a Review** button, a "Coupons & Promo Codes ›" row, an "Overview" paragraph that summarizes review themes (how it is produced is **[UNVERIFIED]**), and a star-distribution bar chart.
- **WEP homepage (M1–M3):** carousels with dots, pastel-tinted brand cards with a "N Codes Verified" badge and a named tester with "Tested N hours ago", and content cards with category chips ("Shopping Guide", "Brand Review").

### 12.7 Implications for WorthACent Phase 2 (proposed, within the approved principles)

1. **Desktop Stores menu:** a wide panel with **A–Z + "#" letter tabs** (our proposal said 0-9; "#" matches `directoryBucket`). The panel lists **published stores only**, and the letter grid links to `/stores/{letter}/`. With no stores, or before the directory pages exist (Phase 5), only working links are shown; in production that means the menu stays hidden (approved policy). No broken images, and names are truncated with a full-name `title`.
2. **Desktop Categories menu:** a wide panel with **parent categories and up to N children each** (our model supports `parentId`), plus "All categories". Icons per category are optional and come from category data, never invented.
3. **Menu triggers:** open on **click and keyboard** (our accessible design; competitor trigger behavior is unverified, G-15). Open state: a `bg-alt` rounded background and a chevron that flips.
4. **Account menu:** the logged-in item set is decided in Phase 7 from features that actually exist (no "Rewards" or "Share to Earn" unless approved). Phase 2 builds the menu component; production shows "Sign in" only once auth exists.
5. **Search:**
   - Desktop dropdown rows show **name with the matched text in bold, domain in muted text, and the logo when one exists**. An **active offer count only when it is a real count**.
   - A keyboard highlight with an Enter hint, and a final **"See all results for "…"" row**, which appears only once `/search/` exists.
   - **Mobile: a full-screen search view** (input with clear ✕ and close ✕), replacing the slide-down row in PHASE2_PROPOSAL §2.2. It works better when the on-screen keyboard covers half the screen.
6. **Search matching gap:** Phase 1 search is **prefix-only** (indexed `searchKeys`). Competitors return mid-word substring matches. Substring matching at scale needs a different index (e.g. n-grams or Atlas Search). **Decision for Phase 5.** Phase 2 uses the existing prefix search.
7. **Mobile menu:**
   - Follow the observed **full-screen panel under the header, with ☰ turning into ✕**, instead of the proposed side drawer.
   - Order: account area (Sign in, shown once auth exists) → **Submit actions** → Stores / Categories / Deals / Holidays as plain links (no accordions, because the competitors' expand behavior is unverified).
   - Every row is a 48px touch target.
8. **Mobile footer:** link groups become **accordions** (as SC) and the A–Z row becomes a tile grid. The approved light gray Option A stays.
9. **Trademark line:** a disclaimer like WEP's is a reasonable pattern, but the exact wording is **legal text for the owner to approve** (§28).
10. **Excluded:** the cookie notice wording "By visiting this website, you agree…" (implied consent). Whether a consent banner is needed depends on the cookies we actually set, so it is a §28 question for the owner. Also excluded unless real: live-count pills, social/Trustpilot/app/extension blocks, and charity promos.
11. **Back-to-top button:** optional component. Proposed for long pages only, from Phase 3.

---

## 13. Batch 3: holidays, search results and manual menu test (2026-12-12)

### 13.1 G-15 desktop menu behavior [CONFIRMED: owner's manual test, recorded as reported]

| Menu | Hover opens | Click opens | 2nd click closes | Esc closes | Outside click closes | Enter opens | Arrow keys | Tab |
|---|---|---|---|---|---|---|---|---|
| WEP Stores | Yes | No | No | No | No | No | "Yes" | N/A |
| WEP Categories | Yes | Yes | No | No | No | No | "Yes" | N/A |
| WEP Holidays | Yes | No | No | No | No | No | "Yes" | N/A |
| WEP Account | Yes | Yes | No | No | No | No | "Yes" | N/A |
| WEP Submit + | Yes | No | No | No | No | No | "Yes" | N/A |
| SC Categories | Yes | No | No | No | No | No | "Yes" | N/A |

- **Reading:** all competitor menus are **hover-driven**. None opens with Enter, and none closes with Esc, a second click, or an outside click.
- **"Arrow keys navigate: Yes"** is recorded as reported. What the keys moved (page scroll or menu focus) is **[UNVERIFIED]**. "Tab: N/A" is understood as "not testable, because the menu never opened from the keyboard".
- **Implication:** hover-only menus that cannot be opened or dismissed from the keyboard fail WCAG 2.2 SC 2.1.1 (Keyboard) and 1.4.13 (Content on Hover or Focus). **WorthACent does not copy this behavior.** Our menus open with click, Enter, Space or ArrowDown and close with Esc, a second click, an outside click or focus leaving the menu (D-033, our own design). We do not add hover-open: it prevents accidental openings, and click-to-open is the same on touch and desktop.

### 13.2 WEP Holidays menu (D27) [OBSERVED]
- A dropdown under the "🎁 Holidays" trigger, which shows a gray pill background when open.
- A **single-column list of 16 items, each with a colorful illustrated icon:** Mother's Day, Easter, Valentine's Day, New Year, Christmas, Cyber Monday, Black Friday, Thanksgiving Day, Veterans Day, Halloween Coupons, Labor Day Sales, NFL Kickoff Game, Back to School, Father's Day, Memorial Day, Food & Restaurant Deals.
- The order is **not chronological**, and one item ("Food & Restaurant Deals") is not a holiday.
- **For us:** the Holidays menu lists **only published seasonal pages** (Phase 6), in an order the admin controls, with no invented events. Icons are optional and come from our own icon set, not competitor art.

### 13.3 Search results pages (D33, D34) [OBSERVED]
- **WEP (D33):**
  - Enter goes to **`/search?query=zzqsv`**, and the query stays in the header search field.
  - The no-match state is a **centered illustration** (magnifier with tags) and the line **"Sorry, we couldn't find a match for "zzqsv"."** It offers no suggestions, links or other actions.
  - Also visible: the logged-out header shows an avatar placeholder and **"Log In"** in place of "Account", and the extension promo bar is present.
- **SC (D34):**
  - Enter goes to **`/search?q=zzqsv`**. The page has breadcrumbs "SimplyCodes / Search", a stats eyebrow, the H1 **Results for "zzqsv"**, and a large search field with a **"Clear"** button.
  - Under it is a **"TOP STORES" list** (logo, name, domain, "N codes") of **fuzzy matches**. For a nonsense query it still returned stores with similar letters (e.g. names containing "zz" or "q"), so **no empty state was shown**.
  - A live-receipts sidebar sits on the right.
- **[UNVERIFIED]** The dropdown's state for an unmatched query before Enter, the destination of a clicked suggestion, mobile no-results behavior, and whether SC ever shows an empty state.

### 13.4 Repeats in batch 3
Images 28–32 duplicate M2, M3, M4, M5 and M7 (§12.1). No new information, so G-17 remains open.

### 13.5 Phase 2 implications (within approved decisions)
1. **Menus:** click and keyboard only, as above (D-033). Each menu closes on Esc, outside click, second click and focus-out, and returns focus to its trigger.
2. **Holidays menu:** a single-column list (as D27), filled from real published seasonal pages only. It stays hidden in production until those pages exist (D-032).
3. **Search results page:** `/search/?q=` (trailing slash, D-005) is built in Phase 5. Until then, Enter in the header search is disabled in production by the nav policy (D-032), and the field and suggestions show only when real destinations exist. In Phase 2 the dropdown gets an honest no-results state ("No stores match "…""). No fuzzy results are padded in to avoid an empty list.
4. **Logged out:** a "Sign in" link (shown once auth pages exist, Phase 7), as observed on WEP. No avatar placeholder.
