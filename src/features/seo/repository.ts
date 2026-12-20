import "server-only";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { seoMetadataDocSchema, type SeoMetadataDoc } from "@/features/content/model";
import { SEO_PAGE_KEYS, type SeoPageKey } from "@/features/content/limits";

/** SEO settings of static and system pages (Phase 8E, D-081). One document per page key. */

export const isSeoPageKey = (v: string): v is SeoPageKey => (SEO_PAGE_KEYS as string[]).includes(v);

export async function listSeoMetadata(db: Db): Promise<Map<string, SeoMetadataDoc>> {
  const rows = await col(db, "seo_metadata").find({}).limit(100).toArray();
  return new Map(rows.map((r) => [r._id, r]));
}

export async function findSeoMetadata(db: Db, key: SeoPageKey): Promise<SeoMetadataDoc | null> {
  return col(db, "seo_metadata").findOne({ _id: key });
}

export type SeoInput = { title?: string; description?: string; canonicalPath?: string; socialImageMediaId?: ObjectId; noindex: boolean; sitemap: boolean };

const KEYS = ["title", "description", "canonicalPath", "socialImageMediaId", "noindex", "sitemap"] as const;

function auditable(doc: Partial<SeoMetadataDoc> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of KEYS) {
    const v = doc?.[k];
    if (v !== undefined) out[k] = typeof v === "object" && v !== null && "toHexString" in v ? (v as ObjectId).toHexString() : v;
  }
  return out;
}

/**
 * Saves a page's settings. `expected` is the version the editor loaded (null
 * for a page without settings yet); a newer change by someone else is
 * refused instead of overwritten.
 */
export async function saveSeoMetadata(
  db: Db,
  key: SeoPageKey,
  existing: SeoMetadataDoc | null,
  expected: Date | null,
  input: SeoInput,
  actor: ObjectId,
  now = new Date(),
): Promise<{ ok: true; doc: SeoMetadataDoc; before: Record<string, unknown>; after: Record<string, unknown> } | { ok: false }> {
  const doc = seoMetadataDocSchema.parse({
    _id: key,
    ...(input.title ? { title: input.title } : {}),
    ...(input.description ? { description: input.description } : {}),
    ...(input.canonicalPath ? { canonicalPath: input.canonicalPath } : {}),
    ...(input.socialImageMediaId ? { socialImageMediaId: input.socialImageMediaId } : {}),
    noindex: input.noindex,
    sitemap: input.sitemap,
    updatedBy: actor,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
  if (!existing) {
    if (expected) return { ok: false };
    try {
      await col(db, "seo_metadata").insertOne(doc);
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return { ok: false };
      throw err;
    }
  } else {
    if (!expected) return { ok: false };
    const res = await col(db, "seo_metadata").replaceOne({ _id: key, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false };
  }
  const before = auditable(existing);
  const after = auditable(doc);
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const k of KEYS) {
    if (JSON.stringify(before[k]) === JSON.stringify(after[k])) continue;
    if (before[k] !== undefined) changedBefore[k] = before[k];
    if (after[k] !== undefined) changedAfter[k] = after[k];
  }
  return { ok: true, doc, before: changedBefore, after: changedAfter };
}
