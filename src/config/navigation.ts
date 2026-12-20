/**
 * Central navigation config (D-032). The header, mobile menu and footer read
 * only from here.
 *
 * ROUTE AVAILABILITY: a route is `true` only once its page exists and works in
 * production. Links to unavailable routes are never rendered in production;
 * the development-only showcase can preview them with `includePlanned`.
 * Flip a flag in the same change that ships the page.
 */
/** Paths follow MASTER_PROMPT §9 exactly. */
export const ROUTES = {
  home: { href: "/", available: true },
  stores: { href: "/stores/", available: true }, // Phase 5 (D-066)
  storesLetter: { href: "/stores/{letter}/", available: true }, // Phase 5 (D-066)
  store: { href: "/store/{slug}/", available: true }, // Phase 4 (D-063)
  categories: { href: "/categories/", available: true }, // Phase 5 (D-066)
  category: { href: "/category/{slug}/", available: true }, // Phase 5 (D-066)
  subcategory: { href: "/category/{slug}/{subcategory}/", available: true }, // Phase 5 (D-066)
  deals: { href: "/deals/", available: true }, // Phase 6 (D-069)
  deal: { href: "/deal/{slug}/", available: true }, // Phase 6 (D-069)
  storeReviews: { href: "/store/{slug}/reviews/", available: true }, // Phase 7 (D-071)
  blog: { href: "/blog/", available: true }, // Phase 8E (D-047, D-081): 404 until a genuine article is published
  blogPost: { href: "/blog/{slug}/", available: true }, // Phase 8E (D-047, D-081)
  research: { href: "/research/", available: true }, // Phase 8E (D-047, D-081): 404 until a research article is published
  author: { href: "/author/{slug}/", available: true }, // Phase 8E (D-047, D-081)
  holidays: { href: "/holidays/", available: true }, // Phase 6 (D-069)
  holiday: { href: "/holidays/{slug}/", available: true }, // Phase 6 (D-069)
  studentDiscounts: { href: "/student-discounts/", available: true }, // Phase 6 (D-069)
  militaryDiscounts: { href: "/military-discounts/", available: true }, // Phase 6 (D-069)
  search: { href: "/search/", available: true }, // Phase 5 (D-065)
  signIn: { href: "/login/", available: true }, // Phase 7 (D-071)
  account: { href: "/account/", available: true }, // Phase 7 (D-071)
  accountProfile: { href: "/account/profile/", available: true }, // Phase 7 (D-071)
  register: { href: "/register/", available: true }, // Phase 7 (D-071)
  accountSaved: { href: "/account/saved/", available: true }, // Phase 7 (D-071)
  accountCoupons: { href: "/account/coupons/", available: true }, // Phase 7 (D-071)
  accountDeals: { href: "/account/deals/", available: true }, // Phase 7 (D-071)
  accountReviews: { href: "/account/reviews/", available: true }, // Phase 7 (D-071)
  accountNotifications: { href: "/account/notifications/", available: true }, // Phase 7 (D-071)
  submitDeal: { href: "/submit-deal/", available: true }, // Phase 7 (D-071)
  submitReview: { href: "/submit-review/", available: true }, // Phase 7 (D-071)
  submitCoupon: { href: "/submit-coupon/", available: true }, // Phase 7 (D-071)
  howWeVerify: { href: "/how-we-verify/", available: false }, // §28, needs owner text
  affiliateDisclosure: { href: "/affiliate-disclosure/", available: false }, // §28
  about: { href: "/about/", available: false }, // §28
  contact: { href: "/contact/", available: false }, // §28
  privacy: { href: "/privacy-policy/", available: false }, // §28
  terms: { href: "/terms-and-conditions/", available: false }, // §28
} as const satisfies Record<string, { href: string; available: boolean }>;

export type RouteId = keyof typeof ROUTES;

export type NavOptions = {
  /** Show planned routes too. ONLY the development showcase passes true. */
  includePlanned?: boolean;
};

export function isRouteShown(id: RouteId, opts: NavOptions = {}): boolean {
  return ROUTES[id].available || opts.includePlanned === true;
}

/** Fills `{param}` placeholders. Values must already be URL-safe (slugs, letters). */
export function routeHref(id: RouteId, params: Record<string, string> = {}): string {
  return ROUTES[id].href.replace(/\{(\w+)\}/g, (_m, key: string) => {
    const value = params[key];
    if (!value || !/^[a-z0-9-]+$/.test(value)) throw new Error(`routeHref(${id}): invalid "${key}"`);
    return value;
  });
}

