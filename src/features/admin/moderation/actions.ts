"use server";

import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { col } from "@/lib/db/collections";
import type { FormState } from "@/features/accounts/form-state";
import { fieldErrors as zodFieldErrors } from "@/features/accounts/schemas";
import { ADMIN_DENIED, adminAction, type AdminContext } from "@/features/admin/guard";
import { decideSubmission, toStoredPayload } from "@/features/submissions/repository";
import { couponSubmissionSchema, dealSubmissionSchema, linkMatchesStoreDomain, offerDedupeKey } from "@/features/submissions/schemas";
import { moderateReview } from "@/features/reviews/repository";
import { dismissReports, removeReview } from "@/features/review-reports/repository";
import { composeReason, COUPON_EDIT_FIELDS, DEAL_EDIT_FIELDS, REVIEW_REJECT_REASONS, SUBMISSION_REJECT_REASONS } from "./reasons";

/**
 * Moderation Server Actions in the admin shell (Phase 8C, D-079). Each runs
 * the admin guard (Origin, schema, session, `moderation.manage`, the 2FA rule,
 * rate limit). The decision itself reuses the Phase 7 repositories, which
 * refuse a moderator's own content and decide each item once.
 */

const isHex = (v: string) => /^[0-9a-f]{24}$/.test(v);
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};


function echo(fd: FormData, keys: readonly string[]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const k of keys) out[k] = k === "labels" ? fd.getAll(k).filter((v): v is string => typeof v === "string") : str(fd, k);
  return out;
}

function decisionError(reason: string): string {
  switch (reason) {
    case "own_content":
      return "You cannot moderate your own contribution. Another moderator must decide it.";
    case "not_pending":
      return "This item was already decided, or changed while you were looking at it. Reload the page.";
    case "not_approved":
      return "Only published reviews can be removed. Reload the page.";
    case "store_unavailable":
      return "The store is no longer published, so this cannot be approved.";
    case "duplicate_live":
      return "This code is already live on the store page, so it was not published again.";
    case "invalid":
      return "These values cannot be published. Correct them or reject the submission.";
    default:
      return "This item was not found.";
  }
}

const decide = adminAction({ permission: "moderation.manage", name: "submission.decide" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const id = str(fd, "id");
  if (!isHex(id)) return ADMIN_DENIED;
  const sub = await col(ctx.db, "submissions").findOne({ _id: new ObjectId(id), type: { $in: ["coupon", "deal"] } });
  if (!sub) return ADMIN_DENIED;
  const type = sub.type === "deal" ? "deal" : "coupon";
  const keys = type === "deal" ? DEAL_EDIT_FIELDS : COUPON_EDIT_FIELDS;
  const values = { ...echo(fd, keys), decision: str(fd, "decision"), reason_preset: str(fd, "reason_preset"), reason: str(fd, "reason") };
  const actor = { userId: new ObjectId(ctx.viewer.userId) };
  const decision = str(fd, "decision");

  if (decision === "reject") {
    const reason = composeReason(SUBMISSION_REJECT_REASONS, str(fd, "reason_preset"), str(fd, "reason"));
    if (!reason.ok) return { status: "error", fieldErrors: { [str(fd, "reason_preset") ? "reason" : "reason_preset"]: reason.message }, values };
    const r = await decideSubmission(ctx.db, sub._id, actor, { decision: "reject", reason: reason.reason });
    if (!r.ok) return { status: "error", message: decisionError(r.reason), values };
    redirect(`/admin/submissions/${id}/?saved=rejected`);
  }
  if (decision !== "approve") return ADMIN_DENIED;

  // Edit-before-approve: the form carries the (possibly corrected) values,
  // checked with the same rules as the public submission form.
  const store = sub.storeId ? await col(ctx.db, "stores").findOne({ _id: sub.storeId }, { projection: { slug: 1, name: 1, domain: 1, status: 1 } }) : null;
  if (!store || store.status !== "published") return { status: "error", message: decisionError("store_unavailable"), values };
  const raw: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, k === "labels" ? fd.getAll(k).filter((v): v is string => typeof v === "string") : str(fd, k)]));
  raw.store = store.slug;
  const parsed = type === "deal" ? dealSubmissionSchema().safeParse(raw) : couponSubmissionSchema().safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: zodFieldErrors(parsed.error), values, message: "Correct the highlighted fields, or reject the submission." };
  const data = parsed.data as Record<string, unknown> & { link?: string; offerUrl?: string; code?: string; title?: string };
  const link = type === "deal" ? data.link! : data.offerUrl!;
  if (!linkMatchesStoreDomain(link, store.domain)) {
    return { status: "error", fieldErrors: { [type === "deal" ? "link" : "offerUrl"]: `The link must be on ${store.name}'s website${store.domain ? ` (${store.domain})` : ""}.` }, values };
  }
  const payload = toStoredPayload(type, parsed.data as never);
  const dedupeKey = offerDedupeKey(type, store._id.toHexString(), { code: data.code, url: link, title: data.title });
  const r = await decideSubmission(ctx.db, sub._id, actor, { decision: "approve", edited: { payload, dedupeKey } });
  if (!r.ok) return { status: "error", message: decisionError(r.reason), values };
  if (r.storeSlug) updateTag(`store:${r.storeSlug}`);
  updateTag(r.type === "deal" ? "deals" : "coupons");
  updateTag("home");
  redirect(`/admin/submissions/${id}/?saved=approved`);
});

