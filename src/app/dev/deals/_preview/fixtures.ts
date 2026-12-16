/**
 * DEVELOPMENT-ONLY deal, holiday and special discount fixtures (Phase 6).
 * - Every store is a FICTIONAL "Sample" merchant on the reserved ".example"
 *   TLD; every deal and coupon title says "Sample". No logos or product
 *   photos: initials and original generated visuals only.
 * - Never imported by production code and never written to MongoDB (this
 *   folder is compiled only under `next dev`, see next.config.ts).
 * - The directory applies the PRODUCTION filter, sort and page rules
 *   (features/deal-pages/filters.ts) to the sample list, so they can be
 *   reviewed with realistic volumes.
 */
import type { CouponCardData, DealCardData, StoreCardData, StoreSummary } from "@/features/home/types";
import { DEALS_PAGE_SIZE, priceBucket, type DealFilters } from "@/features/deal-pages/filters";
import { holidayDirectory, holidayPageShell } from "@/features/deal-pages/holiday-view";
import type { AudiencePageData, DealPageData, DealsDirectoryData, HolidayDirectoryData, HolidayPageData } from "@/features/deal-pages/types";
import type { Audience } from "@/features/occasions/model";

const H = 3_600_000;
const D = 24 * H;

const STORES = ["Sample Outfitters", "Sample Electronics", "Sample Home Goods", "Sample Beauty Co", "Sample Outdoor Supply", "Sample Kitchen Works"] as const;
const CATEGORIES = [
  { name: "Sample Apparel", slug: "sample-apparel" },
  { name: "Sample Electronics", slug: "sample-electronics" },
  { name: "Sample Home", slug: "sample-home" },
  { name: "Sample Beauty", slug: "sample-beauty" },
] as const;
const PRODUCTS = [
  { title: "running jacket", icon: "shirt", store: 0, cat: 0 },
  { title: "wireless headphones", icon: "headphones", store: 1, cat: 1 },
  { title: "linen sofa cover", icon: "sofa", store: 2, cat: 2 },
  { title: "skincare bundle", icon: "sparkles", store: 3, cat: 3 },
  { title: "travel backpack", icon: "backpack", store: 4, cat: 0 },
  { title: "coffee grinder", icon: "coffee", store: 5, cat: 2 },
  { title: "smartwatch", icon: "watch", store: 1, cat: 1 },
  { title: "desk lamp", icon: "lamp", store: 2, cat: 2 },
] as const;

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function store(i: number): StoreSummary {
  const name = STORES[i];
  return { id: `sample-store-${i}`, name, slug: slugify(name), domain: `${slugify(name)}.example` };
}

function storeCard(i: number): StoreCardData {
  const s = store(i);
  return { ...s, activeCoupons: 3 + i, verifiedCoupons: i % 3, featured: false, ...(i % 3 ? { bestOfferLabel: "15% off", lastVerifiedAt: new Date(Date.now() - (i + 2) * H).toISOString() } : {}) };
}

/** 60 sample deals: varied prices, some without an original price (no discount) and some without an end date. */
function sampleDeal(n: number, now: number): DealCardData & { categorySlug: string; storeIndex: number } {
  const p = PRODUCTS[n % PRODUCTS.length];
  const sale = 900 + ((n * 3_917) % 30_000);
  const hasOriginal = n % 6 !== 5;
  const original = hasOriginal ? Math.round(sale / (0.4 + ((n * 7) % 55) / 100)) : undefined;
  return {
    id: `SmplDeal${String(n).padStart(4, "0")}`,
    slug: `sample-deal-${n}`,
    title: `Sample deal ${n}: ${p.title}`,
    productName: `Sample product ${n}: ${p.title}`,
    store: store(p.store),
    image: { kind: "placeholder", seed: n * 11, icon: p.icon },
    currency: "USD",
    saleMinor: sale,
    ...(original !== undefined && original > sale ? { originalMinor: original, discountPercent: Math.floor(((original - sale) / original) * 100) } : {}),
    labels: n % 9 === 0 ? ["Hot"] : n % 10 === 0 ? ["Editor's pick"] : [],
    publishedAt: new Date(now - n * 3 * H).toISOString(),
    ...(n % 4 === 3 ? {} : { expiresAt: new Date(now + ((n % 12) + 1) * D).toISOString() }),
    categorySlug: CATEGORIES[p.cat].slug,
    storeIndex: p.store,
  };
}

