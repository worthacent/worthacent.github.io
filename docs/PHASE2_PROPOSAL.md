# WorthACent — Phase 2 Proposal: Branding and Global Layout

**Status: APPROVED by the owner on 2026-12-12, with the decisions in DECISIONS D-029 to D-034.**
- **Changes from batch-2 screenshots (D-033):** the mobile menu is a full-screen panel (not a side drawer), mobile search is a full-screen view, the Stores panel uses A–Z + "#" tabs, and mobile footer groups are accordions. See COMPETITOR_ANALYSIS §12.7.
- **Nav policy (D-032):** production shows only links whose pages exist. The showcase is disabled in production.
- **Gate:** implementation starts only after the Phase 1 Node 24 test passes and the Phase 1 checkpoint exists.
Sources: MASTER_PROMPT §6, §7, §26, §28, §33; COMPETITOR_ANALYSIS §1, §6, §7. Competitor behavior marked UNVERIFIED there is not assumed here.

---

## 1. Brand identity (proposed)

### 1.1 Name, tagline, voice
- **Name:** WorthACent, written as one word with capital W, A and C.
- **Tagline:** "Every cent counts." (from §6, proposed)
- **Voice:** plain, factual, calm. State what we know and how we know it ("Last verified Dec 12, 2026 by our team", "Not verified yet"). Avoid hype ("INSANE DEALS!!"), fake urgency, and claims we can't back up.

### 1.2 Logo (no asset exists yet)
- **Proposal A (recommended to start):** a text wordmark set in Inter Semibold: "Worth" in heading color and "ACent" in primary green, with a small original mark (a ¢ symbol in a rounded square) used for the favicon and the mobile header.
  - It is built in SVG, so it can be swapped later for a professionally designed logo without layout changes.
- **Proposal B:** commission a designer logo before launch. The wordmark above is a placeholder until then.
- Either way it must be original and must not resemble either competitor's script wordmark or badge.

### 1.3 Color palette: §6 values checked against WCAG 2.2 AA
Contrast was measured, not estimated (AA needs 4.5:1 for normal text, 3:1 for large text and UI boundaries).

| Token | §6 value | Measured contrast | Proposal |
|---|---|---|---|
| `brand-500` primary | #059669 | White text on it **3.77:1 ✗** for normal text. On white 3.77:1 | Keep as the **brand accent**: logo, icons, focus ring (3:1 ✓ for non-text) and large headings. **Not** for small text or button fills |
| `brand-700` (new) | #047857 | White on it **5.48:1 ✓**. On white 5.48:1 ✓ | **Primary buttons, links, active nav** |
| `brand-900` secondary | #064E3B | On white 9.72:1 ✓ | Button hover/pressed, optional dark footer |
| `bg` | #FFFFFF | — | Page and cards |
| `bg-alt` | #F5F7F8 | — | Section bands, header search field |
| `text-heading` | #172B25 | 14.91:1 ✓ | Headings and body |
| `text-muted` | #64748B | On white 4.76:1 ✓. On `bg-alt` **4.43:1 ✗** | On white only. Use **#475569** on `bg-alt` |
| `featured` | #F59E0B | White on it **2.15:1 ✗**. Dark text 6.94:1 ✓ | Fills and badges with **dark** text only. Text-only amber uses **#B45309** (5.02:1) |
| `danger` (failed/expired) | #DC2626 | 4.83:1 ✓ either way | As proposed |
| `border` | #E2E8F0 | 1.23:1, too faint for form controls | Card and divider borders only (decorative) |
| `border-control` (new) | #8A94A6 | 3.06:1 ✓ | Input, select and checkbox borders (WCAG 1.4.11) |

Status chip pairs (all ≥6.3:1):

| Chip | Text | Background |
|---|---|---|
| Verified | #065F46 | #D1FAE5 |
| Failed or expired | #991B1B | #FEE2E2 |
| Featured | #92400E | #FEF3C7 |
| Neutral or unverified | #475569 | #F1F5F9 |

