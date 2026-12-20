import "server-only";
import { ObjectId, type ClientSession, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { auditLogDocSchema, type AuditLogDoc } from "@/features/admin/model";

/**
 * Append-only. There is deliberately no update or delete function for audit logs.
 * `session` writes the entry inside the caller's transaction (store merge, D-078).
 */
export async function appendAuditLog(db: Db, entry: Omit<AuditLogDoc, "_id" | "createdAt">, now = new Date(), session?: ClientSession): Promise<ObjectId> {
  const doc = auditLogDocSchema.parse({ ...entry, _id: new ObjectId(), createdAt: now });
  await col(db, "audit_logs").insertOne(doc, session ? { session } : {});
  return doc._id;
}
