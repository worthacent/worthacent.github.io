import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";

/**
 * Community feedback for one coupon, for staff review (Phase 9, D-082).
 * Votes are feedback, not verification: flagging one removes it from the
 * public tallies and from the recheck queue, and changes nothing else.
 *
 * Privacy: a guest is shown as "Guest" only. The stored key is an HMAC of an
 * anonymous cookie (D-017) and is never shown or linked to anything else.
 */

export type VoteRow = {
  id: string;
  vote: "worked" | "failed";
  flagged: boolean;
  voter: { kind: "member"; name: string; userId: string; status?: string } | { kind: "guest" };
  createdAt: Date;
  updatedAt: Date;
};

export const VOTE_LIST_LIMIT = 200;

export async function couponVotes(db: Db, couponId: ObjectId): Promise<{ rows: VoteRow[]; total: number; flagged: number; worked: number; failed: number }> {
  const votes = col(db, "coupon_votes");
  const [rows, counts] = await Promise.all([
    votes.find({ couponId }, { projection: { couponId: 0 }, sort: { updatedAt: -1, _id: -1 }, limit: VOTE_LIST_LIMIT }).toArray(),
    votes
      .aggregate<{ _id: { v: "worked" | "failed"; f: boolean }; n: number }>([{ $match: { couponId } }, { $group: { _id: { v: "$vote", f: "$flagged" }, n: { $sum: 1 } } }])
      .toArray(),
  ]);
  const memberIds = rows.flatMap((r) => {
    const id = r.voterKey.startsWith("u:") ? r.voterKey.slice(2) : "";
    return ObjectId.isValid(id) && id.length === 24 ? [new ObjectId(id)] : [];
  });
  const users = memberIds.length ? await col(db, "users").find({ _id: { $in: memberIds } }, { projection: { name: 1, status: 1 } }).toArray() : [];
  const byId = new Map(users.map((u) => [u._id.toHexString(), u]));
  const n = (v: "worked" | "failed", f: boolean) => counts.find((c) => c._id.v === v && c._id.f === f)?.n ?? 0;
  return {
    rows: rows.map((r) => {
      const uid = r.voterKey.startsWith("u:") ? r.voterKey.slice(2) : null;
      const u = uid ? byId.get(uid) : undefined;
      return {
        id: r._id.toHexString(),
        vote: r.vote,
        flagged: r.flagged,
        voter: uid ? { kind: "member" as const, name: u?.name ?? "Deleted account", userId: uid, ...(u?.status ? { status: String(u.status) } : {}) } : { kind: "guest" as const },
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    }),
    total: counts.reduce((a, c) => a + c.n, 0),
    flagged: n("worked", true) + n("failed", true),
    worked: n("worked", false),
    failed: n("failed", false),
  };
}
