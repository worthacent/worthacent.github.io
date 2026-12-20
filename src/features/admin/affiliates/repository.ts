import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isSafeDestinationUrl } from "@/lib/security/url";
import { AFFILIATE_NETWORK_HOSTS } from "@/config/affiliate-networks";
import { affiliateLinkDocSchema, type AffiliateLinkDoc } from "@/features/affiliates/model";
import { PAGE_SIZE } from "@/features/admin/catalog/shared";
import { CLICK_WINDOW_DAYS as CLICK_RETENTION_DAYS } from "@/features/admin/dashboard";

/**
 * Affiliate links in the admin area (Phase 8C, D-079). Administrators and
 * super administrators only (`affiliate.manage`).
 *
 * - Scope: a link belongs to a store, and optionally to ONE coupon or deal of
 *   that store. The scope is fixed when the link is created.
 * - At most one active link per scope: activating a link points the store,
 *   coupon or deal at it (`affiliateLinkId`) and deactivates the others in the
 *   same scope. Deactivating clears the pointer, and outbound redirects fall
 *   back to the merchant destinations (features/outbound/service.ts).
 * - Destinations: HTTPS public hosts only (isSafeDestinationUrl), and the host
 *   must be the merchant's own domain or a host in AFFILIATE_NETWORK_HOSTS,
 *   which stays empty until the owner decides the networks (O-9). The server
 *   never fetches the URL.
 * - Click counts come from click_events only (kept CLICK_RETENTION_DAYS days).
 *   Revenue and conversions are not shown: no network data exists.
 */

export type LinkScope = { kind: "store" } | { kind: "coupon"; couponId: ObjectId; label: string } | { kind: "deal"; dealId: ObjectId; label: string };

export const TRACKING_PARAM_MAX = 20;
const PARAM_KEY = /^[A-Za-z0-9_.-]{1,40}$/;

/** "key=value" lines → pairs. Errors name the line. */
export function parseTrackingParams(raw: string): { ok: true; params: [string, string][] } | { ok: false; message: string } {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > TRACKING_PARAM_MAX) return { ok: false, message: `Use at most ${TRACKING_PARAM_MAX} tracking parameters.` };
  const params: [string, string][] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const eq = line.indexOf("=");
    const key = (eq === -1 ? line : line.slice(0, eq)).trim();
    const value = eq === -1 ? "" : line.slice(eq + 1).trim();
    if (!PARAM_KEY.test(key)) return { ok: false, message: `"${line.slice(0, 40)}" is not a valid parameter. Use name=value, with letters, numbers, _ . - in the name.` };
    if (value.length > 200 || /\p{Cc}/u.test(value)) return { ok: false, message: `The value of "${key}" is too long or contains control characters.` };
    if (seen.has(key)) return { ok: false, message: `"${key}" is listed twice.` };
    seen.add(key);
    params.push([key, value]);
  }
  return { ok: true, params };
}

/** Base URL plus tracking parameters (a parameter overrides the same name in the base URL). */
export function buildAffiliateUrl(base: string, params: [string, string][]): string | null {
  let url: URL;
  try {
    url = new URL(base.trim());
  } catch {
    return null;
  }
  for (const [k, v] of params) url.searchParams.set(k, v);
  return url.toString();
}

/** A stored URL split back into the form's base URL and parameter lines. */
export function splitAffiliateUrl(stored: string): { base: string; params: string } {
  try {
    const url = new URL(stored);
    const params = [...url.searchParams.entries()].map(([k, v]) => `${k}=${v}`).join("\n");
    url.search = "";
    return { base: url.toString(), params };
  } catch {
    return { base: stored, params: "" };
  }
}

export type DestinationCheck = { ok: true } | { ok: false; message: string };