export async function decideSubmissionAction(prev: FormState, fd: FormData): Promise<FormState> {
  return decide(prev, fd);
}

const reviewDecision = adminAction({ permission: "moderation.manage", name: "review.decide" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const id = str(fd, "id");
  if (!isHex(id)) return ADMIN_DENIED;
  const reviewId = new ObjectId(id);
  const actorId = new ObjectId(ctx.viewer.userId);
  const decision = str(fd, "decision");
  const values = { decision: str(fd, "decision"), reason_preset: str(fd, "reason_preset"), reason: str(fd, "reason") };
  let saved: string;
  let storeId: ObjectId | undefined;

  if (decision === "approve") {
    const r = await moderateReview(ctx.db, reviewId, { userId: actorId }, { decision: "approve" });
    if (!r.ok) return { status: "error", message: decisionError(r.reason), values };
    storeId = r.storeId;
    saved = "approved";
  } else if (decision === "reject" || decision === "remove") {
    const reason = composeReason(REVIEW_REJECT_REASONS, str(fd, "reason_preset"), str(fd, "reason"));
    if (!reason.ok) return { status: "error", fieldErrors: { [str(fd, "reason_preset") ? "reason" : "reason_preset"]: reason.message }, values };
    const r =
      decision === "reject"
        ? await moderateReview(ctx.db, reviewId, { userId: actorId }, { decision: "reject", reason: reason.reason })
        : await removeReview(ctx.db, reviewId, actorId, reason.reason);
    if (!r.ok) return { status: "error", message: decisionError(r.reason), values };
    storeId = r.storeId;
    saved = decision === "reject" ? "rejected" : "removed";
  } else if (decision === "dismiss_reports") {
    const review = await col(ctx.db, "reviews").findOne({ _id: reviewId }, { projection: { userId: 1 } });
    if (!review) return ADMIN_DENIED;
    if (String(review.userId) === ctx.viewer.userId) return { status: "error", message: decisionError("own_content") };
    await dismissReports(ctx.db, reviewId, actorId);
    saved = "dismissed";
  } else {
    return ADMIN_DENIED;
  }
  if (storeId) {
    const store = await col(ctx.db, "stores").findOne({ _id: storeId }, { projection: { slug: 1 } });
    if (store) updateTag(`store:${store.slug}`);
    updateTag("home");
    updateTag("reviews");
  }
  redirect(`/admin/reviews/${id}/?saved=${saved}`);
});

export async function decideReviewAction(prev: FormState, fd: FormData): Promise<FormState> {
  return reviewDecision(prev, fd);
}
