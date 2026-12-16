import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { countUnreadNotifications } from "@/features/notifications/repository";
import { countOwnSubmissions } from "@/features/submissions/repository";

export type AccountOverview = {
  submissions: Awaited<ReturnType<typeof countOwnSubmissions>>;
  reviews: { pending: number; approved: number; rejected: number };
  saved: number;
  unread: number;
};

export async function loadAccountOverview(db: Db, userIdHex: string): Promise<AccountOverview> {
  const userId = new ObjectId(userIdHex);
  const [submissions, reviewRows, saved, unread] = await Promise.all([
    countOwnSubmissions(db, userId),
    col(db, "reviews").aggregate<{ _id: string; n: number }>([{ $match: { userId } }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
    col(db, "saved_items").countDocuments({ userId }),
    countUnreadNotifications(db, userId),
  ]);
  const reviews = { pending: 0, approved: 0, rejected: 0 };
  for (const r of reviewRows) if (r._id in reviews) reviews[r._id as keyof typeof reviews] = r.n;
  return { submissions, reviews, saved, unread };
}
