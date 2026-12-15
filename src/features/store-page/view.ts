import "server-only";
/**
 * Store page view (§10, §11): request-time selection from StorePageData.
 * Pure (no I/O) and unit-tested; server-side because it reads the ranking settings. Every sentence and number comes from the
 * records in `data`; nothing is invented (§2, §22).
 */
import { DEFAULT_HOMEPAGE_SETTINGS } from "@/features/home/settings";
import { ACTIVITY_LABELS, discountHeadline } from "@/features/home/labels";
import { rankOffers, type RankCandidate } from "@/features/home/ranking";
import { displayVerificationState, successRate } from "@/features/verification/rules";
import { formatDate, formatMonthYear } from "@/lib/format";
import { amountLabelClient as amountLabel } from "./format";
import { activityKind } from "./labels";
import type { ActivityView, DealView, OfferLinks, OfferView, StoreOfferData, StorePageData, StorePageView } from "./types";

export type StoreLinks = {
  offer: (offerId: string) => OfferLinks;
  dealOut: (dealId: string) => string;
  visit: string;
};

const ms = (iso?: string) => (iso ? new Date(iso).getTime() : undefined);

export function isOfferActive(o: Pick<StoreOfferData, "startsAt" | "expiresAt">, now: Date): boolean {
  const t = now.getTime();
  return (ms(o.startsAt) ?? -Infinity) <= t && (ms(o.expiresAt) ?? Infinity) > t;
}

function discountKind(o: StoreOfferData): OfferView["discountKind"] {
  if (o.discount?.unit === "percent") return "percent";
  if (o.discount?.unit === "amount") return "amount";
  if (o.offerType === "free_shipping") return "free_shipping";
  return "other";
}

function toView(o: StoreOfferData, now: Date, rules: StorePageData["rules"], links: StoreLinks): OfferView {
  const state = displayVerificationState(
    { status: o.verification.status, lastSuccessAt: o.verification.lastSuccessAt ? new Date(o.verification.lastSuccessAt) : undefined },
    o.expiresAt ? new Date(o.expiresAt) : undefined,
    now,
    rules,
  );
  const rate = successRate(o.verification.successCount, o.verification.failureCount, rules);
  return {
    ...o,
    ...links.offer(o.offerId),
    state,
    headline: discountHeadline(o.offerType, o.discount),
    discountKind: discountKind(o),
    ...(rate ? { successRate: rate } : {}),
  };
}

const byNewest = (a: OfferView, b: OfferView) => (ms(b.createdAt) ?? 0) - (ms(a.createdAt) ?? 0) || a.offerId.localeCompare(b.offerId);

/**
 * Recommended order (Q-5, D-031): admin-featured offers first, then currently
 * verified offers by the configurable ranking (percent and dollar values are
 * never compared with each other), then out-of-date verifications, offers not
 * verified yet, and failed verifications last.
 */
