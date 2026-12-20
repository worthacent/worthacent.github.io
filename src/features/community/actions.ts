"use server";

import { ObjectId } from "mongodb";
import { headers } from "next/headers";
import { updateTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { checkLimits, isAllowedOrigin, retryMessage, type LimitScope } from "@/lib/auth/guards";
import { accountSchemaReady, reviewReportsReady } from "@/lib/auth/readiness";
import { can } from "@/lib/auth/permissions";
import { getViewer, mustSetUpTwoFactor, type Viewer } from "@/lib/auth/viewer";
import { redactForLog } from "@/lib/auth/log";
import { findPublishedStoreBySlug } from "@/features/stores/repository";
import { fieldErrors } from "@/features/accounts/schemas";
import type { FormState } from "@/features/accounts/form-state";
import { createOfferSubmission, decideSubmission } from "@/features/submissions/repository";
import {
  couponSubmissionSchema,
  dealSubmissionSchema,
  linkMatchesStoreDomain,
  moderationDecisionSchema,
  offerDedupeKey,
  reviewSubmissionSchema,
} from "@/features/submissions/schemas";
import { moderateReview, saveOwnReview } from "@/features/reviews/repository";
import { isValidSavedRef, setSaved } from "@/features/saved/repository";
import { reportReview } from "@/features/review-reports/repository";
import { REVIEW_REPORT_NOTE_MAX, REVIEW_REPORT_REASONS, type ReviewReportReason } from "@/features/review-reports/model";

/**
 * Community Server Actions (D-071). Guests are refused: submitting, reviewing
 * and saving need a signed-in account with a CONFIRMED email address.
 * Moderation needs the moderator or administrator role, checked here on the
 * server for every call.
 */

const BLOCKED: FormState = { status: "error", message: "This request was blocked. Reload the page and try again." };
const SIGN_IN: FormState = { status: "error", message: "Please sign in to continue." };
const VERIFY: FormState = { status: "error", message: "Please confirm your email address before contributing." };

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function echo(fd: FormData, keys: string[]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const k of keys) {
    const all = fd.getAll(k).filter((v): v is string => typeof v === "string");
    out[k] = all.length > 1 || k === "labels" ? all : (all[0] ?? "");
  }
  return out;
}

type Ctx = { viewer: Viewer; userId: ObjectId; h: Headers } | { error: FormState };

async function contributor(scope: LimitScope, opts: { staff?: boolean } = {}): Promise<Ctx> {
  const h = await headers();
  if (!isAllowedOrigin(h)) return { error: BLOCKED };
  const db = await getDb();
  if (!(await accountSchemaReady(db))) return { error: SIGN_IN };
  const viewer = await getViewer();
  if (!viewer) return { error: SIGN_IN };
  if (!viewer.emailVerified) return { error: VERIFY };
  if (opts.staff && (!can(viewer.role, "moderation.manage") || mustSetUpTwoFactor(viewer))) {
    return { error: { status: "error", message: "You do not have permission to do that." } };
  }
  const limit = await checkLimits(db, h, scope, { userId: viewer.userId });
  if (!limit.allowed) return { error: { status: "error", message: retryMessage(limit.retryAt) } };
  return { viewer, userId: new ObjectId(viewer.userId), h };
}

function logFailure(where: string, err: unknown): void {
  console.error(`[community] ${where}: ${redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error")}`);
}

const COUPON_FIELDS = ["store", "offerUrl", "code", "discountType", "title", "expiresAt", "description", "minSpend", "restrictions", "products", "evidence"];
const DEAL_FIELDS = ["store", "title", "reasons", "link", "productName", "introduction", "discountType", "originalPrice", "salePrice", "promoCode", "startsAt", "expiresAt", "details", "labels", "customLabels"];

