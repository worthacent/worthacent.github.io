import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { slugify } from "@/lib/text";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { createCoupon, DuplicateCouponError, findDuplicateCouponCodes } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import type { OFFER_TYPES } from "@/features/coupons/model";
import { notifyUser } from "@/features/notifications/repository";
import { recomputeStoreStats } from "@/features/stores/stats";
import { submissionDocSchema, type SubmissionDoc, type SubmissionStatus } from "./model";
import type { CouponSubmissionInput, DealSubmissionInput } from "./schemas";

/**
 * Community coupon and hot-deal submissions (§18, D-071).
 * Validate → duplicate check → pending queue → moderator decision → (approve)
 * the coupon or deal is created and becomes public. Unmoderated claims never
 * leave this collection. Community coupons are always created "unverified"
 * with source "submission", so they stay separate from verified information.
 */

export type StoredCouponPayload = Omit<CouponSubmissionInput, "store" | "expiresAt"> & { expiresAt?: string };
export type StoredDealPayload = Omit<DealSubmissionInput, "store" | "startsAt" | "expiresAt"> & { startsAt?: string; expiresAt?: string };

export type CreateSubmissionResult =
  | { ok: true; id: ObjectId }
  | { ok: false; reason: "duplicate_live" | "duplicate_pending" };

function iso(d?: Date): string | undefined {
  return d ? d.toISOString() : undefined;
}

function stripUndefined<T extends Record<string, unknown>>(o: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}

/** The form values as stored in `payload` (dates as ISO strings, no store slug). */
export function toStoredPayload(type: "coupon" | "deal", data: CouponSubmissionInput | DealSubmissionInput): Record<string, unknown> {
  const { store: _s, ...rest } = data as Record<string, unknown> & { store: string };
  void _s;
  return type === "coupon"
    ? stripUndefined({ ...(rest as Omit<CouponSubmissionInput, "store">), expiresAt: iso((rest as CouponSubmissionInput).expiresAt) })
    : stripUndefined({
        ...(rest as Omit<DealSubmissionInput, "store">),
        startsAt: iso((rest as DealSubmissionInput).startsAt),
        expiresAt: iso((rest as DealSubmissionInput).expiresAt),
      });
}

/** Fields whose value differs between two stored payloads, for the audit log (D-079). */
export function payloadChanges(before: Record<string, unknown>, after: Record<string, unknown>): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of keys) {
    if (JSON.stringify(before[k] ?? null) === JSON.stringify(after[k] ?? null)) continue;
    b[k] = before[k] ?? null;
    a[k] = after[k] ?? null;
  }
  return Object.keys(a).length ? { before: b, after: a } : null;
}

