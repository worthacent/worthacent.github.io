import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { escapeRegex } from "@/lib/text";
import type { SubmissionDoc, SubmissionStatus } from "@/features/submissions/model";
import type { ReviewDoc, ReviewStatus } from "@/features/reviews/model";
import type { AuditLogDoc } from "@/features/admin/model";
import type { ReviewReportDoc } from "@/features/review-reports/model";
import { findDuplicateCouponCodes } from "@/features/coupons/repository";
import { linkMatchesStoreDomain } from "@/features/submissions/schemas";
import { PAGE_SIZE } from "@/features/admin/catalog/shared";

/**
 * Read side of moderation in the admin shell (Phase 8C, D-079): filtered,
 * paginated lists of coupon and deal submissions and of reviews, and the
 * detail views with history, duplicate warnings and spam signals.
 *
 * Spam signals are computed when the page is shown, from real records only
 * (account age, the submitter's earlier decisions, duplicates). They are hints
 * for the moderator, never an automatic decision, and they are not stored.
 */

const isHex = (v: string) => /^[0-9a-f]{24}$/.test(v);

type Page<T> = { rows: T[]; total: number; page: number; pages: number };

async function paginate<T>(count: () => Promise<number>, load: (skip: number) => Promise<T[]>, requested = 1): Promise<Page<T>> {
  const total = await count();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, requested), pages);
  return { rows: await load((page - 1) * PAGE_SIZE), total, page, pages };
}

async function namesById(db: Db, ids: unknown[]): Promise<Map<string, { name: string; createdAt: Date; status?: string }>> {
  const hex = [...new Set(ids.map((v) => String(v ?? "")).filter(isHex))];
  if (!hex.length) return new Map();
  const users = await col(db, "users")
    .find({ _id: { $in: hex.map((h) => new ObjectId(h)) } }, { projection: { name: 1, createdAt: 1, status: 1 } })
    .toArray();
  return new Map(users.map((u) => [u._id.toHexString(), { name: u.name, createdAt: u.createdAt, ...(u.status ? { status: u.status } : {}) }]));
}

async function storesById(db: Db, ids: (ObjectId | undefined)[]) {
  const unique = [...new Set(ids.filter((v): v is ObjectId => v instanceof ObjectId).map((v) => v.toHexString()))].map((h) => new ObjectId(h));
  const stores = await col(db, "stores")
    .find({ _id: { $in: unique } }, { projection: { name: 1, slug: 1, domain: 1, status: 1 } })
    .toArray();
  return new Map(stores.map((s) => [s._id.toHexString(), s]));
}

/* ------------------------------- submissions ------------------------------ */

export type SubmissionListQuery = { type?: string; status?: string; store?: string; q?: string; page?: number };
export type SubmissionListRow = {
  id: string;
  type: "coupon" | "deal";
  title: string;
  status: SubmissionStatus;
  storeName: string;
  submittedBy: string;
  createdAt: Date;
  moderatedAt?: Date;
};

export async function listSubmissions(db: Db, query: SubmissionListQuery): Promise<Page<SubmissionListRow>> {
  const filter: Filter<SubmissionDoc> = { type: { $in: ["coupon", "deal"] } };
  if (query.type === "coupon" || query.type === "deal") filter.type = query.type;
  if (query.status === "pending" || query.status === "approved" || query.status === "rejected") filter.status = query.status;
  if (query.store) {
    const store = await col(db, "stores").findOne({ slug: query.store.toLowerCase() }, { projection: { _id: 1 } });
    filter.storeId = store?._id ?? new ObjectId("000000000000000000000000");
  }
  const q = (query.q ?? "").trim().slice(0, 80);
  if (q) filter["payload.title"] = { $regex: escapeRegex(q), $options: "i" };
  // Pending items are worked oldest first; decided items are browsed newest first.
  const sort = filter.status === "pending" ? ({ createdAt: 1 } as const) : ({ createdAt: -1 } as const);
  const result = await paginate(
    () => col(db, "submissions").countDocuments(filter),
    (skip) => col(db, "submissions").find(filter).sort(sort).skip(skip).limit(PAGE_SIZE).toArray(),
    query.page,
  );
  const [stores, users] = await Promise.all([storesById(db, result.rows.map((r) => r.storeId)), namesById(db, result.rows.map((r) => r.submitterId))]);
  return {
    ...result,
    rows: result.rows.map((s) => ({
      id: s._id.toHexString(),
      type: s.type === "deal" ? "deal" : "coupon",
      title: String((s.payload as { title?: unknown }).title ?? "(no title)"),
      status: s.status,
      storeName: (s.storeId && stores.get(s.storeId.toHexString())?.name) || "Unknown store",
      submittedBy: users.get(String(s.submitterId))?.name ?? "Deleted account",
      createdAt: s.createdAt,
      ...(s.moderatedAt ? { moderatedAt: s.moderatedAt } : {}),
    })),
  };
}