Every chip also carries an icon and a text label, so color is never the only signal.

**Distinctness note (from COMPETITOR_ANALYSIS §7):** SimplyCodes uses a neon green on dark. A deeper emerald on a light theme looks clearly different, but the owner may prefer another hue family.

### 1.4 Typography
- **Inter**, self-hosted via `next/font`, so no request goes to Google at runtime. Fallback stack: system-ui.
- **Scale (px):**

  | Use | Size / line height | Weight |
  |---|---|---|
  | H1 | 30/36 (24/32 on mobile) | Semibold |
  | H2 | 24/32 | Semibold |
  | H3 | 20/28 | Semibold |
  | Body | 16/24 | Regular |
  | Small | 14/20 | Regular |
  | Caption | 12/16 | Regular |

- Restrained sizes, no oversized hero type (§6). Numerals use `tabular-nums` for prices and discounts.

### 1.5 Shape, spacing, motion
- **Spacing:** 4px base grid.
- **Containers:** max width 1200px, 16px side padding on mobile and 24px on desktop.
- **Radius:** 6px controls, 10px cards, full pill for chips.
- **Borders and shadows:** 1px borders. Shadows only on floating layers (menus, dialogs). No gradients.
- **Motion:** 150ms fades and slides on menus. All motion respects `prefers-reduced-motion`.
- **Breakpoints:** sm 640, md 768, lg 1024, xl 1280. The header switches to its desktop layout at lg.
- **Icons:** one line-icon set. Proposed: `lucide-react` (ISC license, tree-shaken) as a new dependency, which **needs approval**.

---

## 2. Header (proposed)

§7 requires: logo, Stores, Categories, Deals, Holidays, search, Account or Sign In, and Submit + with exactly three options. Competitor dropdown contents and hover/click behavior are **UNVERIFIED (G-1)**, so the menus below are our own accessible design, not copies.

### 2.1 Desktop (≥1024px)
```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ [¢] WorthACent   Stores ▾  Categories ▾  Deals  Holidays ▾   [🔍 Search stores or brands  ]   Sign in   [ Submit + ▾ ] │
└──────────────────────────────────────────────────────────────────────────────────────────┘
   white bar, 64px tall, 1px bottom border, sticky on scroll
```

- **Menus:** open on **click** or Enter/Space (not hover-only). They follow the WAI-ARIA *disclosure navigation* pattern: Esc closes and returns focus, Tab moves through the items, and outside clicks close.
- **Stores ▾:** "Browse all stores A–Z", an A–Z letter row, and popular stores **only when real published stores exist**.
- **Categories ▾:** published top-level categories from the database, plus "All categories". With no data it shows only "All categories".
- **Holidays ▾:** seasonal pages (Phase 6). The item stays hidden until at least one exists (see 2.4).
- **Search:** a WAI-ARIA *combobox* with a listbox. Suggestions come from the existing indexed prefix search (`searchPublishedStoresByPrefix`), with a 64-char cap, debounce and rate limiting. Enter goes to `/search/?q=`. With no stores it shows "No stores found".
- **Account:**
  - Logged out: a "Sign in" link.
  - Logged in: an avatar or initials with a menu (Dashboard, Saved, Submissions, Sign out).
  - Auth is Phase 7, so Phase 2 builds both states as components but shows only the logged-out state.
- **Submit + ▾:** "Add a Hot Deal", "Write a Review", "Submit a Coupon", with icons, in that order (§7).
- **Skip link:** "Skip to content" is the first focusable element.
- **Excluded:** extension promo bars, "Add to Chrome", and live-activity counters (§7, §22).

