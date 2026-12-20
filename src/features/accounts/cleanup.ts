import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { recomputeStoreRating } from "@/features/reviews/repository";

/**
 * Runs after Better Auth deletes the user, their sessions and their login
 * (account) record (D-071, account deletion):
 * - reviews: deleted, and affected store ratings recomputed
 * - saved items, notifications and two-factor settings: deleted
 * - pending and rejected submissions: deleted
 * - approved submissions: kept (the published coupon or deal is site content)
 *   but unlinked from the account (submitterId removed); published records
 *   keep no link to the person either (createdBy removed)
 * One audit entry records the deletion by account id only (no email or name).
 */
export async function deleteCommunityDataForUser(db: Db, userIdHex: string, now = new Date()): Promise<void> {
  if (!ObjectId.isValid(userIdHex) || userIdHex.length !== 24) return;
  const userId = new ObjectId(userIdHex);

  const reviewStores = await col(db, "reviews").distinct("storeId", { userId, status: "approved" });
  await col(db, "reviews").deleteMany({ userId });
  for (const storeId of reviewStores) await recomputeStoreRating(db, storeId as ObjectId, now);

  await col(db, "saved_items").deleteMany({ userId });
  await col(db, "notifications").deleteMany({ userId });
  // Two-factor settings (Phase 8). Only staff use 2FA, and staff cannot delete
  // their account, so this normally removes nothing; it keeps deletion complete.
  await col(db, "two_factors").deleteMany({ userId });
  await col(db, "submissions").deleteMany({ submitterId: userId, status: { $in: ["pending", "rejected"] } });
  await col(db, "submissions").updateMany({ submitterId: userId }, { $unset: { submitterId: "" }, $set: { updatedAt: now } });
  await col(db, "coupons").updateMany({ createdBy: userId }, { $unset: { createdBy: "" } });
  await col(db, "deals").updateMany({ createdBy: userId }, { $unset: { createdBy: "" } });

  await appendAuditLog(db, { actorId: userId, action: "account.delete", entity: "users", entityId: userIdHex }, now);
}