export async function createOfferSubmission(
  db: Db,
  input:
    | { type: "coupon"; submitterId: ObjectId; storeId: ObjectId; dedupeKey: string; data: CouponSubmissionInput }
    | { type: "deal"; submitterId: ObjectId; storeId: ObjectId; dedupeKey: string; data: DealSubmissionInput },
  now = new Date(),
): Promise<CreateSubmissionResult> {
  // Already live on the site?
  if (input.type === "coupon" && input.data.code) {
    if ((await findDuplicateCouponCodes(db, input.storeId, input.data.code, now)).length) return { ok: false, reason: "duplicate_live" };
  }
  if (input.type === "deal") {
    const live = await col(db, "deals").findOne(
      { storeId: input.storeId, destinationUrl: input.data.link, status: "published", $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
      { projection: { _id: 1 } },
    );
    if (live) return { ok: false, reason: "duplicate_live" };
  }
  const payload = toStoredPayload(input.type, input.data);
  const doc = submissionDocSchema.parse({
    _id: new ObjectId(),
    type: input.type,
    submitterId: input.submitterId,
    storeId: input.storeId,
    dedupeKey: input.dedupeKey,
    payload,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  });
  try {
    await col(db, "submissions").insertOne(doc);
  } catch (err) {
    // pending_dedupe_unique: the same offer is already waiting for review.
    if (isDuplicateKeyError(err)) return { ok: false, reason: "duplicate_pending" };
    throw err;
  }
  return { ok: true, id: doc._id };
}

export type SubmissionRow = {
  id: string;
  type: "coupon" | "deal";
  title: string;
  storeName: string;
  storeSlug?: string;
  status: SubmissionStatus;
  reason?: string;
  createdAt: Date;
  moderatedAt?: Date;
  resultHref?: string;
};

async function rowsWithStores(db: Db, docs: SubmissionDoc[]): Promise<SubmissionRow[]> {
  const storeIds = [...new Set(docs.map((d) => d.storeId?.toHexString()).filter((v): v is string => Boolean(v)))].map((h) => new ObjectId(h));
  const stores = storeIds.length ? await col(db, "stores").find({ _id: { $in: storeIds } }, { projection: { name: 1, slug: 1, status: 1 } }).toArray() : [];
  const byId = new Map(stores.map((s) => [s._id.toHexString(), s]));
  const resultIds = docs.filter((d) => d.status === "approved" && d.resultId).map((d) => d.resultId!);
  const [coupons, deals] = await Promise.all([
    resultIds.length ? col(db, "coupons").find({ _id: { $in: resultIds }, status: "published" }, { projection: { offerId: 1 } }).toArray() : [],
    resultIds.length ? col(db, "deals").find({ _id: { $in: resultIds }, status: "published" }, { projection: { slug: 1 } }).toArray() : [],
  ]);
  const couponById = new Map(coupons.map((c) => [c._id.toHexString(), c]));
  const dealById = new Map(deals.map((d) => [d._id.toHexString(), d]));
  return docs
    .filter((d): d is SubmissionDoc & { type: "coupon" | "deal" } => d.type === "coupon" || d.type === "deal")
    .map((d) => {
      const s = d.storeId ? byId.get(d.storeId.toHexString()) : undefined;
      const rid = d.resultId?.toHexString();
      const resultHref =
        d.type === "coupon" && rid && couponById.has(rid) && s?.status === "published"
          ? `/store/${s.slug}/?offer=${couponById.get(rid)!.offerId}`
          : d.type === "deal" && rid && dealById.has(rid)
            ? `/deal/${dealById.get(rid)!.slug}/`
            : undefined;
      return {
        id: d._id.toHexString(),
        type: d.type,
        title: String((d.payload as { title?: unknown }).title ?? "Untitled"),
        storeName: s?.name ?? "Unknown store",
        ...(s?.status === "published" ? { storeSlug: s.slug } : {}),
        status: d.status,
        ...(d.status === "rejected" && d.moderationNotes ? { reason: d.moderationNotes } : {}),
        createdAt: d.createdAt,
        ...(d.moderatedAt ? { moderatedAt: d.moderatedAt } : {}),
        ...(resultHref ? { resultHref } : {}),
      };
    });
}

/** The user's own submissions. The submitterId filter is the access control. */
export async function listOwnSubmissions(db: Db, userId: ObjectId, type: "coupon" | "deal", limit = 100): Promise<SubmissionRow[]> {
  const docs = await col(db, "submissions").find({ submitterId: userId, type }).sort({ createdAt: -1 }).limit(limit).toArray();
  return rowsWithStores(db, docs);
}

export async function countOwnSubmissions(db: Db, userId: ObjectId): Promise<Record<"coupon" | "deal", Record<SubmissionStatus, number>>> {
  const rows = await col(db, "submissions")
    .aggregate<{ _id: { type: string; status: SubmissionStatus }; n: number }>([
      { $match: { submitterId: userId } },
      { $group: { _id: { type: "$type", status: "$status" }, n: { $sum: 1 } } },
    ])
    .toArray();
  const empty = () => ({ pending: 0, approved: 0, rejected: 0 });
  const out = { coupon: empty(), deal: empty() };
  for (const r of rows) if (r._id.type === "coupon" || r._id.type === "deal") out[r._id.type][r._id.status] = r.n;
  return out;
}

export type QueueItem = {
  id: string;
  kind: "coupon" | "deal" | "review";
  storeName: string;
  storeDomain?: string;
  submittedBy: string;
  ownContent: boolean;
  createdAt: Date;
  fields: { label: string; value: string }[];
  warnings: string[];
};

const QUEUE_LIMIT = 50;

function couponFields(p: StoredCouponPayload): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const add = (label: string, v: unknown) => {
    if (v !== undefined && v !== null && v !== "") out.push({ label, value: String(v) });
  };
  add("Title", p.title);
  add("Code", p.code ?? "(no code)");
  add("Discount type", p.discountType);
  add("Offer link", p.offerUrl);
  add("Expires", p.expiresAt?.slice(0, 10));
  add("Minimum order", p.minSpend !== undefined ? `$${(Number(p.minSpend) / 100).toFixed(2)}` : undefined);
  add("Description", p.description);
  add("Restrictions", p.restrictions);
  add("Applies to", p.products);
  add("Evidence", p.evidence);
  return out;
}

