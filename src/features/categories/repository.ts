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

export type StoreCategoryRef = { name: string; slug: string; parent?: { name: string; slug: string } };

/**
 * Published categories of a store, in the store's own order, each with its
 * published parent (breadcrumbs, related stores). Unpublished links are skipped.
 */
export async function findPublishedCategoriesForStore(db: Db, categoryIds: ObjectId[]): Promise<StoreCategoryRef[]> {
  if (categoryIds.length === 0) return [];
  const categories = col(db, "categories");
  const own = await categories
    .find({ _id: { $in: categoryIds.slice(0, 20) }, status: "published" }, { projection: { name: 1, slug: 1, parentId: 1 } })
    .toArray();
  const parentIds = own.flatMap((c) => (c.parentId ? [c.parentId] : []));
  const parents = parentIds.length
    ? await categories.find({ _id: { $in: parentIds }, status: "published" }, { projection: { name: 1, slug: 1 } }).toArray()
    : [];
  const order = new Map(categoryIds.map((id, i) => [id.toHexString(), i]));
  return own
    .filter((c) => !c.parentId || parents.some((p) => p._id.equals(c.parentId!)))
    .sort((a, b) => (order.get(a._id.toHexString()) ?? 0) - (order.get(b._id.toHexString()) ?? 0))
    .map((c) => {
      const parent = c.parentId ? parents.find((p) => p._id.equals(c.parentId!)) : undefined;
      return { name: c.name, slug: c.slug, ...(parent ? { parent: { name: parent.name, slug: parent.slug } } : {}) };
    });
}

/**
 * The category "family" of a store for related stores: its own published
 * categories, their published parents, and every published subcategory of
 * those top-level categories (a store in a subcategory also belongs to the parent, D-058).
 */
export async function relatedCategoryIds(db: Db, categoryIds: ObjectId[]): Promise<ObjectId[]> {
  if (categoryIds.length === 0) return [];
  const categories = col(db, "categories");
  const own = await categories.find({ _id: { $in: categoryIds.slice(0, 20) }, status: "published" }, { projection: { parentId: 1 } }).toArray();
  const tops = own.map((c) => c.parentId ?? c._id);
  const family = await categories
    .find({ status: "published", $or: [{ _id: { $in: tops } }, { parentId: { $in: tops } }] }, { projection: { _id: 1 } })
    .limit(200)
    .toArray();
  return family.map((c) => c._id);
}