function allDeals(now: number) {
  return Array.from({ length: 60 }, (_, i) => sampleDeal(i + 1, now));
}

function strip(d: ReturnType<typeof sampleDeal>): DealCardData {
  const card: DealCardData & { categorySlug?: string; storeIndex?: number } = { ...d };
  delete card.categorySlug;
  delete card.storeIndex;
  return card;
}

/** The production rules (queries.ts loadDealsDirectory) applied in memory. Null where production returns not found. */
export function sampleDealsDirectory(nowDate: Date, f: DealFilters, empty: boolean): DealsDirectoryData | null {
  const now = nowDate.getTime();
  const deals = empty ? [] : allDeals(now);
  const storeOpt = STORES.map((_, i) => store(i)).find((s) => s.slug === f.store);
  const cat = CATEGORIES.find((c) => c.slug === f.category);
  if ((f.store && !storeOpt) || (f.category && !cat)) return null;
  let rows = deals.filter(
    (d) =>
      (!storeOpt || d.store.slug === storeOpt.slug) &&
      (!cat || d.categorySlug === cat.slug) &&
      (!f.price || (d.saleMinor !== undefined && d.saleMinor >= priceBucket(f.price).min && (priceBucket(f.price).max === undefined || d.saleMinor < priceBucket(f.price).max!))) &&
      (!f.discount || (d.discountPercent ?? 0) >= f.discount),
  );
  const missingLast = (v: number | undefined, dir: 1 | -1) => (v === undefined ? Infinity : dir * v);
  const sorters: Record<DealFilters["sort"], (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    latest: (a, b) => b.publishedAt.localeCompare(a.publishedAt),
    discount: (a, b) => missingLast(a.discountPercent, -1) - missingLast(b.discountPercent, -1),
    "price-low": (a, b) => missingLast(a.saleMinor, 1) - missingLast(b.saleMinor, 1),
    "price-high": (a, b) => missingLast(a.saleMinor, -1) - missingLast(b.saleMinor, -1),
    ending: (a, b) => missingLast(a.expiresAt ? Date.parse(a.expiresAt) : undefined, 1) - missingLast(b.expiresAt ? Date.parse(b.expiresAt) : undefined, 1),
  };
  rows = [...rows].sort((a, b) => sorters[f.sort](a, b) || b.publishedAt.localeCompare(a.publishedAt));
  const pageCount = Math.max(1, Math.ceil(rows.length / DEALS_PAGE_SIZE));
  if (f.page > pageCount) return null;
  const unfiltered = !f.store && !f.category && !f.price && !f.discount;
  const count = <K extends string>(key: (d: (typeof deals)[number]) => K) => deals.reduce((m, d) => m.set(key(d), (m.get(key(d)) ?? 0) + 1), new Map<K, number>());
  const byStore = count((d) => d.store.slug);
  const byCat = count((d) => d.categorySlug);
  return {
    filters: f,
    store: storeOpt ? { name: storeOpt.name, slug: storeOpt.slug } : null,
    category: cat ? { name: cat.name, slug: cat.slug } : null,
    deals: rows.slice((f.page - 1) * DEALS_PAGE_SIZE, f.page * DEALS_PAGE_SIZE).map(strip),
    total: rows.length,
    pageCount,
    hottest: unfiltered && f.page === 1 ? deals.filter((d) => d.labels.length > 0).slice(0, 8).map(strip) : [],
    storeOptions: STORES.map((_, i) => store(i))
      .filter((s) => byStore.has(s.slug))
      .map((s) => ({ name: s.name, slug: s.slug, count: byStore.get(s.slug)! }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    categoryOptions: CATEGORIES.filter((c) => byCat.has(c.slug)).map((c) => ({ ...c, count: byCat.get(c.slug)! })),
  };
}

function sampleCoupon(i: number, now: number, title: string): CouponCardData {
  return {
    offerId: `SmplDealCpn${String(i).padStart(2, "0")}`,
    store: store(i % STORES.length),
    offerType: i % 2 ? "fixed" : "percent",
    discount: i % 2 ? { unit: "amount", amountMinor: 1_000, currency: "USD" } : { unit: "percent", value: 15 + i },
    title,
    hasCode: i % 3 !== 2,
    verification: i % 3 === 1 ? "unverified" : "verified",
    ...(i % 3 === 1 ? {} : { lastSuccessAt: new Date(now - (i + 1) * H).toISOString() }),
    appliesTo: "storewide",
    pinned: false,
    staffPick: false,
  };
}

/** One sample deal page; `expired` shows the ended-deal state. */
export function sampleDealPage(nowDate: Date, expired: boolean): DealPageData {
  const now = nowDate.getTime();
  const d = strip(sampleDeal(2, now));
  return {
    deal: {
      ...d,
      title: "Sample deal: wireless headphones with noise cancelling",
      productName: "Sample over-ear wireless headphones",
      image: { kind: "placeholder", seed: 22, icon: "headphones" },
      publicId: "SmplDealPage01",
      description:
        "Sample description. Over-ear wireless headphones with active noise cancelling and a carrying case. This text is a development fixture that shows how a deal description wraps across several lines on desktop, tablet and mobile.",
      reasons: "Sample note from the team: the listed price is below the store's usual listed price for this model.",
      images: [],
      saleMinor: 8_999,
      originalMinor: 14_999,
      discountPercent: 40,
      amountOffMinor: 6_000,
      labels: ["Hot"],
      ...(expired
        ? { publishedAt: new Date(now - 12 * D).toISOString(), expiresAt: new Date(now - 2 * D).toISOString() }
        : { expiresAt: new Date(now + 5 * D).toISOString() }),
      state: expired ? "expired" : "active",
    },
    store: { name: store(1).name, slug: store(1).slug, domain: store(1).domain!, publicId: "SmplStore0001" },
    coupon: expired ? null : { offerId: "SmplDealCpn01", title: "Sample coupon: extra $10 off orders over $75", hasCode: true, verification: "verified", lastSuccessAt: new Date(now - 3 * H).toISOString() },
    categories: [{ name: CATEGORIES[1].name, slug: CATEGORIES[1].slug }],
    occasions: [
      { name: "Black Friday", slug: "black-friday" },
      { name: "Cyber Monday", slug: "cyber-monday" },
    ],
    relatedDeals: allDeals(now)
      .filter((x) => x.storeIndex === 1)
      .slice(0, 4)
      .map(strip),
    relatedStores: [0, 2, 4].map(storeCard),
  };
}

/** Sample offer counts on a few occasions; the dates are the real calculated calendar. */
const SAMPLE_COUNTS = new Map([
  ["black-friday", 12],
  ["cyber-monday", 7],
  ["christmas", 9],
  ["back-to-school", 4],
]);

export function sampleHolidayDirectory(nowDate: Date, empty: boolean): HolidayDirectoryData {
  return holidayDirectory(nowDate, empty ? new Map() : SAMPLE_COUNTS);
}

export function sampleHolidayPage(nowDate: Date, slug: string, empty: boolean): HolidayPageData | null {
  const shell = holidayPageShell(slug, nowDate, empty ? new Map() : SAMPLE_COUNTS);
  if (!shell) return null;
  const now = nowDate.getTime();
  const has = !empty && SAMPLE_COUNTS.has(slug);
  return {
    ...shell,
    coupons: has ? [0, 1, 2].map((i) => sampleCoupon(i, now, `Sample coupon ${i + 1} for ${shell.holiday.name}`)) : [],
    deals: has ? allDeals(now).slice(0, 8).map(strip) : [],
  };
}

export function sampleAudiencePage(nowDate: Date, audience: Audience, empty: boolean): AudiencePageData {
  const now = nowDate.getTime();
  const who = audience === "student" ? "students" : "military members";
  return {
    audience,
    coupons: empty ? [] : [3, 4, 5].map((i) => sampleCoupon(i, now, `Sample coupon: ${10 + i}% off for ${who}`)),
    deals: empty ? [] : allDeals(now).slice(10, 14).map(strip),
  };
}
