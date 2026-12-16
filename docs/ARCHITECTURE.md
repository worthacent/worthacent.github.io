# WorthACent — Technical Architecture (proposed)

Status: **approved 2026-12-12; Phase 1 implemented.** Decisions are logged in [DECISIONS.md](DECISIONS.md). Production runtime: **Node 24 LTS** (D-014).

## 1. Verified environment

Inspected 2026-12-12. Versions were read from `package.json`, `node_modules` and the npm registry.

| Item | Version | Notes |
|---|---|---|
| Next.js | 16.5.1 | Scaffolded by `create-next-app`. `cacheComponents: true` and `partialPrefetching: true` are already set. |
| React / React DOM | 19.3.1 | |
| TypeScript | ^5 | `strict: true` is already on. |
| Tailwind CSS | 4.3.3 | Loaded through the `@tailwindcss/turbopack` loader in `next.config.ts`. CSS-first config (`@theme`). |
| ESLint | 10.17.0 | Flat config built from `@next/eslint-plugin-next` (used directly, as the bundled Next ESLint docs describe), `eslint-plugin-react-hooks`, `typescript-eslint`, `@eslint-react/eslint-plugin`, `eslint-plugin-jsx-a11y-x` and `eslint-plugin-import-x`. All of them support ESLint 10 (D-026). |
| Node.js (local) | 26.15.0 | Next requires >=20.9. The MongoDB driver 7.x requires >=20.19. |
| Git | Initialized, 1 commit (`Initial commit from Create Next App`) | No remote configured. |

Next.js 16 changes that affect this design (from the bundled docs in `node_modules/next/dist/docs/`):

- **Middleware is now `proxy.ts`.** It is for optimistic checks and header work only. It is not an authorization layer, and `use cache` has no effect inside it.
- **Cache Components model.** Caching is opt-in through `'use cache'` with `cacheLife` and `cacheTag`. Runtime reads (`cookies()`, `headers()`, `searchParams`, uncached DB reads) must sit behind `<Suspense>`, otherwise the build fails. `Date.now()` and random values need `connection()` or caching.
- `GET` Route Handlers follow the same prerendering model as pages.
- `'use cache: private'` exists for session-dependent data.

## 2. Candidate dependencies

Nothing below has been installed. Each install happens in the phase that needs it.

| Package | Latest checked | Why | Phase |
|---|---|---|---|
| `mongodb` (official driver) | 7.10.0 | Required by §5. No ORM: the driver plus Zod plus `$jsonSchema` validators gives typed, validated access without an abstraction layer. | 1 |
| `zod` | 4.6.7 | One schema per entity, shared by Server Actions, Route Handlers and forms. | 1 |
| `server-only` | 0.0.1 | Build-time guard so DB and secret modules can never be bundled for the client. Recommended in the Next data-security guide. | 1 |
| `vitest` | 5.1.2 | Unit and integration tests. Supports Node `>=26`. | 1 |
| `@playwright/test` | 1.66.0 | End-to-end tests, including the two-tab reveal flow (§32). | 4 (first real flow) |
| Auth library | see §6 | | 7 |
| `react-hook-form` | 7.93.0 | **Deferred.** React 19 `useActionState` with Server Actions plus Zod may be enough. Added only if form complexity calls for it. | 7 if needed |
| Charting library | not chosen | Only when real historical data exists (§22). | 9 |

Not planned: Mongoose or Prisma (ORM layer not needed), UI kits (custom design system per §6), icon fonts (inline SVG components).

## 3. Layering

```
Route (app/…/page.tsx, route.ts)    thin: parse params, call a feature, render
  └─ feature components (Server Components by default)
       └─ service  (server-only)       business rules: status derivation, verification rules, authz checks
            └─ repository (server-only) MongoDB queries only, with bounded projections and limits
                 └─ lib/db              single cached MongoClient
```