function dealFields(p: StoredDealPayload): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const add = (label: string, v: unknown) => {
    if (v !== undefined && v !== null && v !== "") out.push({ label, value: String(v) });
  };
  add("Title", p.title);
  add("Product", p.productName);
  add("Link", p.link);
  add("Sale price", p.salePrice !== undefined ? `$${(Number(p.salePrice) / 100).toFixed(2)}` : undefined);
  add("Original price", p.originalPrice !== undefined ? `$${(Number(p.originalPrice) / 100).toFixed(2)}` : undefined);
  add("Discount type", p.discountType);
  add("Promo code", p.promoCode);
  add("Starts", p.startsAt?.slice(0, 10));
  add("Expires", p.expiresAt?.slice(0, 10));
  add("Reasons", p.reasons);
  add("Introduction", p.introduction);
  add("More details", p.details);
  add("Suggested labels", Array.isArray(p.labels) ? p.labels.join(", ") : undefined);
  return out;
}

/** Oldest first: coupon and deal submissions, then reviews. */
export async function loadModerationQueue(db: Db, viewerId: ObjectId): Promise<{ items: QueueItem[]; pending: { submissions: number; reviews: number } }> {
  const [subs, reviews, subCount, reviewCount] = await Promise.all([
    col(db, "submissions").find({ status: "pending", type: { $in: ["coupon", "deal"] } }).sort({ createdAt: 1 }).limit(QUEUE_LIMIT).toArray(),
    col(db, "reviews").find({ status: "pending" }).sort({ createdAt: 1 }).limit(QUEUE_LIMIT).toArray(),
    col(db, "submissions").countDocuments({ status: "pending", type: { $in: ["coupon", "deal"] } }),
    col(db, "reviews").countDocuments({ status: "pending" }),
  ]);
  const storeIds = [...new Set([...subs.map((s) => s.storeId?.toHexString()), ...reviews.map((r) => r.storeId.toHexString())].filter(Boolean) as string[])].map((h) => new ObjectId(h));
  const userIds = [...new Set([...subs.map((s) => String(s.submitterId ?? "")), ...reviews.map((r) => String(r.userId))].filter((v) => ObjectId.isValid(v) && v.length === 24))].map((h) => new ObjectId(h));
  const [stores, users] = await Promise.all([
    col(db, "stores").find({ _id: { $in: storeIds } }, { projection: { name: 1, domain: 1, status: 1 } }).toArray(),
    col(db, "users").find({ _id: { $in: userIds } }, { projection: { name: 1 } }).toArray(),
  ]);
  const storeById = new Map(stores.map((s) => [s._id.toHexString(), s]));
  const userById = new Map(users.map((u) => [u._id.toHexString(), u.name]));
  const me = viewerId.toHexString();

  const items: QueueItem[] = [];
  for (const s of subs) {
    const store = s.storeId ? storeById.get(s.storeId.toHexString()) : undefined;
    const warnings: string[] = [];
    if (!store || store.status !== "published") warnings.push("The store is no longer published.");
    const p = s.payload as StoredCouponPayload & StoredDealPayload;
    if (p.expiresAt && new Date(p.expiresAt) <= new Date()) warnings.push("The end date has passed.");
    items.push({
      id: s._id.toHexString(),
      kind: s.type === "deal" ? "deal" : "coupon",
      storeName: store?.name ?? "Unknown store",
      ...(store?.domain ? { storeDomain: store.domain } : {}),
      submittedBy: userById.get(String(s.submitterId)) ?? "Deleted account",
      ownContent: String(s.submitterId) === me,
      createdAt: s.createdAt,
      fields: s.type === "deal" ? dealFields(p) : couponFields(p),
      warnings,
    });
  }
  for (const r of reviews) {
    const store = storeById.get(r.storeId.toHexString());
    items.push({
      id: r._id.toHexString(),
      kind: "review",
      storeName: store?.name ?? "Unknown store",
      submittedBy: r.authorName ?? userById.get(String(r.userId)) ?? "Member",
      ownContent: String(r.userId) === me,
      createdAt: r.updatedAt,
      fields: [
        { label: "Rating", value: `${r.rating} out of 5` },
        { label: "Title", value: r.title },
        { label: "Review", value: r.body },
        ...((r.editCount ?? 0) > 0 ? [{ label: "Edited", value: `Edit ${r.editCount} of an earlier review` }] : []),
      ],
      warnings: store?.status === "published" ? [] : ["The store is no longer published."],
    });
  }
  return { items, pending: { submissions: subCount, reviews: reviewCount } };
}

