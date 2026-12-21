import "server-only";
import type { ClientSession, Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { STORE_METRICS } from "./model";

/**
 * Store merge (D-078) and daily statistics (D-082). The merge moves the
 * duplicate's click rows to the store that stays; this moves its per-store
 * daily totals the same way, inside the same transaction:
 * - a day and metric only the duplicate has is re-assigned to the target;
 * - a day and metric both stores have is added into the target's row (store
 *   metrics are additive click counts, `STORE_METRICS`);
 * - the duplicate's rows are then deleted, so a total is never counted twice,
 *   and running the merge again finds nothing to move.
 * Site-wide rows (no `storeId`) are not touched. For days whose click rows
 * still exist, a later rollup recounts the target from the moved rows and gets
 * the same sum.
 *
 * The caller must only call this when the collection exists: a write inside a
 * transaction would otherwise create it implicitly, without its validator.
 */
export async function moveStoreDailyStatistics(db: Db, sourceId: ObjectId, targetId: ObjectId, now: Date, session: ClientSession): Promise<number> {
  const stats = col(db, "daily_statistics");
  const filter = { storeId: sourceId, metric: { $in: [...STORE_METRICS] } };
  const rows = await stats.find(filter, { session, projection: { day: 1, metric: 1, value: 1 } }).toArray();
  for (let i = 0; i < rows.length; i += 1000) {
    await stats.bulkWrite(
      rows.slice(i, i + 1000).map((r) => ({
        updateOne: {
          filter: { storeId: targetId, day: r.day, metric: r.metric },
          update: { $inc: { value: r.value }, $set: { computedAt: now } },
          upsert: true,
        },
      })),
      { session, ordered: true },
    );
  }
  if (rows.length) await stats.deleteMany(filter, { session });
  return rows.length;
}
