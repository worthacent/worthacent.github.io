import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { isValidPublicId } from "@/lib/ids";
import { isValidSlug } from "@/lib/text";
import { activeCouponFilter } from "@/features/coupons/repository";
import { MAX_SAVED_ITEMS, savedItemDocSchema, type SavedKind } from "./model";

/**
 * Saved coupons, deals and stores. Items are addressed by their PUBLIC ids
 * (coupon offerId, deal publicId, store slug), resolved here to the record,
 * so a user can only save something that is published.
 */
export type SavedRef = { kind: SavedKind; id: string };

export function isValidSavedRef(ref: { kind?: unknown; id?: unknown }): ref is SavedRef {
  if (ref.kind === "store") return typeof ref.id === "string" && isValidSlug(ref.id);
  if (ref.kind === "coupon" || ref.kind === "deal") return isValidPublicId(ref.id);
  return false;
}

async function resolveTarget(db: Db, ref: SavedRef, now: Date): Promise<ObjectId | null> {
  if (ref.kind === "store") {
    const s = await col(db, "stores").findOne({ slug: ref.id, status: "published" }, { projection: { _id: 1 } });
    return s?._id ?? null;
  }
  if (ref.kind === "coupon") {
    const c = await col(db, "coupons").findOne({ offerId: ref.id, ...activeCouponFilter(now) }, { projection: { _id: 1 } });
    return c?._id ?? null;
  }
  const d = await col(db, "deals").findOne({ publicId: ref.id, status: "published" }, { projection: { _id: 1 } });
  return d?._id ?? null;
}

export type SaveResult = { ok: true; saved: boolean } | { ok: false; reason: "not_found" | "limit" };

export async function setSaved(db: Db, userId: ObjectId, ref: SavedRef, saved: boolean, now = new Date()): Promise<SaveResult> {
  if (!saved) {
    // Unsaving does not require the item to still be live.
    const filter = await unsaveFilter(db, userId, ref);
    if (filter) await col(db, "saved_items").deleteOne(filter);
    return { ok: true, saved: false };
  }
  const targetId = await resolveTarget(db, ref, now);
  if (!targetId) return { ok: false, reason: "not_found" };
  const count = await col(db, "saved_items").countDocuments({ userId }, { limit: MAX_SAVED_ITEMS });
  if (count >= MAX_SAVED_ITEMS) return { ok: false, reason: "limit" };
  try {
    await col(db, "saved_items").insertOne(savedItemDocSchema.parse({ _id: new ObjectId(), userId, kind: ref.kind, targetId, createdAt: now }));
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
  }
  return { ok: true, saved: true };
}

async function unsaveFilter(db: Db, userId: ObjectId, ref: SavedRef) {
  const targetId =
    ref.kind === "store"
      ? (await col(db, "stores").findOne({ slug: ref.id }, { projection: { _id: 1 } }))?._id
      : ref.kind === "coupon"
        ? (await col(db, "coupons").findOne({ offerId: ref.id }, { projection: { _id: 1 } }))?._id
        : (await col(db, "deals").findOne({ publicId: ref.id }, { projection: { _id: 1 } }))?._id;
  return targetId ? { userId, kind: ref.kind, targetId } : null;
}

/** Which of these public refs the user has saved (for the Save buttons on one page). */
export async function savedState(db: Db, userId: ObjectId, refs: SavedRef[]): Promise<string[]> {
  const byKind = { store: [] as string[], coupon: [] as string[], deal: [] as string[] };
  for (const r of refs.slice(0, 100)) byKind[r.kind].push(r.id);
  const [stores, coupons, deals] = await Promise.all([
    byKind.store.length ? col(db, "stores").find({ slug: { $in: byKind.store } }, { projection: { slug: 1 } }).toArray() : [],
    byKind.coupon.length ? col(db, "coupons").find({ offerId: { $in: byKind.coupon } }, { projection: { offerId: 1 } }).toArray() : [],
    byKind.deal.length ? col(db, "deals").find({ publicId: { $in: byKind.deal } }, { projection: { publicId: 1 } }).toArray() : [],
  ]);
  const idToRef = new Map<string, string>();
  for (const s of stores) idToRef.set(`store:${s._id.toHexString()}`, `store:${s.slug}`);
  for (const c of coupons) idToRef.set(`coupon:${c._id.toHexString()}`, `coupon:${c.offerId}`);
  for (const d of deals) idToRef.set(`deal:${d._id.toHexString()}`, `deal:${d.publicId}`);
  const targets = [...stores.map((s) => s._id), ...coupons.map((c) => c._id), ...deals.map((d) => d._id)];
  if (!targets.length) return [];
  const saved = await col(db, "saved_items").find({ userId, targetId: { $in: targets } }, { projection: { kind: 1, targetId: 1 } }).toArray();
  return saved.map((s) => idToRef.get(`${s.kind}:${s.targetId.toHexString()}`)).filter((v): v is string => Boolean(v));
}