export type DecideResult =
  | { ok: true; storeSlug?: string; type: "coupon" | "deal" }
  | { ok: false; reason: "not_found" | "not_pending" | "own_content" | "store_unavailable" | "duplicate_live" | "invalid" };

const COUPON_OFFER_TYPE: Record<string, (typeof OFFER_TYPES)[number]> = {
  percent: "percent",
  fixed: "fixed",
  free_shipping: "free_shipping",
  bogo: "bogo",
  free_gift: "free_gift",
  sale: "sale",
  other: "other",
};

async function createFromSubmission(db: Db, sub: SubmissionDoc, store: { _id: ObjectId; categoryIds: ObjectId[] }, now: Date): Promise<ObjectId> {
  if (sub.type === "coupon") {
    const p = sub.payload as StoredCouponPayload;
    const coupon = await createCoupon(
      db,
      {
        storeId: store._id,
        ...(p.code ? { code: p.code } : {}),
        offerType: COUPON_OFFER_TYPE[p.discountType] ?? "other",
        title: p.title,
        ...(p.description ? { description: p.description } : {}),
        ...(p.minSpend !== undefined ? { minSpend: { amountMinor: Number(p.minSpend), currency: "USD" as const } } : {}),
        ...(p.restrictions ? { restrictions: p.restrictions } : {}),
        ...(p.products ? { products: p.products } : {}),
        appliesTo: "unknown",
        stacking: "unknown",
        destinationUrl: p.offerUrl,
        ...(p.expiresAt ? { expiresAt: new Date(p.expiresAt) } : {}),
        status: "published",
        source: "submission",
        submissionId: sub._id,
        ...(sub.submitterId ? { createdBy: sub.submitterId } : {}),
      },
      now,
    );
    return coupon._id;
  }
  const p = sub.payload as StoredDealPayload;
  const description = [p.introduction, p.details, p.promoCode ? `Promo code suggested by the submitter (not verified): ${p.promoCode}` : undefined]
    .filter(Boolean)
    .join("\n\n");
  for (let attempt = 0; attempt < 3; attempt++) {
    const suffix = new ObjectId().toHexString().slice(-6);
    const slug = `${(slugify(p.title) || "deal").slice(0, 80).replace(/-+$/, "")}-${suffix}`;
    try {
      const deal = await createDeal(
        db,
        {
          slug,
          storeId: store._id,
          categoryIds: store.categoryIds.slice(0, 10),
          productName: p.productName,
          title: p.title,
          description: description.slice(0, 5000),
          reasons: p.reasons,
          images: [],
          price: {
            ...(p.originalPrice !== undefined ? { originalMinor: Number(p.originalPrice) } : {}),
            ...(p.salePrice !== undefined ? { saleMinor: Number(p.salePrice) } : {}),
            currency: "USD",
          },
          destinationUrl: p.link,
          labels: (p.labels ?? []).slice(0, 20),
          ...(p.startsAt ? { startsAt: new Date(p.startsAt) } : {}),
          ...(p.expiresAt ? { expiresAt: new Date(p.expiresAt) } : {}),
          status: "published",
          submissionId: sub._id,
          ...(sub.submitterId ? { createdBy: sub.submitterId } : {}),
        },
        now,
      );
      return deal._id;
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
    }
  }
  throw new Error("Could not allocate a unique deal slug");
}

/**
 * Approve or reject a pending coupon or deal submission.
 * - The pending → decided transition is a single conditional update, so two
 *   moderators cannot both decide it and an approval cannot run twice.
 * - Moderators cannot decide their own submissions.
 * - If creating the record fails (for example the code went live meanwhile),
 *   the submission returns to pending and nothing is published.
 */
