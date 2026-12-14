# WorthACent — Design System (Phase 2)

Approved in D-029 to D-033. Tokens live in `src/app/globals.css` (`@theme`). Components live in `src/components/ui/` (primitives) and `src/components/layout/` (header, footer, navigation). You can browse every component locally at **`/dev/components/`**, which is served under `next dev` only (D-035).

## 1. Brand

- **Wordmark:** "Worth" in `heading`, "ACent" in `brand-700`, Inter semibold, with the ¢ mark (`LogoMark`). This is **temporary branding** (D-029); a professional logo can replace `logo.tsx` and `app/icon.svg` without changing the layout.
- **Tagline:** "Every cent counts."
- **Site description** (`src/config/site.ts`): "Coupon codes and deals with their verification history shown on each offer. When an offer has not been verified, we say so."

## 2. Color tokens

Contrast is checked automatically by `tests/unit/navigation-and-design.test.ts`, which reads `globals.css`.

| Token | Hex | Use | Rule |
|---|---|---|---|
| `brand-700` | #047857 | Primary buttons, links, active states | 5.48:1 on white. White text on it ✓ |
| `brand-900` | #064E3B | Hover and pressed | |
| `brand-500` | #059669 | Focus ring, icons, logo | Non-text or large text only |
| `brand-50` | #ECFDF5 | Selected backgrounds (letter tab) | `brand-700` text on it ✓ |
| `heading` / `body` | #172B25 | All text | |
| `muted-strong` | #475569 | Secondary text, footer text, the search placeholder | ≥4.5:1 on white and on `bg-alt` |
| `muted` | #64748B | Hints and placeholders **on white only** | 4.43:1 on `bg-alt`, so never on `bg-alt` |
| `bg-alt` | #F5F7F8 | Footer band, search field fill | |
| `border` | #E2E8F0 | Decorative borders | |
| `border-control` | #8A94A6 | Form-control borders | 3:1 on white. Form controls sit on white surfaces only (2.85:1 on `bg-alt`) |
| `featured` | #F59E0B | Fills with dark text | `featured-text` #B45309 for amber text |
| `danger` | #DC2626 | Errors, destructive buttons | `danger-fg` #991B1B on `danger-bg` |
| Status chips | | `success`, `neutral`, `info`, `featured`, `danger` `-bg`/`-fg` pairs | All ≥4.5:1 |

## 3. Typography and layout

- **Inter**, self-hosted by `next/font` (`--font-inter`), `display: swap`.
- **Sizes:** `text-h1` 36/44, `text-h1-mobile`, `text-h2` 28/36, `text-h3` 20/28, body 16/24, small 14/20. `.tabular` gives tabular numerals.
- **Width:** `max-w-site` 1200px through `Container` (`px-4`, and `px-6` from 640px).
- **Radii:** `rounded-control` 6px, `rounded-card` 10px. 1px borders. `shadow-float` for menus and dialogs only.
- **Breakpoints in use:** 768px (`md`: footer columns), 1024px (`lg`: desktop nav), 1280px (`xl`: inline search box).

## 4. Interaction and accessibility rules

- **Focus:** a visible 2px `brand-500` ring with a 2px offset on every focusable element (`:focus-visible`).
- **Targets:** at least 44×44px for everything below 1024px, and for all buttons. Desktop-only letter tabs are 36px, which still passes WCAG 2.2 AA 2.5.8 (24px minimum).
- **Motion:** `prefers-reduced-motion` turns animations and transitions off.
- **Menus** (`DisclosureMenu`): open on click, Enter, Space or ArrowDown. **Never on hover.** They close on Esc (focus returns to the trigger), a second click, an outside click, focus leaving the menu, following a link, or a route change. Only one menu in a `MenuGroup` is open at a time. Arrow keys, Home and End move within the panel.
- **Stores panel:** A–Z plus "#" letter tabs. Left/Right/Home/End select the letter (APG tabs, automatic activation). Each tab has an accessible name such as "Stores starting with Q" or "Stores starting with # (a number)".
- **Search** (`SearchCombobox`): ARIA 1.2 combobox with a listbox. 200ms debounce, at most 64 characters, prefix matching (D-034). The result count is announced politely. The no-match state is honest: "No stores match “…”."
- **Dialogs** (`Dialog`): native `<dialog>` with `showModal()`. Tab wraps inside the dialog, Esc closes it, focus returns to the opener, and page scroll is locked. The full-screen variant is used for the mobile menu and mobile search.
- **Live regions:** toasts and search status use `aria-live="polite"`.

## 5. Components

| Group | Components |
|---|---|
| Foundations | `Container`, `Card`, `VisuallyHidden`, `SkipLink`, `SectionHeading`, `Prose`, `cn` |
| Actions | `Button`, `ButtonLink`, `buttonClasses` (primary, secondary, outline, ghost, danger, link; sm 36, md 44, lg 48; loading state), `IconButton` (label required) |
| Forms | `FormField` (label, hint, error and required wiring via `aria-describedby` and `aria-invalid`), `Input`, `Textarea`, `Select`, `Checkbox`, `Radio` |
| Feedback | `Alert` (info, success, warning, error), `ToastProvider`/`useToast`, `Spinner`, `Skeleton`, `EmptyState`, `ErrorState` |
| Status | `Badge`, `VerificationBadge` (Verified, Verification out of date, Not verified yet, Failed verification, Expired) |
| Navigation | `Breadcrumbs`, `Pagination` (never hides a single page behind "…"), `AnchorTabs` (Q-6 jump links), `DisclosureMenu`/`MenuGroup` |
| Overlays | `Dialog` (modal and full-screen) |
| Media | `MerchantLogo` (next/image, or initials when there is no logo file) |
| Layout | `SiteHeader` → `HeaderDesktop` + `HeaderMobile`, `SearchCombobox`, `StoresPanel`, `CategoriesPanel`, `HolidaysPanel`, `SiteFooter`, `FooterGroup`, `Logo`/`LogoMark` |

## 6. Navigation visibility (D-032)

`src/config/navigation.ts` is the only source of links. A link renders in production **only** when its route is `available: true`. Today only the home page is available, so production shows the logo in the header and the brand block, affiliate line and © in the footer. Nothing else appears: no broken, placeholder or "coming soon" links. Mark a route available in the same change that ships its page.

## 7. Header layout by width

| Width | Header contents (once the routes exist) |
|---|---|
| < 1024px | Logo · search button (full-screen search) · ☰ (full-screen menu: account or Sign in, then Stores, Categories, Deals, Holidays, a divider, then the Submit actions) |
| 1024–1279px | Logo · Stores ▾ · Categories ▾ · Deals · Holidays ▾ · search button · Sign in or account ▾ · **+ Submit** ▾ |
| ≥ 1280px | The same, with the inline search box (at most 224px, the same width signed in and signed out) instead of the search button. The account name is truncated at 80px |

## 8. Footer layout by width

| Width | Layout |
|---|---|
| < 768px | Brand, then link groups as accordions (44px rows) |
| 768–1023px | Brand block on top, then a two-column grid of expanded link groups |
| ≥ 1024px | Brand on the left, four link columns on the right |

## 9. Menu details

- **Stores:** A–Z + # tabs, the per-letter list, "All stores starting with “X”" and a separate "View all stores" link (each shown only when its route exists).
- **Account:** "Signed in as", the account links and **Sign out** at the end. The panel's height is capped at the viewport below the header and scrolls inside.
