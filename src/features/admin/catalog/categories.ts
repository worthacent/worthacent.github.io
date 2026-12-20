import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { categoryDocSchema, type CategoryDoc } from "@/features/categories/model";
import { createCategory } from "@/features/categories/repository";
import { categoryPath } from "@/features/directory/seo";
import type { CategoryRow, FieldError } from "@/features/import/rows";
import { recordMove } from "@/features/redirects/repository";
import { compact, diff } from "./shared";

/** Every category, for pickers and the admin tree (all statuses; bounded). */
export type CategoryOption = {
  id: string;
  name: string;
  slug: string;
  status: CategoryDoc["status"];
  order: number;
  icon?: string;
  parentId?: string;
  parentName?: string;
  parentSlug?: string;
  /** The import's reference form: "slug", or "parent/child" for a subcategory. */
  ref: string;
};

export async function loadCategoryOptions(db: Db): Promise<CategoryOption[]> {
  const all = await col(db, "categories")
    .find({}, { projection: { name: 1, slug: 1, status: 1, order: 1, parentId: 1, icon: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(2000)
    .toArray();
  const byId = new Map(all.map((c) => [c._id.toHexString(), c]));
  const options = all.map((c): CategoryOption => {
    const parent = c.parentId ? byId.get(c.parentId.toHexString()) : undefined;
    return {
      id: c._id.toHexString(),
      name: c.name,
      slug: c.slug,
      status: c.status,
      order: c.order,
      ...(c.icon ? { icon: c.icon } : {}),
      ...(parent ? { parentId: parent._id.toHexString(), parentName: parent.name, parentSlug: parent.slug } : {}),
      ref: parent ? `${parent.slug}/${c.slug}` : c.slug,
    };
  });
  // Tree order: each top-level category followed by its subcategories.
  const top = options.filter((o) => !o.parentId);
  return top.flatMap((t) => [t, ...options.filter((o) => o.parentId === t.id)]);
}

/** Import-style refs → ids; unknown refs become field errors. */
export function resolveCategoryRefs(options: CategoryOption[], refs: string[], field: string): { ids: ObjectId[]; errors: FieldError[] } {
  const byRef = new Map(options.map((o) => [o.ref, o.id]));
  const ids: ObjectId[] = [];
  const errors: FieldError[] = [];
  for (const r of refs) {
    const id = byRef.get(r);
    if (!id) errors.push({ field, message: `"${r}" is not a category` });
    else if (!ids.some((x) => x.toHexString() === id)) ids.push(new ObjectId(id));
  }
  return { ids, errors };
}

export function categoryRefsFor(options: CategoryOption[], ids: ObjectId[]): string[] {
  const byId = new Map(options.map((o) => [o.id, o.ref]));
  return ids.flatMap((id) => byId.get(id.toHexString()) ?? []);
}

export async function findCategory(db: Db, id: string): Promise<CategoryDoc | null> {
  if (!ObjectId.isValid(id) || !/^[0-9a-f]{24}$/.test(id)) return null;
  return col(db, "categories").findOne({ _id: new ObjectId(id) });
}

export type CategoryInput = { row: CategoryRow; parentId?: ObjectId; seo?: CategoryDoc["seo"] };

export type SaveResult<T> =
  | { ok: true; doc: T; audit: { before: Record<string, unknown>; after: Record<string, unknown>; changed: string[] }; touchedPaths: string[] }
  | { ok: false; fieldErrors?: FieldError[]; conflict?: true };

const CATEGORY_KEYS = ["name", "slug", "parentId", "description", "icon", "order", "status", "seo"] as const;

/**
 * Creates or updates a category. Two levels only (createCategory's rule);
 * a category with subcategories cannot become a subcategory. A published
 * category whose slug changes leaves a 301 redirect (its subcategories too).
 */
export async function saveCategory(db: Db, existing: CategoryDoc | null, expected: Date | null, input: CategoryInput, now = new Date()): Promise<SaveResult<CategoryDoc>> {
  const { row } = input;
  if (input.parentId) {
    if (existing && input.parentId.equals(existing._id)) return { ok: false, fieldErrors: [{ field: "parent", message: "cannot be the category itself" }] };
    const parent = await col(db, "categories").findOne({ _id: input.parentId }, { projection: { parentId: 1 } });
    if (!parent) return { ok: false, fieldErrors: [{ field: "parent", message: "does not exist" }] };
    if (parent.parentId) return { ok: false, fieldErrors: [{ field: "parent", message: "must be a top-level category (two levels only)" }] };
    if (existing && (await col(db, "categories").countDocuments({ parentId: existing._id }, { limit: 1 }))) {
      return { ok: false, fieldErrors: [{ field: "parent", message: "cannot be set: this category has subcategories" }] };
    }
  }
  const fields = compact({
    name: row.name,
    slug: row.slug,
    parentId: input.parentId,
    description: row.description,
    icon: row.icon,
    order: row.order,
    status: row.status,
    seo: input.seo,
  });
  try {
    if (!existing) {
      const doc = await createCategory(db, fields as Parameters<typeof createCategory>[1], now);
      return { ok: true, doc, audit: diff(null, doc, CATEGORY_KEYS), touchedPaths: [] };
    }
    if (!expected) return { ok: false, conflict: true };
    // Optional fields cleared in the form are removed, not kept from the old record.
    const cleared: Record<string, undefined> = { description: undefined, icon: undefined, seo: undefined, parentId: undefined };
    const merged = compact({ ...existing, ...cleared, ...fields, updatedAt: now });
    const doc = categoryDocSchema.parse(merged);
    const res = await col(db, "categories").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    const touchedPaths = await moveCategoryPaths(db, existing, doc, now);
    return { ok: true, doc, audit: diff(existing, doc, CATEGORY_KEYS), touchedPaths };
  } catch (err) {
    if (isDuplicateKeyError(err)) return { ok: false, fieldErrors: [{ field: "slug", message: "is already used by another category at this level" }] };
    throw err;
  }
}

async function pathOf(db: Db, c: Pick<CategoryDoc, "slug" | "parentId">): Promise<string> {
  const parent = c.parentId ? await col(db, "categories").findOne({ _id: c.parentId }, { projection: { slug: 1 } }) : null;
  return categoryPath(c.slug, parent?.slug);
}

async function moveCategoryPaths(db: Db, before: CategoryDoc, after: CategoryDoc, now: Date): Promise<string[]> {
  const from = await pathOf(db, before);
  const to = await pathOf(db, after);
  if (from === to || before.status !== "published") return [];
  await recordMove(db, from, to, now);
  const children = await col(db, "categories").find({ parentId: after._id }, { projection: { slug: 1 } }).limit(200).toArray();
  for (const k of children) await recordMove(db, categoryPath(k.slug, before.slug), categoryPath(k.slug, after.slug), now);
  return [from, to];
}

/**
 * Moves a category one place up or down among its siblings (keyboard-friendly
 * buttons instead of drag and drop). Siblings are renumbered 10, 20, 30… so
 * equal order values never block a move.
 */
export async function moveCategory(db: Db, id: ObjectId, direction: "up" | "down", now = new Date()): Promise<{ moved: boolean; name?: string }> {
  const target = await col(db, "categories").findOne({ _id: id }, { projection: { parentId: 1, name: 1 } });
  if (!target) return { moved: false };
  const siblings = await col(db, "categories")
    .find({ parentId: target.parentId ?? { $exists: false } }, { projection: { _id: 1, order: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(1000)
    .toArray();
  const i = siblings.findIndex((s) => s._id.equals(id));
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= siblings.length) return { moved: false, name: target.name };
  [siblings[i], siblings[j]] = [siblings[j]!, siblings[i]!];
  const ops = siblings
    .map((s, n) => ({ s, order: (n + 1) * 10 }))
    .filter(({ s, order }) => s.order !== order)
    .map(({ s, order }) => ({ updateOne: { filter: { _id: s._id }, update: { $set: { order, updatedAt: now } } } }));
  if (ops.length) await col(db, "categories").bulkWrite(ops);
  return { moved: true, name: target.name };
}

/** Admin tree with store counts per category (all statuses). */
export async function categoryStoreCounts(db: Db): Promise<Map<string, number>> {
  const rows = await col(db, "stores")
    .aggregate<{ _id: ObjectId; n: number }>([{ $unwind: "$categoryIds" }, { $group: { _id: "$categoryIds", n: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map((r) => [r._id.toHexString(), r.n]));
}
