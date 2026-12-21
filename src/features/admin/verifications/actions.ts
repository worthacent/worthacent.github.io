"use server";

import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import type { FormState } from "@/features/accounts/form-state";
import { adminAction, auditStaffAction, type AdminContext } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, diff, expectedVersion } from "@/features/admin/catalog/shared";
import { getVerificationRulesDoc, saveVerificationRulesIfUnchanged, VERIFICATION_RULES_KEY } from "@/features/settings/repository";
import { addVerificationRecord } from "@/features/verification/repository";
import { verificationRulesSchema } from "@/features/verification/model";
import { col } from "@/lib/db/collections";
import { PUBLIC_ID_PATTERN } from "@/lib/ids";
import { localInputToDate } from "@/lib/time/zoned";
import { STAFF_METHODS, VERIFICATION_NOTE_MAX, VERIFICATION_NOTE_MIN, VOTE_FLAG_REASONS } from "./constants";

/**
 * Verification records (Phase 8D, D-080). Recording: `verification.record`
 * (moderators and up). Rules: `settings.manage` (administrators). A record
 * states what a person actually did; it is never derived from votes, clicks
 * or another site. Records are append-only: a correction is a new record.
 */

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Every public page that can show a coupon's verification state. */
const PUBLIC_TAGS = ["coupons", "stores", "home", "deals", "holidays", "categories", "directory"];

const RECORD_FIELDS = ["offer_id", "method", "result", "verified_at", "note", "confirm"] as const;
const echoRecord = (fd: FormData) => Object.fromEntries(RECORD_FIELDS.map((k) => [k, str(fd, k)]));

const DAY = 86_400_000;
const MAX_AGE_DAYS = 365;
const CLOCK_SKEW_MS = 5 * 60_000;

const record = adminAction({ permission: "verification.record", name: "verification.record" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const offerId = str(fd, "offer_id");
  if (!PUBLIC_ID_PATTERN.test(offerId)) return { status: "error", message: "That coupon was not found." };
  const coupon = await col(ctx.db, "coupons").findOne({ offerId }, { projection: { _id: 1, storeId: 1, offerId: 1 } });
  if (!coupon) return { status: "error", message: "That coupon was not found." };

  const errors: Record<string, string> = {};
  const now = new Date();
  const method = str(fd, "method");
  if (!(STAFF_METHODS as readonly string[]).includes(method)) errors.method = "Choose how the coupon was checked.";
  const result = str(fd, "result");
  if (result !== "success" && result !== "failure") errors.result = "Choose whether the code worked.";
  const rawDate = str(fd, "verified_at");
  const verifiedAt = rawDate ? localInputToDate(rawDate) : null;
  if (!verifiedAt) errors.verified_at = "Enter when the check happened (Eastern Time).";
  else if (verifiedAt.getTime() > now.getTime() + CLOCK_SKEW_MS) errors.verified_at = "The check cannot be in the future.";
  else if (verifiedAt.getTime() < now.getTime() - MAX_AGE_DAYS * DAY) errors.verified_at = `Record checks from the last ${MAX_AGE_DAYS} days only.`;
  const note = str(fd, "note").replace(/\r\n/g, "\n");
  if (note.length < VERIFICATION_NOTE_MIN || note.length > VERIFICATION_NOTE_MAX) {
    errors.note = `Describe what was checked and the outcome (${VERIFICATION_NOTE_MIN} to ${VERIFICATION_NOTE_MAX} characters). For a merchant confirmation, say who confirmed it and where that is recorded.`;
  } else if (/\p{Cc}/u.test(note.replace(/\n/g, ""))) errors.note = "Remove control characters from the note.";
  if (fd.get("confirm") !== "yes") errors.confirm = "Confirm that this check really happened as described.";
  if (Object.keys(errors).length || !verifiedAt) return { status: "error", fieldErrors: errors, values: echoRecord(fd) };

  const actorId = new ObjectId(ctx.viewer.userId);
  // A double-submitted form must not count the same check twice.
  const duplicate = await col(ctx.db, "coupon_verifications").findOne(
    { couponId: coupon._id, actorId, source: method as (typeof STAFF_METHODS)[number], result: result as "success" | "failure", verifiedAt, createdAt: { $gt: new Date(now.getTime() - 10 * 60_000) } },
    { projection: { _id: 1 } },
  );
  if (duplicate) return { status: "error", message: "This check is already recorded.", values: echoRecord(fd) };

  const saved = await addVerificationRecord(
    ctx.db,
    {
      couponId: coupon._id,
      storeId: coupon.storeId,
      source: method as (typeof STAFF_METHODS)[number],
      result: result as "success" | "failure",
      evidenceStatus: "none",
      actorId,
      verifiedAt,
      details: note,
    },
    now,
  );
  await auditStaffAction(
    ctx,
    {
      action: "verification.record",
      entity: "coupon",
      entityId: offerId,
      after: { recordId: saved.id.toHexString(), source: method, result, verifiedAt: verifiedAt.toISOString(), status: saved.summary.status },
    },
    now,
  );
  for (const tag of PUBLIC_TAGS) updateTag(tag);
  redirect(`/admin/verifications/${offerId}/?saved=recorded`);
});