- **Validation boundary:** every Server Action and Route Handler parses input with Zod before it reaches a service. Repositories accept only typed, validated values. This closes the NoSQL-injection path because no raw objects from the request reach a query.
- **Authorization:** checked in the service layer with `requireRole(...)`, close to the data, as in the Next "Data Access Layer" pattern. `proxy.ts` may do optimistic redirects for `/admin` and `/account`, but it is never the only check.
- **DTOs:** services return plain serializable objects. Coupon codes, affiliate URLs and internal fields are never sent to the client unless that view needs them.

## 4. Proposed directory structure

This refines §29. The top-level `services/` and `repositories/` folders are merged into each feature folder, because splitting one domain across three distant folders adds navigation cost without benefit.

```text
src/
  app/
    (public)/                 public pages, shared header and footer layout
      page.tsx                homepage
      store/[slug]/…
      stores/, categories/, category/[slug]/…, deals/, deal/[slug]/ …
    (auth)/                   login, register, forgot/reset password (noindex)
    account/                  user dashboard (noindex, auth required)
    admin/                    admin dashboard (noindex, role required)
    out/                      outbound redirect Route Handlers (noindex, disallowed in robots)
    api/                      JSON endpoints (search autocomplete, votes)
    layout.tsx, globals.css, not-found.tsx, robots.ts, sitemap.ts
  components/
    ui/                       design-system primitives (Button, Input, Card, Modal, Badge, Skeleton…)
    layout/                   Header, Footer, MobileNav, Breadcrumbs
  features/
    stores/ coupons/ deals/ categories/ reviews/ search/
    submissions/ verification/ auth/ users/ articles/ affiliates/ admin/
      ├─ model.ts             Zod schemas for stored documents ('server-only', imports the driver's ObjectId)
      ├─ schema.ts            user-input schemas for forms and params (client-safe; added with each feature's UI)
      ├─ repository.ts        'server-only'
      ├─ service.ts           'server-only'
      ├─ actions.ts           'use server'
      └─ components/
  lib/
    db/        client.ts, collections.ts, indexes.ts, validators.ts
    seo/       metadata builders, JSON-LD helpers
    security/  rate-limit.ts, url-safety.ts, hashing.ts
    env.ts     Zod-validated environment variables (fails fast on startup)
    utils/
  config/      site.ts (static site constants only, such as the name; no dynamic data)
proxy.ts
scripts/       db:init (create collections, validators, indexes), dev seed of test fixtures only
tests/         unit/ integration/ e2e/
docs/
```

**Move to `src/`:** the scaffold currently uses root `app/`. Moving it now costs almost nothing and matches §29. The `@/*` path alias would change to `./src/*`.

## 5. Rendering and caching strategy

| Page type | Strategy | Invalidation |
|---|---|---|
| Homepage sections, store pages, category pages, deal pages, articles | `'use cache'` data functions with `cacheLife` and tags (`store:{id}`, `stores`, `coupons:store:{id}`, `categories`…) | Admin and moderation mutations call `revalidateTag`/`updateTag` for the affected tags (exact API to be confirmed against the bundled docs in Phase 1). |
| `?offer=` reveal | Store page shell stays cached. The modal reads `searchParams` inside `<Suspense>` and fetches only that offer. | n/a |
| Header account state | Session read in a `<Suspense>` island. The rest of the header is static. | n/a |
| Search results, account, admin | Dynamic, uncached, `noindex` | n/a |
| Time-relative text ("verified 3 days ago") | Absolute timestamps rendered on the server; relative text in a small client component | Avoids stale "X days ago" text in cached HTML |

**Expiry correctness:** a cached page could still list a coupon after it expires. Two mitigations are planned. The `cacheLife` for coupon lists stays short. The rendered list is also filtered by `expiresAt` at render time, and the reveal endpoint re-checks expiry on the server.

## 6. Authentication (decision O-4)

**Recommendation: Better Auth** (1.7.30) with its MongoDB adapter, pending a compatibility check against Next 16.5 Cache Components in Phase 7.

- It provides email/password, email verification, password reset, session cookies, built-in rate limiting and an admin/roles plugin, so security-critical code is not hand-rolled.
- The `role` field is configured as server-only (`input: false`), so users cannot set it themselves (§20).
- It creates its own collections (user, session, account, verification). DATABASE_SCHEMA.md maps our `users` fields onto them.