export async function decideSubmission(
  db: Db,
  submissionId: ObjectId,
  actor: { userId: ObjectId },
  decision:
    | { decision: "approve"; reason?: string; edited?: { payload: Record<string, unknown>; dedupeKey: string } }
    | { decision: "reject"; reason: string },
  now = new Date(),
): Promise<DecideResult> {
  const found = await col(db, "submissions").findOne({ _id: submissionId });
  if (!found || (found.type !== "coupon" && found.type !== "deal")) return { ok: false, reason: "not_found" };
  // Edit-before-approve (D-079): the moderator's corrected values replace the
  // payload only when the approval goes through; the original values stay in
  // the audit entry, so the submission history shows what was changed.
  const edited = decision.decision === "approve" ? decision.edited : undefined;
  const changes = edited ? payloadChanges(found.payload, edited.payload) : null;
  const sub = changes && edited ? { ...found, payload: edited.payload, dedupeKey: edited.dedupeKey } : found;
  if (String(sub.submitterId) === actor.userId.toHexString()) return { ok: false, reason: "own_content" };
  const status: SubmissionStatus = decision.decision === "approve" ? "approved" : "rejected";

  const claimed = await col(db, "submissions").findOneAndUpdate(
    { _id: submissionId, status: "pending", updatedAt: found.updatedAt },
    {
      $set: {
        status,
        ...(changes ? { payload: sub.payload, dedupeKey: sub.dedupeKey } : {}),
        moderatorId: actor.userId,
        moderatedAt: now,
        updatedAt: now,
        ...(decision.decision === "reject" ? { moderationNotes: decision.reason } : {}),
      },
    },
    { returnDocument: "after" },
  );
  if (!claimed) return { ok: false, reason: "not_pending" };

  const store = sub.storeId
    ? await col(db, "stores").findOne({ _id: sub.storeId }, { projection: { name: 1, slug: 1, status: 1, categoryIds: 1 } })
    : null;

  let resultId: ObjectId | undefined;
  if (decision.decision === "approve") {
    const revert = async () => {
      await col(db, "submissions").updateOne(
        { _id: submissionId, status: "approved", resultId: { $exists: false } },
        {
          $set: { status: "pending", updatedAt: found.updatedAt, payload: found.payload, ...(found.dedupeKey ? { dedupeKey: found.dedupeKey } : {}) },
          $unset: { moderatorId: "", moderatedAt: "" },
        },
      );
    };
    if (!store || store.status !== "published") {
      await revert();
      return { ok: false, reason: "store_unavailable" };
    }
    try {
      resultId = await createFromSubmission(db, sub, store, now);
    } catch (err) {
      await revert();
      if (err instanceof DuplicateCouponError) return { ok: false, reason: "duplicate_live" };
      if ((err as { name?: string }).name === "ZodError") return { ok: false, reason: "invalid" };
      throw err;
    }
    await col(db, "submissions").updateOne({ _id: submissionId }, { $set: { resultId } });
    await recomputeStoreStats(db, store._id, now);
  }

  await appendAuditLog(
    db,
    {
      actorId: actor.userId,
      action: `submission.${status === "approved" ? "approve" : "reject"}`,
      entity: "submissions",
      entityId: submissionId.toHexString(),
      before: { status: "pending", ...(changes ? { edited: changes.before } : {}) },
      after: {
        status,
        type: sub.type,
        ...(changes ? { edited: changes.after } : {}),
        ...(resultId ? { resultId: resultId.toHexString() } : {}),
        ...(decision.decision === "reject" ? { reason: decision.reason } : {}),
      },
    },
    now,
  );
  if (sub.submitterId instanceof ObjectId) {
    const label = sub.type === "deal" ? "hot deal" : "coupon";
    const title = String((sub.payload as { title?: unknown }).title ?? label).slice(0, 80);
    await notifyUser(
      db,
      {
        userId: sub.submitterId,
        type: status === "approved" ? "submission_approved" : "submission_rejected",
        title: status === "approved" ? `Your ${label} “${title}” is published` : `Your ${label} “${title}” was not published`,
        ...(decision.decision === "reject" ? { body: decision.reason } : {}),
        href: sub.type === "deal" ? "/account/deals/" : "/account/coupons/",
      },
      now,
    );
  }
  return { ok: true, type: sub.type === "deal" ? "deal" : "coupon", ...(store?.slug ? { storeSlug: store.slug } : {}) };
}