### 2.2 Mobile (<1024px)
```
┌──────────────────────────────────────┐
│ [☰]   [¢] WorthACent      [🔍] [+]   │   56px, sticky
└──────────────────────────────────────┘
 🔍 → full-width search row slides under the bar (focus moves into the field)
 +  → bottom sheet: Add a Hot Deal / Write a Review / Submit a Coupon

 ☰ → left drawer (85% width, max 360px):
 ┌───────────────────────────┐
 │ WorthACent            [✕] │
 │ Sign in                   │
 │ ───────────────────────── │
 │ Stores               ▸    │  accordion sections
 │ Categories           ▸    │
 │ Deals                     │
 │ Holidays             ▸    │
 │ ───────────────────────── │
 │ Submit                    │
 │   Add a Hot Deal          │
 │   Write a Review          │
 │   Submit a Coupon         │
 └───────────────────────────┘
```
- The drawer is a modal `<dialog>`: focus is trapped, Esc and ✕ close it, focus returns to ☰, and the page behind can't scroll.
- Touch targets are at least 44×44px. Works from 320px wide with no horizontal scrolling.

### 2.3 Behavior shared by both layouts
- The nav items are defined in one config file, used by both layouts, the footer and the sitemap later.
- The current section is marked with `aria-current="page"` and an underline in `brand-700`.

### 2.4 Links to pages that don't exist yet (needs a decision)
§7 requires "functional navigation links", but Stores, Deals, Holidays, Sign in and the submit pages arrive in Phases 4–7. Proposal: each nav item has an `enabledFrom` phase flag. **Items whose page doesn't exist yet are hidden, not dead links and not "coming soon" pages.** Alternative: show them now and let them 404 until built (not recommended).

---

## 3. Global footer (proposed)

Built only from real, existing content. Columns with no data are hidden.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [¢] WorthACent                                                              │
│ Every cent counts.                                                          │
│ Coupon codes and deals with their verification history shown on each       │
│ offer. When an offer has not been verified, we say so.                     │
│                                                                              │
│ Stores               Categories          Savings            Trust & Company │
│ All stores A–Z       (top categories     Hot deals          How we verify   │
│ Popular stores*      from the DB)*       Holidays*          Affiliate        │
│                      All categories      Submit a coupon     disclosure     │
│                                                              About · Contact │
│                                                              Privacy · Terms │
│ ──────────────────────────────────────────────────────────────────────────── │
│ Browse stores:  # A B C D E F G H I J K L M N O P Q R S T U V W X Y Z       │
│ ──────────────────────────────────────────────────────────────────────────── │
│ WorthACent may earn a commission when you buy through links on this site.   │
│ Learn more.                                                                 │
│ © 2026 WorthACent. [entity name pending]   All trademarks belong to their   │
│ respective owners.                                                          │
└──────────────────────────────────────────────────────────────────────────────┘
  * shown only when real published records exist