**Alternative:** a custom implementation with `iron-session` (9.1.1, Node >=22.13) and a password hash library. It means fewer dependencies but more code for us to secure and test.

## 7. Key flows

### Show Code (§12)
**As built in Phase 4 (D-063, refining D-009):**
1. Each Show Code control is a real link to the reveal URL: `<a href="/store/{slug}/?offer={offerId}" rel="nofollow">`, so without JavaScript the code opens in the current tab.
2. On a plain click, a small client handler calls `window.open(revealUrl, '_blank')` and, if a tab opened, sends the original tab to `/out/c/{offerId}/`.
3. If `window.open` returns `null` (popup blocked), the link is simply followed: the modal opens in the current tab, with a "Shop at {Store}" link.
4. `/out/c/{offerId}/` is a Route Handler. It validates the ID format, loads the coupon (published, not expired, store published), resolves the destination (offer affiliate link → store affiliate link → store URL), records a `click_events` row (`type: coupon_reveal`), and returns a 302. Unknown or invalid IDs redirect to the store page or return 404. User-supplied URLs are never accepted.
5. The modal fetches the code on the server for the validated offer only. Copying happens only on an explicit Copy click (`navigator.clipboard.writeText`), with a select-text fallback.

### Get Deal (§13)
`/out/d/{dealId}/` follows the same pattern without a modal and without a fake code.