export type SavedListItem =
  | { kind: "store"; savedAt: Date; name: string; slug: string; live: boolean }
  | { kind: "coupon"; savedAt: Date; title: string; offerId: string; storeName: string; storeSlug: string; live: boolean; expiresAt?: Date }
  | { kind: "deal"; savedAt: Date; title: string; publicId: string; slug: string; storeName: string; live: boolean; expiresAt?: Date };

/** The user's saved items, newest first, joined to their current records. Removed records are omitted. */
export async function listSavedItems(db: Db, userId: ObjectId, now = new Date()): Promise<SavedListItem[]> {
  const rows = await col(db, "saved_items").find({ userId }).sort({ createdAt: -1 }).limit(MAX_SAVED_ITEMS).toArray();
  const ids = (k: SavedKind) => rows.filter((r) => r.kind === k).map((r) => r.targetId);
  const [stores, coupons, deals] = await Promise.all([
    col(db, "stores").find({ _id: { $in: ids("store") } }, { projection: { name: 1, slug: 1, status: 1 } }).toArray(),
    col(db, "coupons").find({ _id: { $in: ids("coupon") } }, { projection: { title: 1, offerId: 1, storeId: 1, status: 1, startsAt: 1, expiresAt: 1 } }).toArray(),
    col(db, "deals").find({ _id: { $in: ids("deal") } }, { projection: { title: 1, publicId: 1, slug: 1, storeId: 1, status: 1, startsAt: 1, expiresAt: 1 } }).toArray(),
  ]);
  const storeIds = [...coupons.map((c) => c.storeId), ...deals.map((d) => d.storeId)];
  const owners = storeIds.length ? await col(db, "stores").find({ _id: { $in: storeIds }, status: "published" }, { projection: { name: 1, slug: 1 } }).toArray() : [];
  const ownerById = new Map(owners.map((o) => [o._id.toHexString(), o]));
  const live = (r: { status: string; startsAt?: Date; expiresAt?: Date }) =>
    r.status === "published" && (!r.startsAt || r.startsAt <= now) && (!r.expiresAt || r.expiresAt > now);
  const storeById = new Map(stores.map((s) => [s._id.toHexString(), s]));
  const couponById = new Map(coupons.map((c) => [c._id.toHexString(), c]));
  const dealById = new Map(deals.map((d) => [d._id.toHexString(), d]));
  const out: SavedListItem[] = [];
  for (const r of rows) {
    const key = r.targetId.toHexString();
    if (r.kind === "store") {
      const s = storeById.get(key);
      if (s && s.status === "published") out.push({ kind: "store", savedAt: r.createdAt, name: s.name, slug: s.slug, live: true });
    } else if (r.kind === "coupon") {
      const c = couponById.get(key);
      const o = c && ownerById.get(c.storeId.toHexString());
      if (c && o) out.push({ kind: "coupon", savedAt: r.createdAt, title: c.title, offerId: c.offerId, storeName: o.name, storeSlug: o.slug, live: live(c), ...(c.expiresAt ? { expiresAt: c.expiresAt } : {}) });
    } else {
      const d = dealById.get(key);
      const o = d && ownerById.get(d.storeId.toHexString());
      if (d && o && d.status === "published") out.push({ kind: "deal", savedAt: r.createdAt, title: d.title, publicId: d.publicId, slug: d.slug, storeName: o.name, live: live(d), ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}) });
    }
  }
  return out;
}