export function recommendedOrder(list: OfferView[], now: Date, staleAfterDays: number): OfferView[] {
  const featured = list.filter((v) => v.featured).sort(byNewest);
  const rest = list.filter((v) => !v.featured);
  const fresh = rest.filter((v) => v.state === "verified");
  const byKey = new Map(fresh.map((v) => [v.offerId, v]));
  const candidates: RankCandidate[] = fresh.map((v) => ({
    key: v.offerId,
    storeKey: "store",
    offerType: v.offerType,
    ...(v.discount ? { discount: v.discount } : {}),
    hasMinSpend: (v.minSpend?.amountMinor ?? 0) > 0,
    appliesTo: v.appliesTo,
    hasEligibility: !!v.eligibility,
    lastSuccessAt: ms(v.verification.lastSuccessAt),
    featured: v.staffPick,
  }));
  const ranked = rankOffers(candidates, [], { ...DEFAULT_HOMEPAGE_SETTINGS.ranking, staleAfterDays }, {
    limit: candidates.length,
    now: now.getTime(),
    onePerStore: false,
  }).map((c) => byKey.get(c.key)!);
  const stale = rest.filter((v) => v.state === "stale").sort((a, b) => (ms(b.verification.lastSuccessAt) ?? 0) - (ms(a.verification.lastSuccessAt) ?? 0));
  const unverified = rest.filter((v) => v.state === "unverified").sort(byNewest);
  const failed = rest.filter((v) => v.state === "failed").sort((a, b) => (ms(b.verification.lastFailureAt) ?? 0) - (ms(a.verification.lastFailureAt) ?? 0));
  return [...featured, ...ranked, ...stale, ...unverified, ...failed];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function bestDiscounts(verified: OfferView[]) {
  let bestPercent: number | undefined;
  let bestAmount: { amountMinor: number; currency: "USD" } | undefined;
  for (const v of verified) {
    if (v.discount?.unit === "percent" && (bestPercent === undefined || v.discount.value > bestPercent)) bestPercent = v.discount.value;
    if (v.discount?.unit === "amount" && (!bestAmount || v.discount.amountMinor > bestAmount.amountMinor)) {
      bestAmount = { amountMinor: v.discount.amountMinor, currency: v.discount.currency };
    }
  }
  return { bestPercent, bestAmount };
}


export function selectStorePageView(data: StorePageData, opts: { now: Date; links: StoreLinks }): StorePageView {
  const { now, links } = opts;
  const { store, rules } = data;
  const name = store.name;

  const views = recommendedOrder(
    data.offers.filter((o) => isOfferActive(o, now)).map((o) => toView(o, now, rules, links)),
    now,
    rules.staleAfterDays,
  );
  const deals: DealView[] = data.deals
    .filter((d) => (ms(d.expiresAt) ?? Infinity) > now.getTime())
    .map((d) => ({
      ...d,
      outHref: links.dealOut(d.dealId),
      headline: d.discountPercent !== undefined ? `${d.discountPercent}% OFF` : d.price?.saleMinor !== undefined ? amountLabel({ amountMinor: d.price.saleMinor, currency: d.price.currency }) : "DEAL",
    }));

  const verifiedAll = views.filter((v) => v.state === "verified");
  const best = views.find((v) => v.featured) ?? verifiedAll[0];
  const without = (list: OfferView[]) => list.filter((v) => v !== best);
  const codes = views.filter((v) => v.hasCode);
  const codeless = views.filter((v) => !v.hasCode);

  const { bestPercent, bestAmount } = bestDiscounts(verifiedAll);
  const times = [
    ...views.flatMap((v) => [ms(v.createdAt), ms(v.verification.lastSuccessAt), ms(v.verification.lastFailureAt)]),
    ...deals.map((d) => ms(d.createdAt)),
  ].filter((t): t is number => t !== undefined && t <= now.getTime());
  const lastUpdated = times.length ? new Date(Math.max(...times)).toISOString() : undefined;

  const stats = {
    active: views.length + deals.length,
    codes: codes.length,
    deals: codeless.length + deals.length,
    verified: verifiedAll.length,
    ...(bestPercent !== undefined ? { bestPercent } : {}),
    ...(bestAmount ? { bestAmount } : {}),
    ...(lastUpdated ? { lastUpdated } : {}),
  };

  // H1 (§10): the month only when there are offers, so an empty page does not look recently checked.
  const h1 = `${name} Coupon Codes & Promo Codes${stats.active > 0 ? ` — ${formatMonthYear(now)}` : ""}`;

  const window = `the last ${plural(rules.staleAfterDays, "day")}`;
  const bestParts = [bestPercent !== undefined ? `${bestPercent}% off` : undefined, bestAmount ? `${amountLabel(bestAmount)} off` : undefined].filter(Boolean);
  const lastSuccess = Math.max(0, ...verifiedAll.map((v) => ms(v.verification.lastSuccessAt) ?? 0));
  let answer: string;
  if (stats.active === 0) {
    answer = `There are no active ${name} coupon codes or deals on WorthACent right now. This page lists only offers we have published, each with its verification status.`;
  } else {
    answer = `WorthACent lists ${plural(stats.active, "active offer")} for ${name}: ${plural(stats.codes, "coupon code")} and ${plural(stats.deals, "deal")}.`;
    answer +=
      stats.verified > 0
        ? ` ${stats.verified} ${stats.verified === 1 ? "was" : "were"} verified within ${window}.`
        : ` None has been verified within ${window}.`;
    if (bestParts.length === 1) answer += ` The best verified discount is ${bestParts[0]}.`;
    if (bestParts.length === 2) answer += ` The best verified discounts are ${bestParts[0]} and ${bestParts[1]}.`;
    if (lastSuccess > 0) answer += ` Last successful check: ${formatDate(new Date(lastSuccess))}.`;
  }

  const ordered = [...(best ? [best] : []), ...without(codes), ...without(codeless)];
  const topOffers = ordered.slice(0, 3).map((v) => ({ offerId: v.offerId, label: `${v.headline}: ${v.title}` }));

  const activeIds = new Set(views.map((v) => v.offerId));
  const activity: ActivityView[] = data.activity.map((e, i) => {
    const kind = activityKind(e);
    return {
      key: `${e.offerId}-${e.at}-${i}`,
      at: e.at,
      offerTitle: e.offerTitle,
      ...(activeIds.has(e.offerId) ? { revealHref: links.offer(e.offerId).revealHref } : {}),
      text: ACTIVITY_LABELS[kind].text,
      positive: e.result === "success",
    };
  });

  const faqs: StorePageView["faqs"] = [];
  const verifiedCodes = codes.filter((v) => v.state === "verified").length;
  faqs.push({
    question: `Does ${name} have a coupon code right now?`,
    answer:
      stats.codes > 0
        ? `Yes. WorthACent lists ${plural(stats.codes, `active ${name} coupon code`)}${verifiedCodes > 0 ? `, and ${verifiedCodes} of them ${verifiedCodes === 1 ? "was" : "were"} verified within ${window}` : ""}. Click Show Code on an offer to see its code.`
        : `WorthACent has no active ${name} coupon codes right now.${stats.deals > 0 ? ` There ${stats.deals === 1 ? "is" : "are"} ${plural(stats.deals, "deal")} that ${stats.deals === 1 ? "needs" : "need"} no code.` : ""}`,
  });
  faqs.push({
    question: `How do I use ${name} promo codes?`,
    answer: `Click Show Code. The code opens in a new WorthACent tab, and ${store.domain ?? name} opens in the original tab. Copy the code, add items to your cart, and enter the code in the promo code box at checkout. Check the offer's conditions first, such as a minimum order or eligible products.`,
  });
  faqs.push({
    question: `Are the ${name} coupons on WorthACent verified?`,
    answer: `Each offer shows its own status. "Verified" means the offer passed a trusted check within ${window}: a check by the WorthACent team, a confirmation from the merchant, or a shopper's checkout report whose evidence we reviewed. Answers to "Did this code work?" are shown separately and never count as verification.${stats.active > 0 ? ` Right now ${stats.verified} of ${plural(stats.active, `active ${name} offer`)} ${stats.verified === 1 ? "is" : "are"} verified.` : ""}`,
  });
  if (store.domain) {
    faqs.push({
      question: `What is ${name}'s official website?`,
      answer: `${name}'s official website is ${store.domain}. The Visit Store button on this page opens it.`,
    });
  }

  return {
    store,
    visitHref: links.visit,
    categories: data.categories,
    h1,
    answer,
    ...(best ? { best } : {}),
    verified: without(codes.filter((v) => v.state === "verified")),
    other: without(codes.filter((v) => v.state !== "verified")),
    codelessOffers: without(codeless),
    deals,
    expired: data.expired.map((o) => ({ ...toView(o, now, rules, links), state: "expired" as const })),
    stats,
    topOffers,
    activity,
    related: data.related,
    faqs,
    rules,
  };
}

/** Production links (D-009, D-063). Show Code's href is the reveal URL; JavaScript adds the two-tab flow. */
export function productionStoreLinks(store: { slug: string; publicId: string }): StoreLinks {
  return {
    offer: (offerId) => ({ revealHref: `/store/${store.slug}/?offer=${offerId}`, outHref: `/out/c/${offerId}/` }),
    dealOut: (dealId) => `/out/d/${dealId}/`,
    visit: `/out/s/${store.publicId}/`,
  };
}
