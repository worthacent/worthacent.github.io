# WorthACent — Design System (Phase 2; official brand assets added in Phase 3, D-056)

Approved in D-029 to D-033. Tokens live in `src/app/globals.css` (`@theme`). Components live in `src/components/ui/` (primitives) and `src/components/layout/` (header, footer, navigation). You can browse every component locally at **`/dev/components/`**, which is served under `next dev` only (D-035).

## 1. Brand

- **Official logo (D-056):** the owner-supplied "Worth a Cent" logo (navy W with a gold ¢ coin and a green swoosh, then the "Worth a Cent" wordmark). It is used **only** as the supplied raster PNG files. It is never redrawn, recoloured, traced, cropped or converted to SVG, because no vector original exists. It replaces the temporary ¢ mark and the "WorthACent" text wordmark (D-029), which have been removed.
  - **Component:** `Logo` in `src/components/layout/logo.tsx`. It links to `/`, has the accessible name "WorthACent homepage", and contains the image with `alt=""` so it is announced once. `BrandLogoImage` is the image alone. All asset URLs come from `src/config/brand.ts`. Every header (desktop, tablet, mobile), the mobile menu panel, the footer, the 404 and error pages, the homepage, both previews and the showcase use it, and future pages inherit it through `SiteHeader` and `SiteFooter`.
  - **Displayed sizes** (always the 4:1 canvas, `object-contain`, explicit `width`/`height`, so there is no stretching or layout shift). These were measured in the real header at 320, 390, 768, 1024 and 1440 px:

    | Where | Below 640 px | From 640 px |
    |---|---|---|
    | Header and mobile menu | 160 × 40 | 168 × 42 |
    | Footer | 176 × 44 | 176 × 44 |

    The header stops at 168 px because a 176 px logo shrinks the signed-in desktop search at 1280 px and above (measured: 224 → 219 px).
  - **Files:** a `srcset` of the supplied `logo-400x100`, `logo-600x150` and `logo-1200x300` PNGs with a matching `sizes` attribute. Screens at 1× and 2× get the 400 px file (25 KB), 3× screens get the 600 px file, and the 1200 px file covers denser screens. The files are served unchanged (a plain `<img>`, not next/image), so the wordmark is never re-encoded. The header logo is eager with `fetchpriority="high"`, and React preloads it. The footer logo is lazy.
  - **Variants:** `tone="light"` (navy and green, for light backgrounds, used everywhere today) and `tone="dark"` (off-white wordmark, for dark backgrounds; shown in the showcase on the logo navy `#011A39`). The site's UI colours, typography and buttons are unchanged; the logo's navy, green and gold belong to the logo only.
- **Favicon, touch icons and sharing image:** see §1.1.
- **Tagline:** "Every cent counts."
- **Site description** (`src/config/site.ts`): "Coupon codes and deals with their verification history shown on each offer. When an offer has not been verified, we say so."

### 1.1 Brand asset files (D-056)

The master copies are in `worth-a-cent-brand-pack/` in the repository root. It is **not served** and is kept unchanged; its README states that the files are "PNG assets derived from the supplied raster logo; no true vector SVG is included". Only the files the website uses are copied, byte-identical, into `public/`. A unit test checks that each copy is identical, has the stated size and format, and that `public/` holds nothing else.

| Supplied file | Served at | Used for |
|---|---|---|
| `favicons/favicon.ico` (16, 24, 32, 48, 64, 128 and 256 px inside) | `/favicon.ico` | `<link rel="icon" sizes="any">`, plus the root path browsers request by default |
| `favicons/favicon-{16x16,32x32,48x48,64x64,256x256}.png` | `/brand/favicons/…` | `<link rel="icon" type="image/png" sizes>`. The 256 px file is the square high-resolution favicon for Google Search (Google recommends larger than 48 × 48) |
| `apple/apple-touch-icon-{180x180,167x167,152x152,120x120}.png` | `/brand/apple/…` | `<link rel="apple-touch-icon" sizes>`, 180 × 180 first (primary). Opaque white background as supplied |
| `logos/light/logo-{400x100,600x150,1200x300}.png` | `/brand/logos/light/…` | `Logo` / `BrandLogoImage`, light tone |
| `logos/dark/logo-{400x100,600x150,1200x300}.png` | `/brand/logos/dark/…` | `BrandLogoImage tone="dark"` (showcase; future dark sections) |
| `social/og-image-1200x630.png` | `/brand/social/og-image-1200x630.png` | Default `og:image` and `twitter:image` (`summary_large_image`), 1200 × 630, `image/png`, alt "WorthACent logo", absolute URL `https://worthacent.com/…` |
| `seo/organization-logo-512x512.png` | `/brand/seo/organization-logo-512x512.png` | Organization `logo` in structured data (`brandIdentity()`), emitted only at launch with indexing (D-053) |

**Metadata:** everything is declared once in the root layout (`src/app/layout.tsx`, `metadata.icons`, `openGraph`, `twitter`, `metadataBase` = `https://worthacent.com`). Next.js merges metadata per top-level key, so a page that sets its own `openGraph` spreads `defaultOpenGraph` first (as the homepage does) and may then replace `images` with a page-specific image. Pages that set no `openGraph` inherit the default.

**Kept in the master pack only (not served, reserved):**
- `original.png` (2172 × 724 source);
- `logos/*/logo-{240x60,320x80,800x200,2400x600}.png`;
- `icons/icon-*.png` (16 to 1024 px);
- `pwa/icon-*` and `pwa/maskable-*` (there is no web app manifest, and no PWA was approved; the maskable icons fill the full square with white, ready for a future manifest);
- `seo/organization-logo-112x112.png` (alternative);
- `social/profile-1080x1080.png` (for official social profiles; no accounts were created).

`pwa/icon-192/512`, `icons/icon-192/512` and `seo/organization-logo-512` are byte-identical in the pack, as are `icons/icon-112x112.png` and `seo/organization-logo-112x112.png`.

**Removed:** `src/app/icon.svg` (the temporary green ¢ icon), the `LogoMark` component, the text wordmark in the header and footer, and the unused create-next-app files `public/{file,globe,next,vercel,window}.svg`.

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
| Media | `MerchantLogo` (next/image, or initials when there is no logo file). Default: a square tile. `wide` (D-057): a full-width box of fixed height with padding and `object-contain`, so square marks and long wordmarks share one container and each is shown whole at its own aspect ratio (never cropped, stretched or redesigned). Profile store cards use `wide` at 56 px; offer cards keep the 44 px square tile |
| Layout | `SiteHeader` → `HeaderDesktop` + `HeaderMobile`, `SearchCombobox`, `StoresPanel`, `CategoriesPanel`, `HolidaysPanel`, `SiteFooter`, `FooterGroup`, `Logo`/`BrandLogoImage` (official logo, D-056) |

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