/**
 * Development previews (includePlanned) render FICTIONAL sample stores,
 * categories and deals, whose slugs do not exist in production. Their links
 * open the matching development preview instead of a production URL that
 * would show "not found". Production never passes includePlanned.
 */
const PREVIEW_DESTINATIONS = {
  store: "/dev/store/",
  storeReviews: "/dev/store/",
  category: "/dev/directory/?view=category",
  subcategory: "/dev/directory/?view=subcategory",
  deal: "/dev/deals/?view=deal",
} as const;

/** Link to a store, category or deal page (or, in previews, to its development preview). */
export function entityHref(id: keyof typeof PREVIEW_DESTINATIONS, params: Record<string, string>, opts: NavOptions = {}): string {
  return opts.includePlanned ? PREVIEW_DESTINATIONS[id] : routeHref(id, params);
}

export type NavLink = { id: RouteId; label: string; href: string };

const SUBMIT_ITEMS: { id: RouteId; label: string; icon: "deal" | "review" | "coupon" }[] = [
  { id: "submitDeal", label: "Add a Hot Deal", icon: "deal" },
  { id: "submitReview", label: "Write a Review", icon: "review" },
  { id: "submitCoupon", label: "Submit a Coupon", icon: "coupon" },
];

/** Submit + menu, in the order MASTER_PROMPT §7 requires. */
export function submitLinks(opts: NavOptions = {}) {
  return SUBMIT_ITEMS.filter((i) => isRouteShown(i.id, opts)).map((i) => ({ ...i, href: ROUTES[i.id].href }));
}

export type PrimaryNavId = "stores" | "categories" | "deals" | "holidays";
const PRIMARY: { id: PrimaryNavId; label: string; menu: boolean }[] = [
  { id: "stores", label: "Stores", menu: true },
  { id: "categories", label: "Categories", menu: true },
  { id: "deals", label: "Deals", menu: false },
  { id: "holidays", label: "Holidays", menu: true },
];

export function primaryNav(opts: NavOptions = {}) {
  return PRIMARY.filter((i) => isRouteShown(i.id, opts)).map((i) => ({ ...i, href: ROUTES[i.id].href }));
}

/** Footer link groups. Empty groups are dropped. */
export function footerGroups(opts: NavOptions = {}) {
  const groups: { title: string; links: { id: RouteId; label: string }[] }[] = [
    { title: "Stores", links: [{ id: "stores", label: "All stores A–Z" }] },
    { title: "Categories", links: [{ id: "categories", label: "All categories" }] },
    {
      title: "Savings",
      links: [
        { id: "deals", label: "Hot deals" },
        { id: "holidays", label: "Holidays" },
        { id: "studentDiscounts", label: "Student discounts" },
        { id: "militaryDiscounts", label: "Military discounts" },
        { id: "submitCoupon", label: "Submit a coupon" },
      ],
    },
    {
      title: "Trust & Company",
      links: [
        { id: "howWeVerify", label: "How we verify" },
        { id: "affiliateDisclosure", label: "Affiliate disclosure" },
        { id: "about", label: "About" },
        { id: "contact", label: "Contact" },
        { id: "privacy", label: "Privacy" },
        { id: "terms", label: "Terms" },
      ],
    },
  ];
  return groups
    .map((g) => ({
      title: g.title,
      links: g.links.filter((l) => isRouteShown(l.id, opts)).map((l) => ({ ...l, href: ROUTES[l.id].href })),
    }))
    .filter((g) => g.links.length > 0);
}

/** Signed-in account menu (Phase 7, D-071). Staff also see the moderation queue. */
export function accountLinks(opts: NavOptions = {}) {
  const items: { id: RouteId; label: string }[] = [
    { id: "account", label: "My account" },
    { id: "accountProfile", label: "Profile & security" },
    { id: "accountSaved", label: "Saved" },
    { id: "accountCoupons", label: "My coupons" },
    { id: "accountDeals", label: "My deals" },
    { id: "accountReviews", label: "My reviews" },
    { id: "accountNotifications", label: "Notifications" },
  ];
  return items.filter((i) => isRouteShown(i.id, opts)).map((i) => ({ ...i, href: ROUTES[i.id].href }));
}

/** Directory letters, matching `directoryBucket()` ("0-9" is shown as "#"). */
export const DIRECTORY_LETTERS = [..."abcdefghijklmnopqrstuvwxyz", "0-9"] as const;
export const letterLabel = (bucket: string) => (bucket === "0-9" ? "#" : bucket.toUpperCase());
/** Accessible name for a letter control; contains the visible character (WCAG 2.5.3). */
export const letterA11yLabel = (bucket: string) =>
  bucket === "0-9" ? "Stores starting with # (a number)" : `Stores starting with ${letterLabel(bucket)}`;
