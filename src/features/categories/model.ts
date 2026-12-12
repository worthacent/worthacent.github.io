import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema, publicationStatusSchema, seoSchema, slugSchema } from "@/lib/db/model-helpers";

/** Categories and subcategories (a subcategory has a parentId). Editable by admins (§16). */
export const categoryDocSchema = z
  .object({
    _id: objectIdSchema,
    name: z.string().trim().min(1).max(80),
    slug: slugSchema,
    parentId: objectIdSchema.optional(),
    description: z.string().max(2000).optional(),
    /** Key of an icon in the design system's icon set (Phase 2). */
    icon: z.string().max(50).optional(),
    imageMediaId: objectIdSchema.optional(),
    order: z.number().int().min(0).max(10_000),
    status: publicationStatusSchema,
    seo: seoSchema.optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();

export type CategoryDoc = z.infer<typeof categoryDocSchema>;
