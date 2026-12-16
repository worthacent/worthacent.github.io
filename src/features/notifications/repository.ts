import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { notificationDocSchema, type NotificationDoc, type NotificationType } from "./model";

export async function notifyUser(
  db: Db,
  input: { userId: ObjectId; type: NotificationType; title: string; body?: string; href?: string },
  now = new Date(),
): Promise<void> {
  const doc = notificationDocSchema.parse({ _id: new ObjectId(), ...input, createdAt: now });
  await col(db, "notifications").insertOne(doc);
}

export async function listNotifications(db: Db, userId: ObjectId, limit = 50): Promise<NotificationDoc[]> {
  return col(db, "notifications").find({ userId }).sort({ createdAt: -1 }).limit(Math.min(100, limit)).toArray();
}

export async function countUnreadNotifications(db: Db, userId: ObjectId): Promise<number> {
  return col(db, "notifications").countDocuments({ userId, readAt: { $exists: false } }, { limit: 100 });
}

/** Marks the user's own notifications read. The userId filter is the access control. */
export async function markNotificationsRead(db: Db, userId: ObjectId, now = new Date()): Promise<number> {
  const r = await col(db, "notifications").updateMany({ userId, readAt: { $exists: false } }, { $set: { readAt: now } });
  return r.modifiedCount;
}