export type ContributorSummary = {
  id?: string;
  name: string;
  memberSince?: Date;
  suspended: boolean;
  submissions: Record<SubmissionStatus, number>;
  reviews: Record<ReviewStatus, number>;
};

export async function contributorSummary(db: Db, userRef: unknown): Promise<ContributorSummary> {
  const id = String(userRef ?? "");
  const empty: ContributorSummary = {
    name: "Deleted account",
    suspended: false,
    submissions: { pending: 0, approved: 0, rejected: 0 },
    reviews: { pending: 0, approved: 0, rejected: 0, removed: 0 },
  };
  if (!isHex(id)) return empty;
  const oid = new ObjectId(id);
  const [user, subs, reviews] = await Promise.all([
    col(db, "users").findOne({ _id: oid }, { projection: { name: 1, createdAt: 1, status: 1 } }),
    col(db, "submissions").aggregate<{ _id: SubmissionStatus; n: number }>([{ $match: { submitterId: oid } }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
    col(db, "reviews").aggregate<{ _id: ReviewStatus; n: number }>([{ $match: { userId: oid } }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
  ]);
  if (!user) return empty;
  const summary: ContributorSummary = { ...empty, id, name: user.name, memberSince: user.createdAt, suspended: user.status === "suspended" };
  for (const s of subs) if (s._id in summary.submissions) summary.submissions[s._id] = s.n;
  for (const r of reviews) if (r._id in summary.reviews) summary.reviews[r._id] = r.n;
  return summary;
}

export type HistoryEntry = { id: string; action: string; actorName: string; at: Date; reason?: string; edited?: string[] };

export async function entityHistory(db: Db, entity: string, entityId: string): Promise<HistoryEntry[]> {
  const entries = await col(db, "audit_logs").find({ entity, entityId }).sort({ createdAt: -1 }).limit(50).toArray();
  const actors = await namesById(db, entries.map((e) => e.actorId));
  return entries.map((e: AuditLogDoc) => {
    const after = (e.after ?? {}) as { reason?: unknown; edited?: unknown };
    return {
      id: e._id.toHexString(),
      action: e.action,
      actorName: typeof e.actorId === "string" && !isHex(e.actorId) ? "System" : (actors.get(String(e.actorId))?.name ?? "Former staff member"),
      at: e.createdAt,
      ...(typeof after.reason === "string" ? { reason: after.reason } : {}),
      ...(after.edited && typeof after.edited === "object" ? { edited: Object.keys(after.edited as object) } : {}),
    };
  });
}

export type SubmissionDetail = {
  doc: SubmissionDoc;
  store: { name: string; slug: string; domain?: string; published: boolean } | null;
  submitter: ContributorSummary;
  moderatorName?: string;
  result?: { href: string; label: string };
  history: HistoryEntry[];
  duplicates: string[];
  signals: string[];
  warnings: string[];
};

const DAY = 86_400_000;

export async function loadSubmissionDetail(db: Db, id: string, now = new Date()): Promise<SubmissionDetail | null> {
  if (!isHex(id)) return null;
  const doc = await col(db, "submissions").findOne({ _id: new ObjectId(id), type: { $in: ["coupon", "deal"] } });
  if (!doc) return null;
  const store = doc.storeId ? await col(db, "stores").findOne({ _id: doc.storeId }, { projection: { name: 1, slug: 1, domain: 1, status: 1 } }) : null;
  const [submitter, history, moderator] = await Promise.all([
    contributorSummary(db, doc.submitterId),
    entityHistory(db, "submissions", id),
    doc.moderatorId ? namesById(db, [doc.moderatorId]) : Promise.resolve(new Map()),
  ]);
  const p = doc.payload as { code?: string; link?: string; offerUrl?: string; expiresAt?: string; title?: string };
  const link = doc.type === "deal" ? p.link : p.offerUrl;

  let result: SubmissionDetail["result"];
  if (doc.resultId) {
    if (doc.type === "coupon") {
      const c = await col(db, "coupons").findOne({ _id: doc.resultId }, { projection: { offerId: 1 } });
      if (c) result = { href: `/admin/coupons/${c.offerId}/`, label: `Coupon ${c.offerId}` };
    } else {
      const d = await col(db, "deals").findOne({ _id: doc.resultId }, { projection: { publicId: 1 } });
      if (d) result = { href: `/admin/deals/${d.publicId}/`, label: `Deal ${d.publicId}` };
    }
  }

  // Duplicates: the same offer already live, or the same offer key decided before.
  const duplicates: string[] = [];
  if (doc.status === "pending" && store) {
    if (doc.type === "coupon" && p.code) {
      const live = await findDuplicateCouponCodes(db, store._id, p.code, now);
      if (live.length) duplicates.push(`This code is already live on the store page (offer ${live.map((c) => c.offerId).join(", ")}). Approving it will be refused.`);
    }
    if (doc.type === "deal" && p.link) {
      const live = await col(db, "deals").findOne(
        { storeId: store._id, destinationUrl: p.link, status: "published", $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
        { projection: { publicId: 1 } },
      );
      if (live) duplicates.push(`A live deal already uses this link (deal ${live.publicId}).`);
    }
  }
  if (doc.dedupeKey) {
    const earlier = await col(db, "submissions")
      .find({ dedupeKey: doc.dedupeKey, _id: { $ne: doc._id } }, { projection: { status: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray();
    for (const e of earlier) duplicates.push(`The same offer was submitted before and ${e.status === "pending" ? "is waiting" : `was ${e.status}`} (${e.createdAt.toISOString().slice(0, 10)}).`);
  }

  const signals: string[] = [];
  if (submitter.memberSince && doc.createdAt.getTime() - submitter.memberSince.getTime() < DAY) signals.push("Submitted less than a day after the account was created.");
  if (submitter.submissions.rejected >= 3) signals.push(`The submitter has ${submitter.submissions.rejected} rejected submissions.`);
  if (submitter.submissions.pending >= 5) signals.push(`The submitter has ${submitter.submissions.pending} submissions waiting.`);
  if (submitter.suspended) signals.push("The submitter's account is suspended.");
  if (!submitter.id) signals.push("The submitter deleted their account.");
  if (link && store && !linkMatchesStoreDomain(link, store.domain)) signals.push("The link is not on the store's own website.");

  const warnings: string[] = [];
  if (!store || store.status !== "published") warnings.push("The store is not published, so this cannot be approved.");
  if (doc.status === "pending" && p.expiresAt && new Date(p.expiresAt) <= now) warnings.push("The end date has passed. Correct it or reject the submission.");

  return {
    doc,
    store: store ? { name: store.name, slug: store.slug, ...(store.domain ? { domain: store.domain } : {}), published: store.status === "published" } : null,
    submitter,
    ...(doc.moderatorId ? { moderatorName: moderator.get(String(doc.moderatorId))?.name ?? "Former staff member" } : {}),
    ...(result ? { result } : {}),
    history,
    duplicates,
    signals,
    warnings,
  };
}

/* --------------------------------- reviews -------------------------------- */

export type ReviewListQuery = { status?: string; store?: string; q?: string; reported?: boolean; page?: number };
export type ReviewListRow = {
  id: string;
  title: string;
  rating: number;
  status: ReviewStatus;
  storeName: string;
  authorName: string;
  reportCount: number;
  updatedAt: Date;
};

export async function listReviews(db: Db, query: ReviewListQuery): Promise<Page<ReviewListRow>> {
  const filter: Filter<ReviewDoc> = {};
  if (query.status && ["pending", "approved", "rejected", "removed"].includes(query.status)) filter.status = query.status as ReviewStatus;
  if (query.reported) filter.reportCount = { $gt: 0 };
  if (query.store) {
    const store = await col(db, "stores").findOne({ slug: query.store.toLowerCase() }, { projection: { _id: 1 } });
    filter.storeId = store?._id ?? new ObjectId("000000000000000000000000");
  }
  const q = (query.q ?? "").trim().slice(0, 80);
  if (q) filter.$or = [{ title: { $regex: escapeRegex(q), $options: "i" } }, { body: { $regex: escapeRegex(q), $options: "i" } }];
  const sort: Record<string, 1 | -1> = filter.status === "pending" ? { updatedAt: 1 } : query.reported ? { reportCount: -1, updatedAt: -1 } : { updatedAt: -1 };
  const result = await paginate(
    () => col(db, "reviews").countDocuments(filter),
    (skip) => col(db, "reviews").find(filter).sort(sort).skip(skip).limit(PAGE_SIZE).toArray(),
    query.page,
  );
  const [stores, users] = await Promise.all([storesById(db, result.rows.map((r) => r.storeId)), namesById(db, result.rows.map((r) => r.userId))]);
  return {
    ...result,
    rows: result.rows.map((r) => ({
      id: r._id.toHexString(),
      title: r.title,
      rating: r.rating,
      status: r.status,
      storeName: stores.get(r.storeId.toHexString())?.name ?? "Unknown store",
      authorName: r.authorName ?? users.get(String(r.userId))?.name ?? "Member",
      reportCount: r.reportCount ?? 0,
      updatedAt: r.updatedAt,
    })),
  };
}

export type ReviewDetail = {
  doc: ReviewDoc;
  store: { name: string; slug: string; published: boolean } | null;
  author: ContributorSummary;
  moderatorName?: string;
  reports: (Pick<ReviewReportDoc, "reason" | "note" | "status" | "createdAt"> & { id: string; reporterName: string })[];
  history: HistoryEntry[];
};

export async function loadReviewDetail(db: Db, id: string): Promise<ReviewDetail | null> {
  if (!isHex(id)) return null;
  const doc = await col(db, "reviews").findOne({ _id: new ObjectId(id) });
  if (!doc) return null;
  const [store, author, history, reports] = await Promise.all([
    col(db, "stores").findOne({ _id: doc.storeId }, { projection: { name: 1, slug: 1, status: 1 } }),
    contributorSummary(db, doc.userId),
    entityHistory(db, "reviews", id),
    col(db, "review_reports").find({ reviewId: doc._id }).sort({ createdAt: -1 }).limit(100).toArray(),
  ]);
  const people = await namesById(db, [doc.moderatedBy, ...reports.map((r) => r.reporterId)]);
  return {
    doc,
    store: store ? { name: store.name, slug: store.slug, published: store.status === "published" } : null,
    author,
    ...(doc.moderatedBy ? { moderatorName: people.get(String(doc.moderatedBy))?.name ?? "Former staff member" } : {}),
    reports: reports.map((r) => ({
      id: r._id.toHexString(),
      reason: r.reason,
      ...(r.note ? { note: r.note } : {}),
      status: r.status,
      createdAt: r.createdAt,
      reporterName: people.get(r.reporterId.toHexString())?.name ?? "Deleted account",
    })),
    history,
  };
}