export async function submitCouponAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = echo(fd, COUPON_FIELDS);
  const parsed = couponSubmissionSchema().safeParse(Object.fromEntries(COUPON_FIELDS.map((k) => [k, str(fd, k)])));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const ctx = await contributor("submit-offer");
  if ("error" in ctx) return { ...ctx.error, values };
  const db = await getDb();
  const store = await findPublishedStoreBySlug(db, parsed.data.store);
  if (!store) return { status: "error", fieldErrors: { store: "Choose a store from the list." }, values };
  if (!linkMatchesStoreDomain(parsed.data.offerUrl, store.domain)) {
    return { status: "error", fieldErrors: { offerUrl: `The link must be on ${store.name}'s website${store.domain ? ` (${store.domain})` : ""}.` }, values };
  }
  try {
    const result = await createOfferSubmission(db, {
      type: "coupon",
      submitterId: ctx.userId,
      storeId: store._id,
      dedupeKey: offerDedupeKey("coupon", store._id.toHexString(), { code: parsed.data.code, url: parsed.data.offerUrl, title: parsed.data.title }),
      data: parsed.data,
    });
    if (!result.ok) {
      return {
        status: "error",
        message: result.reason === "duplicate_live" ? `This code is already listed on the ${store.name} page.` : "This coupon was already submitted and is waiting for review.",
        values,
      };
    }
  } catch (err) {
    logFailure("submit-coupon", err);
    return { status: "error", message: "Your coupon could not be saved. Please try again.", values };
  }
  return { status: "success", message: "Thanks! Your coupon was sent for review. You can follow its status under My coupons." };
}

export async function submitDealAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = echo(fd, DEAL_FIELDS);
  const input = Object.fromEntries(DEAL_FIELDS.map((k) => [k, k === "labels" ? fd.getAll(k).filter((v) => typeof v === "string") : str(fd, k)]));
  const parsed = dealSubmissionSchema().safeParse(input);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const ctx = await contributor("submit-offer");
  if ("error" in ctx) return { ...ctx.error, values };
  const db = await getDb();
  const store = await findPublishedStoreBySlug(db, parsed.data.store);
  if (!store) return { status: "error", fieldErrors: { store: "Choose a store from the list." }, values };
  if (!linkMatchesStoreDomain(parsed.data.link, store.domain)) {
    return { status: "error", fieldErrors: { link: `The link must be on ${store.name}'s website${store.domain ? ` (${store.domain})` : ""}.` }, values };
  }
  try {
    const result = await createOfferSubmission(db, {
      type: "deal",
      submitterId: ctx.userId,
      storeId: store._id,
      dedupeKey: offerDedupeKey("deal", store._id.toHexString(), { url: parsed.data.link }),
      data: parsed.data,
    });
    if (!result.ok) {
      return {
        status: "error",
        message: result.reason === "duplicate_live" ? "This product link is already listed as a deal." : "This deal was already submitted and is waiting for review.",
        values,
      };
    }
  } catch (err) {
    logFailure("submit-deal", err);
    return { status: "error", message: "Your deal could not be saved. Please try again.", values };
  }
  return { status: "success", message: "Thanks! Your deal was sent for review. You can follow its status under My deals." };
}

export async function submitReviewAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const keys = ["store", "rating", "title", "body"];
  const values = echo(fd, keys);
  const parsed = reviewSubmissionSchema.safeParse(Object.fromEntries(keys.map((k) => [k, str(fd, k)])));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const ctx = await contributor("submit-review");
  if ("error" in ctx) return { ...ctx.error, values };
  const db = await getDb();
  const store = await findPublishedStoreBySlug(db, parsed.data.store);
  if (!store) return { status: "error", fieldErrors: { store: "Choose a store from the list." }, values };
  try {
    const result = await saveOwnReview(db, {
      userId: ctx.userId,
      authorName: ctx.viewer.name,
      storeId: store._id,
      rating: parsed.data.rating,
      title: parsed.data.title,
      body: parsed.data.body,
    });
    if (!result.ok) return { status: "error", message: "You have reached the edit limit for this review.", values };
    // An edit of a published review hides it until it is approved again.
    updateTag(`store:${store.slug}`);
    return {
      status: "success",
      message: result.created
        ? `Thanks! Your review of ${store.name} was sent for review. It appears once a moderator approves it.`
        : `Your review of ${store.name} was updated and sent for review again. It is hidden until a moderator approves it.`,
    };
  } catch (err) {
    logFailure("submit-review", err);
    return { status: "error", message: "Your review could not be saved. Please try again.", values };
  }
}

export type SaveState = { saved: boolean; error?: string; signIn?: boolean };

export async function toggleSavedAction(kind: string, id: string, save: boolean): Promise<SaveState> {
  const ref = { kind, id };
  if (!isValidSavedRef(ref)) return { saved: false, error: "This item cannot be saved." };
  const ctx = await contributor("save");
  if ("error" in ctx) {
    return { saved: !save, signIn: ctx.error === SIGN_IN, error: ctx.error === SIGN_IN ? undefined : ctx.error.message };
  }
  const result = await setSaved(await getDb(), ctx.userId, ref, save);
  if (!result.ok) return { saved: !save, error: result.reason === "limit" ? "You have saved the maximum of 500 items." : "This item is no longer available." };
  return { saved: result.saved };
}