### Search (§14)
Atlas Search is **not assumed**. The baseline works on any MongoDB deployment:
- `stores.searchKeys`: normalized (lowercased, diacritics stripped) name, aliases and domain variants, indexed.
- Autocomplete and the `/search/` page share one matcher (`src/features/search/match.ts`, D-065): an anchored, escaped pattern on `searchKeys` (prefix, or mid-word before the key's first "."), ranked exact > prefix > word prefix > mid-word > active coupons > name. Prefix queries use tight index bounds; mid-word queries scan the index keys (measured under 1 ms for 54 keys; re-evaluate above about 10,000 stores).
- The `$text` index over name, aliases and description is kept but not used by the results page (descriptions gave unrelated matches).
- Input is trimmed, length-capped (64 chars) and regex-escaped. Requests are debounced on the client and rate-limited on the server (API and page).
- If n-grams or Atlas Search are adopted later, only `findStoreSearchCandidates` in `features/stores/repository.ts` and the matcher change.

### Rate limiting
MongoDB-backed fixed-window counters (`rate_limits` collection with a TTL index), so limits hold across restarts and multiple instances without adding Redis. Keys are HMACs of the anonymous session ID and, only behind a verified proxy, of the client IP with a daily-rotating purpose. Raw IPs are never stored (D-023). Implemented in `lib/security/rate-limit.ts`, `lib/security/client-ip.ts` and `features/verification/vote-rate-limit.ts`.

## 8. Security baseline
- Security headers in `next.config.ts` `headers()`: HSTS (production), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors`. CSP follows the bundled `content-security-policy.md` guide; nonce vs. static policy to be decided in Phase 2 once scripts are known.
- Server Actions are protected by Next's built-in origin check. Additional CSRF tokens only where needed for Route Handlers that mutate state.
- Errors: user-facing messages are generic. Details are logged on the server only.
- Secrets: read only through `lib/env.ts` in `server-only` modules. Only explicitly public values use `NEXT_PUBLIC_`.

## 9. Trailing-slash policy
`trailingSlash: true` in `next.config.ts`, so every URL ends in `/`, matching §9. Canonicals, sitemaps and internal links are all generated with the trailing slash.

## 10. Required credentials and external services

None of these exist yet, and none will be invented.

| Need | Variable(s) | Status |
|---|---|---|
| MongoDB connection | `MONGODB_URI`, `MONGODB_DB`, `MONGODB_TEST_DB` | Configured locally in `.env.local` (Atlas), verified 2026-12-12 |
| Trusted proxy hops | `TRUSTED_PROXY_HOPS` | 0 (header ignored) until §12 is done on Hostinger |
| Site base URL | `NEXT_PUBLIC_SITE_URL` | Local value `http://localhost:3000` |
| Hashing salt for click and rate-limit keys | `HASH_SECRET` | Generated locally per environment |
| Auth secret | `BETTER_AUTH_SECRET` (or equivalent) | Phase 7 |
| Email provider | TBD | Phase 7 (O-6) |
| Image storage | TBD | Phase 7/8 (O-7) |
| Scheduled job auth | `CRON_SECRET` | When jobs are approved (expiry sweeps, daily stats) |
| Affiliate network credentials | none required for link redirects | Only if API integration is approved (§34) |

## 11. Phase 1 implementation notes (2026-12-12)
- **Repositories take a `Db` argument** (`createStore(db, …)`) instead of reaching for a global, so tests and scripts can target the isolated test database. Request code passes `await getDb()`.
- **Authorization is not in repositories.** Phase 7/8 services wrap repository calls with role checks and audit logging.
- **Two validation layers:** Zod `.strict()` on every write path, plus a collection `$jsonSchema` with shared enums. `click_events` is closed (`additionalProperties: false`) so it cannot hold personal data.
- **Scripts** run under `tsx --conditions=react-server` (D-020). Vitest aliases `server-only` to an empty module.
- **Caching:** none yet (D-019). This was verified against the bundled `getting-started/caching.md` and `revalidating.md`.

## 12. Client IP and trusted-proxy verification (D-023)

`request.ip` no longer exists in Next 15+. Without a proxy, `next start` keeps any client-sent `X-Forwarded-For` and only fills it with the socket address when it is absent, so the header is attacker-controlled. `clientIpFromForwardedFor(header, hops)` therefore:

- returns nothing when `TRUSTED_PROXY_HOPS` = 0 (the default), so votes are limited by session only;
- otherwise takes the entry `hops` positions from the **right**, the address added by the outermost trusted proxy. Entries further left are client-supplied and ignored;
- caps the header at 2048 chars, strips ports and brackets, unmaps `::ffff:` IPv4, and reduces IPv6 to /64.

**Before setting `TRUSTED_PROXY_HOPS` ≥ 1 in any environment** (to be done on Hostinger staging, with owner approval for the deployment):
1. Confirm in Hostinger's documentation or with support whether the Node.js app sits behind a reverse proxy, and how many.
2. Deploy a temporary, access-restricted diagnostic route that returns only the *number* of entries in `X-Forwarded-For` and whether the right-most entry equals the caller's known public IP. It must not log anything.
3. Request it normally, then with a forged `X-Forwarded-For: 1.2.3.4`. The proxy must **append** (the chain grows and the right-most entry is still your real IP). If it passes the forged value through as right-most, or replaces the header, do not trust it.
4. Set hops to the number of appending proxies, remove the diagnostic route, and record the result in DECISIONS.md.

## 13. UI layer (Phase 2, 2026-12-12)

- **Routes:** `app/layout.tsx` (html/body, Inter, metadata, skip link) → `app/(site)/layout.tsx` (header, `main#content`, footer) → `(site)/page.tsx`, `error.tsx`, `loading.tsx`. `app/not-found.tsx` renders its own chrome. `app/dev/components/page.dev.tsx` is the showcase; it is a route only under `next dev` (D-035).
- **Components:** `src/components/ui/` (primitives), `src/components/layout/` (header, footer, navigation). Server components by default. Client components: menus, dialog, toast, anchor tabs, search, both header halves and the footer accordion.
- **Navigation:** `src/config/navigation.ts` (routes with availability flags, D-032). `src/config/site.ts` (name, tagline, description, `indexable`).
- **Public endpoints:** `app/api/search/stores/route.ts` and `app/api/nav/stores/route.ts` delegate to `src/features/navigation/public-api.ts` (D-040). The IP rate-limit helper is `src/lib/security/request-rate-limit.ts` (D-023 rules).
- **Caching:** the footer year uses `'use cache'` + `cacheLife("days")`, which is why the static pages show a 1-day revalidate in the build output. No other caching yet (D-019).
- **Tests:** `tests/unit`, `tests/component` (jsdom), `tests/integration` (test DB), `tests/e2e/{dev,prod}` (Playwright, `playwright.config.ts`).
