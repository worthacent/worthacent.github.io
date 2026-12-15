import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { categoryDocSchema, type CategoryDoc } from "@/features/categories/model";

export type NewCategory = Pick<CategoryDoc, "name" | "slug" | "status" | "order"> &
  Partial<Pick<CategoryDoc, "parentId" | "description" | "icon" | "imageMediaId" | "seo">>;

/** Callers enforce authorization. A parent must exist and must itself be top-level (two levels only). */
export async function createCategory(db: Db, input: NewCategory, now = new Date()): Promise<CategoryDoc> {
  if (input.parentId) {
    const parent = await col(db, "categories").findOne({ _id: input.parentId }, { projection: { parentId: 1 } });
    if (!parent) throw new Error("Parent category does not exist");
    if (parent.parentId) throw new Error("Subcategories cannot have children");
  }
  const doc = categoryDocSchema.parse({ ...input, _id: new ObjectId(), createdAt: now, updatedAt: now });
  await col(db, "categories").insertOne(doc);
  return doc;
}

/** Published categories at one level (top level when parentId is omitted), in admin-defined order. */
export async function listPublishedCategories(db: Db, parentId?: ObjectId): Promise<CategoryDoc[]> {
  return col(db, "categories")
    .find({ status: "published", parentId: parentId ?? { $exists: false } })
    .sort({ order: 1, name: 1 })
    .limit(200)
    .toArray();
}

export type CategoryTreeNode = { name: string; slug: string; children: { name: string; slug: string }[] };

/**
 * Published top-level categories with their published subcategories, both in
 * admin-defined order: the Categories menu and footer (D-058). A subcategory
 * whose parent is not published is never listed.
 */
export async function listPublishedCategoryTree(db: Db, opts: { limit?: number; childLimit?: number } = {}): Promise<CategoryTreeNode[]> {
  const limit = Math.min(Math.max(opts.limit ?? 24, 1), 100);
  const childLimit = Math.min(Math.max(opts.childLimit ?? 8, 0), 50);
  const categories = col(db, "categories");
  const top = await categories
    .find({ status: "published", parentId: { $exists: false } }, { projection: { name: 1, slug: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(limit)
    .toArray();
  if (top.length === 0) return [];
  const children = childLimit === 0 ? [] : await categories
    .find({ status: "published", parentId: { $in: top.map((c) => c._id) } }, { projection: { name: 1, slug: 1, parentId: 1 } })
    .sort({ order: 1, name: 1 })
    .limit(limit * childLimit)
    .toArray();
  return top.map((c) => ({
    name: c.name,
    slug: c.slug,
    children: children
      .filter((k) => k.parentId?.equals(c._id))
      .slice(0, childLimit)
      .map((k) => ({ name: k.name, slug: k.slug })),
  }));
}