export function checkAffiliateDestination(url: string, merchantDomain: string | undefined, networkHosts: readonly string[] = AFFILIATE_NETWORK_HOSTS): DestinationCheck {
  if (!isSafeDestinationUrl(url)) return { ok: false, message: "Use a full https:// address on a public website (no IP addresses, local names or passwords in the link)." };
  const host = new URL(url).hostname.toLowerCase();
  const bare = host.replace(/^www\./, "");
  const domain = (merchantDomain ?? "").toLowerCase().replace(/^www\./, "");
  if (domain && (bare === domain || bare.endsWith(`.${domain}`))) return { ok: true };
  if (networkHosts.map((h) => h.toLowerCase()).includes(host)) return { ok: true };
  return {
    ok: false,
    message: networkHosts.length
      ? `The link must be on the merchant's website${domain ? ` (${domain})` : ""} or on an approved affiliate network host.`
      : `The link must be on the merchant's website${domain ? ` (${domain})` : ""}. No affiliate network hosts are approved yet (owner decision O-9).`,
  };
}

/* --------------------------------- reading -------------------------------- */

export type AffiliateListQuery = { store?: string; active?: string; scope?: string; page?: number };
export type AffiliateRow = {
  id: string;
  storeName: string;
  storeSlug: string;
  scope: "store" | "coupon" | "deal";
  scopeLabel: string;
  network: string;
  host: string;
  active: boolean;
  inUse: boolean;
  clicks30: number;
  clicksRetained: number;
  updatedAt: Date;
};

const DAY = 86_400_000;

export async function clickCounts(db: Db, ids: ObjectId[], now = new Date()): Promise<Map<string, { last30: number; retained: number }>> {
  if (!ids.length) return new Map();
  const since30 = new Date(now.getTime() - 30 * DAY);
  const sinceRetained = new Date(now.getTime() - CLICK_RETENTION_DAYS * DAY);
  const rows = await col(db, "click_events")
    .aggregate<{ _id: ObjectId; retained: number; last30: number }>([
      { $match: { affiliateLinkId: { $in: ids }, createdAt: { $gte: sinceRetained } } },
      { $group: { _id: "$affiliateLinkId", retained: { $sum: 1 }, last30: { $sum: { $cond: [{ $gte: ["$createdAt", since30] }, 1, 0] } } } },
    ])
    .toArray();
  return new Map(rows.map((r) => [r._id.toHexString(), { last30: r.last30, retained: r.retained }]));
}

async function scopeLabels(db: Db, links: AffiliateLinkDoc[]) {
  const couponIds = links.flatMap((l) => (l.couponId ? [l.couponId] : []));
  const dealIds = links.flatMap((l) => (l.dealId ? [l.dealId] : []));
  const [coupons, deals] = await Promise.all([
    couponIds.length ? col(db, "coupons").find({ _id: { $in: couponIds } }, { projection: { offerId: 1, title: 1, affiliateLinkId: 1 } }).toArray() : [],
    dealIds.length ? col(db, "deals").find({ _id: { $in: dealIds } }, { projection: { publicId: 1, title: 1, affiliateLinkId: 1 } }).toArray() : [],
  ]);
  return {
    coupons: new Map(coupons.map((c) => [c._id.toHexString(), c])),
    deals: new Map(deals.map((d) => [d._id.toHexString(), d])),
  };
}

