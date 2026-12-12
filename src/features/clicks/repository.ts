import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { clickEventDocSchema, type ClickEventDoc } from "@/features/clicks/model";

export type NewClickEvent = Omit<ClickEventDoc, "_id" | "createdAt">;

/**
 * Records one outbound click. This is the only write path for click analytics.
 * Clicks are a separate metric: they never count as redemptions or verification.
 */
export async function recordClickEvent(db: Db, input: NewClickEvent, now = new Date()): Promise<ObjectId> {
  const doc = clickEventDocSchema.parse({ ...input, _id: new ObjectId(), createdAt: now });
  await col(db, "click_events").insertOne(doc);
  return doc._id;
}