export async function recordVerificationAction(prev: FormState, fd: FormData): Promise<FormState> {
  return record(prev, fd);
}

const RULE_FIELDS = ["updated_at", "stale_after_days", "recheck_failed_votes", "min_records"] as const;

const saveRules = adminAction({ permission: "settings.manage", name: "settings.verification_rules" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const values = Object.fromEntries(RULE_FIELDS.map((k) => [k, str(fd, k)]));
  const num = (k: string) => (/^\d{1,4}$/.test(str(fd, k)) ? Number(str(fd, k)) : NaN);
  const candidate = { staleAfterDays: num("stale_after_days"), recheckFailedVoteThreshold: num("recheck_failed_votes"), minRecordsForSuccessRate: num("min_records") };
  const errors: Record<string, string> = {};
  if (!(candidate.staleAfterDays >= 1 && candidate.staleAfterDays <= 365)) errors.stale_after_days = "Enter a whole number of days from 1 to 365.";
  if (!(candidate.recheckFailedVoteThreshold >= 1 && candidate.recheckFailedVoteThreshold <= 1000)) errors.recheck_failed_votes = "Enter a whole number from 1 to 1000.";
  if (!(candidate.minRecordsForSuccessRate >= 1 && candidate.minRecordsForSuccessRate <= 1000)) errors.min_records = "Enter a whole number from 1 to 1000.";
  const parsed = verificationRulesSchema.safeParse(candidate);
  if (Object.keys(errors).length || !parsed.success) return { status: "error", fieldErrors: errors, values };

  const current = await getVerificationRulesDoc(ctx.db);
  const expected = expectedVersion(fd);
  const now = new Date();
  if ((current.updatedAt?.getTime() ?? null) !== (expected?.getTime() ?? null) || !(await saveVerificationRulesIfUnchanged(ctx.db, parsed.data, current.updatedAt, now))) {
    return { status: "error", message: CONFLICT_MESSAGE, values };
  }
  const change = diff(current.rules, parsed.data, ["staleAfterDays", "recheckFailedVoteThreshold", "minRecordsForSuccessRate"]);
  if (change.changed.length) {
    await auditStaffAction(ctx, { action: "settings.update", entity: "settings", entityId: VERIFICATION_RULES_KEY, before: change.before, after: change.after }, now);
  }
  for (const tag of PUBLIC_TAGS) updateTag(tag);
  redirect("/admin/settings/?saved=settings_saved");
});

export async function saveVerificationRulesAction(prev: FormState, fd: FormData): Promise<FormState> {
  return saveRules(prev, fd);
}

/* ------------------------------------------------------------------ */
/* Community vote moderation (Phase 9, D-082)                          */
/* ------------------------------------------------------------------ */

/**
 * Sets a vote aside (flagged) or restores it. A flagged vote stays stored but
 * no longer counts in public tallies or the recheck queue. Votes never change
 * a coupon's verification status, so nothing else is recomputed.
 */
const flagVote = adminAction({ permission: "verification.record", name: "vote.flag" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const offerId = str(fd, "offer_id");
  const voteId = str(fd, "vote_id");
  const decision = str(fd, "decision");
  if (!PUBLIC_ID_PATTERN.test(offerId) || !/^[0-9a-f]{24}$/.test(voteId) || (decision !== "flag" && decision !== "restore")) {
    return { status: "error", message: "That vote was not found." };
  }
  const reason = str(fd, "reason");
  if (decision === "flag" && !(VOTE_FLAG_REASONS as readonly string[]).includes(reason)) {
    return { status: "error", fieldErrors: { reason: "Choose why this vote should not count." }, values: { reason } };
  }
  const coupon = await col(ctx.db, "coupons").findOne({ offerId }, { projection: { _id: 1 } });
  if (!coupon) return { status: "error", message: "That vote was not found." };
  const now = new Date();
  const flagged = decision === "flag";
  // Only a change is written and audited: the filter includes the current state.
  const res = await col(ctx.db, "coupon_votes").findOneAndUpdate(
    { _id: new ObjectId(voteId), couponId: coupon._id, flagged: !flagged },
    { $set: { flagged } },
    { projection: { vote: 1 } },
  );
  if (!res) return { status: "error", message: flagged ? "This vote is already set aside." : "This vote already counts." };
  await auditStaffAction(
    ctx,
    {
      action: flagged ? "vote.flag" : "vote.restore",
      entity: "coupon",
      entityId: offerId,
      before: { voteId, flagged: !flagged },
      after: { voteId, flagged, vote: res.vote, ...(flagged ? { reason } : {}) },
    },
    now,
  );
  for (const tag of PUBLIC_TAGS) updateTag(tag);
  redirect(`/admin/verifications/${offerId}/?saved=${flagged ? "vote_flagged" : "vote_restored"}#v-votes`);
});

export async function flagVoteAction(prev: FormState, fd: FormData): Promise<FormState> {
  return flagVote(prev, fd);
}
