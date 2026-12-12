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