export async function listAffiliateLinks(db: Db, query: AffiliateListQuery, now = new Date()) {
  const filter: Filter<AffiliateLinkDoc> = {};
  if (query.active === "active") filter.active = true;
  if (query.active === "inactive") filter.active = false;
  if (query.scope === "store") Object.assign(filter, { couponId: { $exists: false }, dealId: { $exists: false } });
  if (query.scope === "coupon") filter.couponId = { $exists: true };
  if (query.scope === "deal") filter.dealId = { $exists: true };
  if (query.store) {
    const s = await col(db, "stores").findOne({ slug: query.store.toLowerCase() }, { projection: { _id: 1 } });
    filter.storeId = s?._id ?? new ObjectId("000000000000000000000000");
  }
  const total = await col(db, "affiliate_links").countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const links = await col(db, "affiliate_links").find(filter).sort({ updatedAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray();
  const storeIds = [...new Set(links.map((l) => l.storeId.toHexString()))].map((h) => new ObjectId(h));
  const [stores, labels, clicks] = await Promise.all([
    col(db, "stores").find({ _id: { $in: storeIds } }, { projection: { name: 1, slug: 1, affiliateLinkId: 1 } }).toArray(),
    scopeLabels(db, links),
    clickCounts(db, links.map((l) => l._id), now),
  ]);
  const storeById = new Map(stores.map((s) => [s._id.toHexString(), s]));
  const rows: AffiliateRow[] = links.map((l) => {
    const store = storeById.get(l.storeId.toHexString());
    const coupon = l.couponId ? labels.coupons.get(l.couponId.toHexString()) : undefined;
    const deal = l.dealId ? labels.deals.get(l.dealId.toHexString()) : undefined;
    const pointer = l.couponId ? coupon?.affiliateLinkId : l.dealId ? deal?.affiliateLinkId : store?.affiliateLinkId;
    const c = clicks.get(l._id.toHexString());
    return {
      id: l._id.toHexString(),
      storeName: store?.name ?? "Unknown store",
      storeSlug: store?.slug ?? "",
      scope: l.couponId ? "coupon" : l.dealId ? "deal" : "store",
      scopeLabel: l.couponId ? `Coupon ${coupon?.offerId ?? "(deleted)"}` : l.dealId ? `Deal ${deal?.publicId ?? "(deleted)"}` : "Whole store",
      network: l.network,
      host: (() => {
        try {
          return new URL(l.url).hostname;
        } catch {
          return "";
        }
      })(),
      active: l.active,
      inUse: l.active && pointer instanceof ObjectId && pointer.equals(l._id),
      clicks30: c?.last30 ?? 0,
      clicksRetained: c?.retained ?? 0,
      updatedAt: l.updatedAt,
    };
  });
  return { rows, total, page, pages };
}

export type AffiliateDetail = {
  doc: AffiliateLinkDoc;
  store: { name: string; slug: string; publicId: string; domain?: string; websiteUrl?: string };
  scope: "store" | "coupon" | "deal";
  scopeRef?: string;
  scopeLabel: string;
  inUse: boolean;
  clicks: { last30: number; retained: number };
};

export async function loadAffiliateLink(db: Db, id: string, now = new Date()): Promise<AffiliateDetail | null> {
  if (!/^[0-9a-f]{24}$/.test(id)) return null;
  const doc = await col(db, "affiliate_links").findOne({ _id: new ObjectId(id) });
  if (!doc) return null;
  const store = await col(db, "stores").findOne({ _id: doc.storeId }, { projection: { name: 1, slug: 1, publicId: 1, domain: 1, websiteUrl: 1, affiliateLinkId: 1 } });
  if (!store) return null;
  const labels = await scopeLabels(db, [doc]);
  const coupon = doc.couponId ? labels.coupons.get(doc.couponId.toHexString()) : undefined;
  const deal = doc.dealId ? labels.deals.get(doc.dealId.toHexString()) : undefined;
  const pointer = doc.couponId ? coupon?.affiliateLinkId : doc.dealId ? deal?.affiliateLinkId : store.affiliateLinkId;
  const clicks = (await clickCounts(db, [doc._id], now)).get(id) ?? { last30: 0, retained: 0 };
  return {
    doc,
    store: { name: store.name, slug: store.slug, publicId: store.publicId, ...(store.domain ? { domain: store.domain } : {}), ...(store.websiteUrl ? { websiteUrl: store.websiteUrl } : {}) },
    scope: doc.couponId ? "coupon" : doc.dealId ? "deal" : "store",
    ...(coupon ? { scopeRef: coupon.offerId } : deal ? { scopeRef: deal.publicId } : {}),
    scopeLabel: doc.couponId ? `Coupon ${coupon?.offerId ?? "(deleted)"}: ${coupon?.title ?? ""}` : doc.dealId ? `Deal ${deal?.publicId ?? "(deleted)"}: ${deal?.title ?? ""}` : "Whole store",
    inUse: doc.active && pointer instanceof ObjectId && pointer.equals(doc._id),
    clicks,
  };
}

/* --------------------------------- writing -------------------------------- */

type Pointer = { collection: "stores" | "coupons" | "deals"; id: ObjectId };

function pointerOf(link: Pick<AffiliateLinkDoc, "storeId" | "couponId" | "dealId">): Pointer {
  if (link.couponId) return { collection: "coupons", id: link.couponId };
  if (link.dealId) return { collection: "deals", id: link.dealId };
  return { collection: "stores", id: link.storeId };
}

function scopeFilter(link: Pick<AffiliateLinkDoc, "storeId" | "couponId" | "dealId">): Filter<AffiliateLinkDoc> {
  return {
    storeId: link.storeId,
    ...(link.couponId ? { couponId: link.couponId } : { couponId: { $exists: false } }),
    ...(link.dealId ? { dealId: link.dealId } : { dealId: { $exists: false } }),
  };
}

async function setPointer(db: Db, p: Pointer, value: ObjectId | null, onlyIf?: ObjectId): Promise<void> {
  const filter = { _id: p.id, ...(onlyIf ? { affiliateLinkId: onlyIf } : {}) };
  const update = value ? { $set: { affiliateLinkId: value } } : { $unset: { affiliateLinkId: "" as const } };
  if (p.collection === "stores") await col(db, "stores").updateOne(filter, update);
  else if (p.collection === "coupons") await col(db, "coupons").updateOne(filter, update);
  else await col(db, "deals").updateOne(filter, update);
}

export type AffiliateInput = { network: string; url: string; campaign?: string; notes?: string; active: boolean };

/**
 * Creates a link, or updates one (optimistic: `expected` is the updatedAt the
 * editor loaded). Activation and deactivation keep the scope's pointer and
 * the one-active-link rule in step.
 */
export async function saveAffiliateLink(
  db: Db,
  existing: AffiliateLinkDoc | null,
  expected: Date | null,
  input: AffiliateInput & { storeId?: ObjectId; couponId?: ObjectId; dealId?: ObjectId },
  now = new Date(),
): Promise<{ ok: true; doc: AffiliateLinkDoc; before: Record<string, unknown>; after: Record<string, unknown> } | { ok: false; conflict: true }> {
  const base = existing ?? {
    _id: new ObjectId(),
    storeId: input.storeId!,
    ...(input.couponId ? { couponId: input.couponId } : {}),
    ...(input.dealId ? { dealId: input.dealId } : {}),
    createdAt: now,
  };
  const doc = affiliateLinkDocSchema.parse({
    _id: base._id,
    storeId: base.storeId,
    ...(base.couponId ? { couponId: base.couponId } : {}),
    ...(base.dealId ? { dealId: base.dealId } : {}),
    network: input.network,
    url: input.url,
    active: input.active,
    ...(input.campaign ? { campaign: input.campaign } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    createdAt: base.createdAt,
    updatedAt: now,
  });
  if (existing) {
    if (!expected || expected.getTime() !== existing.updatedAt.getTime()) return { ok: false, conflict: true };
    const r = await col(db, "affiliate_links").replaceOne({ _id: existing._id, updatedAt: existing.updatedAt }, doc);
    if (r.matchedCount !== 1) return { ok: false, conflict: true };
  } else {
    await col(db, "affiliate_links").insertOne(doc);
  }
  const pointer = pointerOf(doc);
  if (doc.active) {
    await col(db, "affiliate_links").updateMany({ ...scopeFilter(doc), _id: { $ne: doc._id }, active: true }, { $set: { active: false, updatedAt: now } });
    await setPointer(db, pointer, doc._id);
  } else {
    await setPointer(db, pointer, null, doc._id);
  }
  const keys = ["network", "url", "active", "campaign", "notes"] as const;
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const k of keys) {
    const b = existing?.[k] ?? null;
    const a = doc[k] ?? null;
    if (existing && b === a) continue;
    if (existing) before[k] = b;
    after[k] = a;
  }
  if (!existing) after.scope = doc.couponId ? "coupon" : doc.dealId ? "deal" : "store";
  return { ok: true, doc, before, after };
}