```
- **Style:**
  - **Option A (recommended):** light, a `bg-alt` #F5F7F8 band with a top border, matching the light theme.
  - **Option B:** deep green #064E3B with #ECFDF5 text (9.23:1) and #A7F3D0 links (7.58:1).
- **Mobile:** the columns become accordions, and the A–Z row wraps into a grid of 44px tiles.
- **Excluded until real:**
  - Social icons (no profiles yet)
  - Rating widgets
  - App and extension badges
  - Statistics
  - "Merchants cannot pay…" statements (Q-8)
  - Scholarship and charity links
- **Legal:** link targets (About, Privacy, Terms, Affiliate disclosure, Verification methodology) are built in later phases. Their text needs your business details (§28). The © line shows no legal entity name until you provide one.

---

## 4. Reusable UI components (proposed for Phase 2)

All are server components unless they need interaction. Each is keyboard-accessible, uses visible focus (a 2px `brand-500` ring with offset), and is themed only through design tokens.

| Group | Components |
|---|---|
| Foundations | Tailwind 4 `@theme` tokens (colors, type, spacing, radius, shadows, breakpoints), `Container`, `Stack` and `Grid` helpers, `VisuallyHidden`, `SkipLink`, `Icon` |
| Actions | `Button`: primary, secondary, outline, ghost, danger and link variants; sm, md and lg sizes; loading and disabled states; renders as a button or a Next `Link`. Also `IconButton` |
| Forms | `FormField` (label, hint, error, required marker, `aria-describedby` wiring), `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `SearchCombobox` |
| Feedback | `Alert` (info, success, warning, error), `Toast` (announced via a polite live region), `Skeleton`, `EmptyState`, `ErrorState`, `Spinner` |
| Status | `Badge` / `Chip` (neutral, verified, featured, danger; icon plus text), `VerificationBadge` (verified, unverified, failed, stale: shown from the approved rules, never invented) |
| Overlays | `DisclosureMenu` (nav dropdowns), `MenuButton` (account menu), `Dialog` (native `<dialog>`: focus trap, Esc, return focus, scroll lock; the base for the Phase 4 reveal modal), `Drawer`, `BottomSheet` |
| Navigation | `SiteHeader`, `MobileNav`, `SiteFooter`, `Breadcrumbs` (with BreadcrumbList JSON-LD later), `Pagination`, `AnchorTabs` (Q-6) |
| Content | `Card`, `MerchantLogo` (next/image with initials fallback, never a fake logo), `SectionHeading`, `Prose` |

**Not in Phase 2** (they need real data rules from later phases): CouponCard, the Show Code button and reveal flow, DealCard, ReviewCard, MerchantCard. They are built on these primitives in Phases 3 and 4.

---

## 5. Phase 2 implementation checklist

Prerequisites:
- [ ] Phase 1 marked complete after the owner's Node 24 results
- [ ] Owner approves: palette adjustments (1.3), logo approach (1.2), footer option (3), the hidden-until-built nav policy (2.4), and the icon library dependency (1.5)
- [ ] G-1 and G-2 screenshots, if you want the menus to match competitor behavior rather than our own accessible design

Build:
1. [x] Design tokens in `src/app/globals.css` (`@theme`). Inter via `next/font`. Base styles, focus-visible ring, reduced-motion rules
2. [x] Root layout: `<html lang="en-US">`, skip link, header, `<main id="content">`, footer, default metadata (title template, no indexing of placeholder pages)
3. [x] Primitives from §4 (Foundations, Actions, Forms, Feedback, Status, Overlays)
4. [x] Navigation config with phase flags (2.4)
5. [x] Desktop header with disclosure menus, Submit + menu, logged-out account state
6. [x] Mobile header, drawer, search row, Submit bottom sheet (built as full-screen menu and search, D-037)
7. [x] Search combobox plus a rate-limited suggestions Route Handler using the existing prefix search
8. [x] Footer (approved option), A–Z row, affiliate line, responsive accordions
9. [x] Error, not-found and loading pages styled with the new components
10. [x] A temporary internal `/dev/components/` showcase page, blocked from indexing and removed or gated before launch (dev-only route, 404 in production, D-035)

Test (all must pass, with results reported):
11. [x] Component tests: `@testing-library/react` and `jsdom` as **new dev dependencies** (needs approval). Menus, dialog focus trap, combobox keyboard behavior
12. [x] Accessibility: `@axe-core/playwright` and Playwright as **new dev dependencies** (needs approval). Axe scan of the header, footer and showcase. Keyboard-only walkthrough. Contrast tokens checked in a unit test
13. [x] Responsive checks at 320, 390, 768, 1024 and 1440px: no horizontal overflow, 44px touch targets
14. [~] Lint, typecheck, unit and integration tests, build. Lighthouse on the showcase (performance and accessibility). **Everything passed except Lighthouse, which was NOT RUN (not an approved dependency, D-039)**
15. [~] Docs: DESIGN_SYSTEM.md (new), DECISIONS, TESTING_REPORT, DEVELOPMENT_PROGRESS. Local git checkpoint, with a push only after approval. **Docs done. Checkpoint waits for the owner**