export async function moderateAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const kind = str(fd, "kind");
  const id = str(fd, "id");
  const parsed = moderationDecisionSchema.safeParse({ decision: str(fd, "decision"), reason: str(fd, "reason") || undefined });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values: { reason: str(fd, "reason") } };
  if (!ObjectId.isValid(id) || id.length !== 24 || !["coupon", "deal", "review"].includes(kind)) return { status: "error", message: "Unknown item." };
  const ctx = await contributor("moderate", { staff: true });
  if ("error" in ctx) return ctx.error;
  const db = await getDb();
  const decision = parsed.data.decision === "reject" ? { decision: "reject" as const, reason: parsed.data.reason } : { decision: "approve" as const };
  try {
    if (kind === "review") {
      const r = await moderateReview(db, new ObjectId(id), { userId: ctx.userId }, decision);
      if (!r.ok) return { status: "error", message: moderationError(r.reason) };
      const store = await col(db, "stores").findOne({ _id: r.storeId }, { projection: { slug: 1 } });
      if (store) updateTag(`store:${store.slug}`);
      updateTag("home");
    } else {
      const r = await decideSubmission(db, new ObjectId(id), { userId: ctx.userId }, decision);
      if (!r.ok) return { status: "error", message: moderationError(r.reason) };
      if (decision.decision === "approve") {
        if (r.storeSlug) updateTag(`store:${r.storeSlug}`);
        updateTag(r.type === "deal" ? "deals" : "coupons");
        updateTag("home");
      }
    }
  } catch (err) {
    logFailure("moderate", err);
    return { status: "error", message: "The decision could not be saved. Please try again." };
  }
  return { status: "success", message: decision.decision === "approve" ? "Approved and published." : "Rejected. The submitter can see your reason." };
}

function moderationError(reason: string): string {
  switch (reason) {
    case "own_content":
      return "You cannot moderate your own contribution. Another moderator must decide it.";
    case "not_pending":
      return "This item was already decided by another moderator.";
    case "store_unavailable":
      return "The store is no longer published, so this cannot be approved.";
    case "duplicate_live":
      return "This code went live on the store page meanwhile, so it was not published again.";
    case "invalid":
      return "This submission has values that cannot be published. Reject it with a reason.";
    default:
      return "This item was not found.";
  }
}

/**
 * A member reports a published review (Phase 8C, D-079). One report per
 * member per review; the review stays published until staff decide.
 */
export async function reportReviewAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const reviewId = str(fd, "reviewId");
  const reason = str(fd, "reason");
  const note = str(fd, "note").trim().replace(/\s+/g, " ");
  const values = { reason, note };
  if (!(REVIEW_REPORT_REASONS as readonly string[]).includes(reason)) return { status: "error", fieldErrors: { reason: "Choose a reason." }, values };
  if (note.length > REVIEW_REPORT_NOTE_MAX) return { status: "error", fieldErrors: { note: `Use at most ${REVIEW_REPORT_NOTE_MAX} characters.` }, values };
  if (reason === "other" && note.length < 10) return { status: "error", fieldErrors: { note: "Tell us what is wrong (at least 10 characters)." }, values };
  if (!ObjectId.isValid(reviewId) || reviewId.length !== 24) return { status: "error", message: "This review was not found." };
  const ctx = await contributor("report-review");
  if ("error" in ctx) return { ...ctx.error, values };
  const db = await getDb();
  if (!(await reviewReportsReady(db))) return { status: "error", message: "Reporting is not available yet. Please try again later.", values };
  try {
    const r = await reportReview(db, { reviewId: new ObjectId(reviewId), reporterId: ctx.userId, reason: reason as ReviewReportReason, ...(note ? { note } : {}) });
    if (!r.ok) {
      if (r.reason === "already_reported") return { status: "success", message: "You already reported this review. A moderator will look at it." };
      if (r.reason === "own_review") return { status: "error", message: "You cannot report your own review." };
      return { status: "error", message: "This review was not found." };
    }
  } catch (err) {
    logFailure("report-review", err);
    return { status: "error", message: "Your report could not be saved. Please try again.", values };
  }
  return { status: "success", message: "Thanks for the report. A moderator will look at this review; it stays visible until then." };
}
