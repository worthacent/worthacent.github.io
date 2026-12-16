import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";

/**
 * The signed-in devices list. Read directly (not through auth.api.listSessions)
 * so session TOKENS never reach a page: only ids, dates and the device label.
 * Every query is filtered by userId, which is the access control.
 */
export type DeviceSession = { id: string; device: string; createdAt: Date; lastActiveAt: Date; expiresAt: Date; current: boolean };

export async function listDeviceSessions(db: Db, userId: ObjectId, currentSessionId: string, now = new Date()): Promise<DeviceSession[]> {
  const rows = await col(db, "sessions")
    .find({ userId, expiresAt: { $gt: now } }, { projection: { userAgent: 1, createdAt: 1, updatedAt: 1, expiresAt: 1 } })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();
  return rows.map((r) => ({
    id: r._id.toHexString(),
    device: r.userAgent || "Unknown device",
    createdAt: r.createdAt,
    lastActiveAt: r.updatedAt,
    expiresAt: r.expiresAt,
    current: r._id.toHexString() === currentSessionId,
  }));
}

/** Signs out one of the user's own devices. Returns false for another user's or an unknown session. */
export async function revokeDeviceSession(db: Db, userId: ObjectId, sessionId: string): Promise<boolean> {
  if (!ObjectId.isValid(sessionId) || sessionId.length !== 24) return false;
  const r = await col(db, "sessions").deleteOne({ _id: new ObjectId(sessionId), userId });
  return r.deletedCount === 1;
}

/** Signs out every device, optionally keeping the current one. */
export async function revokeAllSessions(db: Db, userId: ObjectId, keepSessionId?: string): Promise<number> {
  const filter = keepSessionId && ObjectId.isValid(keepSessionId) ? { userId, _id: { $ne: new ObjectId(keepSessionId) } } : { userId };
  const r = await col(db, "sessions").deleteMany(filter);
  return r.deletedCount;
}
