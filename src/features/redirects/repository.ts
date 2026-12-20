import "server-only";
import { ObjectId, type ClientSession, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { redirectDocSchema, type RedirectDoc } from "@/features/admin/model";

/**
 * Internal 301 redirects (D-078). Written when a published page moves (a slug
 * change or a store merge) and served by src/proxy.ts. Rules:
 * - no chains: redirects that pointed at the old path now point at the new one;
 * - no loops: a redirect FROM the new path is switched off (that path is live again);
 * - one active redirect per path (`fromPath_unique`).
 * Redirects are never deleted here, only deactivated, so the history stays.
 */
export async function recordMove(db: Db, fromPath: string, toPath: string, now = new Date(), session?: ClientSession): Promise<void> {
  if (fromPath === toPath) return;
  const redirects = col(db, "redirects");
  const opts = session ? { session } : {};
  await redirects.updateMany({ fromPath: toPath, active: true }, { $set: { active: false, updatedAt: now } }, opts);
  await redirects.updateMany({ toPath: fromPath, active: true, fromPath: { $ne: toPath } }, { $set: { toPath, updatedAt: now } }, opts);
  const existing = await redirects.findOne({ fromPath }, opts);
  if (existing) {
    await redirects.updateOne({ _id: existing._id }, { $set: { toPath, statusCode: 301, active: true, updatedAt: now } }, opts);
    return;
  }
  const doc: RedirectDoc = redirectDocSchema.parse({ _id: new ObjectId(), fromPath, toPath, statusCode: 301, active: true, createdAt: now, updatedAt: now });
  await redirects.insertOne(doc, opts);
}

/** Active redirects for the proxy's in-memory table (bounded). */
export async function loadActiveRedirects(db: Db, limit = 10_000): Promise<Map<string, { toPath: string; statusCode: 301 | 308 }>> {
  const rows = await col(db, "redirects")
    .find({ active: true }, { projection: { _id: 0, fromPath: 1, toPath: 1, statusCode: 1 } })
    .limit(limit)
    .toArray();
  return new Map(rows.map((r) => [r.fromPath, { toPath: r.toPath, statusCode: r.statusCode }]));
}

/* --------------------------- staff-managed (8E) --------------------------- */

export type RedirectSave =
  | { ok: true; doc: RedirectDoc; repointed: number; before: Record<string, unknown>; after: Record<string, unknown> }
  | { ok: false; conflict: true }
  | { ok: false; fieldErrors: Record<string, string> };

/**
 * Creates or edits a redirect by hand (Phase 8E, D-081), with the same rules
 * as `recordMove`: no loops, no chains (redirects that pointed at the source
 * now point at the target), one redirect per source path.
 */
export async function saveRedirect(
  db: Db,
  existing: RedirectDoc | null,
  expected: Date | null,
  input: { fromPath: string; toPath: string; statusCode: 301 | 308; active: boolean },
  now = new Date(),
): Promise<RedirectSave> {
  const redirects = col(db, "redirects");
  if (input.fromPath === input.toPath) return { ok: false, fieldErrors: { to_path: "The target must be a different address." } };
  if (input.active) {
    const onward = await redirects.findOne({ fromPath: input.toPath, active: true });
    if (onward) {
      return onward.toPath === input.fromPath
        ? { ok: false, fieldErrors: { to_path: `That address already redirects back here, which would make a loop.` } }
        : { ok: false, fieldErrors: { to_path: `That address itself redirects to ${onward.toPath}. Use ${onward.toPath} as the target instead.` } };
    }
  }
  if (!existing) {
    const same = await redirects.findOne({ fromPath: input.fromPath });
    if (same) return { ok: false, fieldErrors: { from_path: "A redirect from this address already exists. Edit it instead." } };
  }
  const doc = redirectDocSchema.parse({ _id: existing?._id ?? new ObjectId(), ...input, createdAt: existing?.createdAt ?? now, updatedAt: now });
  if (existing) {
    if (!expected) return { ok: false, conflict: true };
    const res = await redirects.replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
  } else {
    try {
      await redirects.insertOne(doc);
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return { ok: false, fieldErrors: { from_path: "A redirect from this address already exists. Edit it instead." } };
      throw err;
    }
  }
  const repointed = input.active ? (await redirects.updateMany({ toPath: input.fromPath, active: true, fromPath: { $ne: input.toPath } }, { $set: { toPath: input.toPath, updatedAt: now } })).modifiedCount : 0;
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const k of ["fromPath", "toPath", "statusCode", "active"] as const) {
    if (existing && existing[k] === doc[k]) continue;
    if (existing) before[k] = existing[k];
    after[k] = doc[k];
  }
  return { ok: true, doc, repointed, before, after };
}

export async function listRedirects(db: Db, opts: { q?: string; active?: "yes" | "no" | ""; page?: number; pageSize?: number } = {}) {
  const filter: Record<string, unknown> = {};
  if (opts.active === "yes") filter.active = true;
  if (opts.active === "no") filter.active = false;
  if (opts.q) {
    const re = { $regex: opts.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    filter.$or = [{ fromPath: re }, { toPath: re }];
  }
  const size = opts.pageSize ?? 50;
  const page = Math.max(1, opts.page ?? 1);
  const [rows, total] = await Promise.all([
    col(db, "redirects").find(filter).sort({ updatedAt: -1 }).skip((page - 1) * size).limit(size).toArray(),
    col(db, "redirects").countDocuments(filter),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / size)) };
}

export async function findRedirect(db: Db, id: string): Promise<RedirectDoc | null> {
  return ObjectId.isValid(id) && id.length === 24 ? col(db, "redirects").findOne({ _id: new ObjectId(id) }) : null;
}
