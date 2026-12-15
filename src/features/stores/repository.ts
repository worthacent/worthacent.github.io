import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { clampLimit, isDuplicateKeyError } from "@/lib/db/model-helpers";
import { generatePublicId, isValidPublicId } from "@/lib/ids";
import { buildStoreSearchKeys, directoryBucket, escapeRegex, normalizeDomain, normalizeSearchText } from "@/lib/text";
import { EMPTY_STORE_STATS, storeDocSchema, type StoreDoc } from "@/features/stores/model";

export type NewStore = Pick<StoreDoc, "name" | "slug" | "websiteUrl" | "status"> &
  Partial<
    Pick<
      StoreDoc,
      "description" | "categoryIds" | "aliases" | "policies" | "seo" | "logoMediaId" | "logoUrl" | "affiliateLinkId" | "featuredOnHome" | "featuredOrder"
    >
  >;

/** Fields safe to send to public pages. */
const PUBLIC_PROJECTION = {
  publicId: 1,
  name: 1,
  slug: 1,
  domain: 1,
  logoMediaId: 1,
  logoUrl: 1,
  description: 1,
  categoryIds: 1,
  policies: 1,
  seo: 1,
  stats: 1,
  updatedAt: 1,
} as const;

export type PublicStore = Pick<StoreDoc, "_id" | keyof typeof PUBLIC_PROJECTION>;

/**
 * Creates a store. Derived fields (domain, searchKeys, directoryBucket) are
 * computed here, never accepted from callers. Callers enforce authorization.
 */
export async function createStore(db: Db, input: NewStore, now = new Date()): Promise<StoreDoc> {
  const domain = normalizeDomain(input.websiteUrl);
  const aliases = input.aliases ?? [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = storeDocSchema.parse({
      ...input,
      _id: new ObjectId(),
      publicId: generatePublicId(),
      ...(domain ? { domain } : {}),
      categoryIds: input.categoryIds ?? [],
      aliases,
      searchKeys: buildStoreSearchKeys(input.name, aliases, domain),
      directoryBucket: directoryBucket(input.name),
      featuredOnHome: input.featuredOnHome ?? false,
      stats: { ...EMPTY_STORE_STATS },
      createdAt: now,
      updatedAt: now,
    });
    try {
      await col(db, "stores").insertOne(doc);
      return doc;
    } catch (err) {
      // Retry only on a (vanishingly unlikely) publicId collision; slug/domain conflicts are real errors.
      const keyPattern = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
      if (!isDuplicateKeyError(err) || !keyPattern?.publicId) throw err;
    }
  }
  throw new Error("Could not allocate a unique store publicId");
}

export async function findPublishedStoreBySlug(db: Db, slug: string): Promise<PublicStore | null> {
  return col(db, "stores").findOne<PublicStore>({ slug, status: "published" }, { projection: PUBLIC_PROJECTION });
}

/** A–Z directory page. Bounded page size. */
export async function listPublishedStoresByBucket(
  db: Db,
  bucket: string,
  opts: { limit?: number; skip?: number } = {},
): Promise<PublicStore[]> {
  const limit = clampLimit(opts.limit, 60, 120);
  const skip = Math.max(0, Math.min(Math.trunc(opts.skip ?? 0), 100_000));
  return col(db, "stores")
    .find<PublicStore>({ status: "published", directoryBucket: bucket }, { projection: PUBLIC_PROJECTION })
    .sort({ name: 1 })
    .skip(skip)
    .limit(limit)
    .toArray();
}

/**
 * Autocomplete: anchored, regex-escaped prefix match on normalized search keys
 * (uses the `search_prefix` index). Input is length-capped. Results are ranked
 * exact match first, then by active coupons.
 */
export async function searchPublishedStoresByPrefix(db: Db, query: string, limit?: number): Promise<PublicStore[]> {
  const q = normalizeSearchText(query).slice(0, 64);
  if (!q) return [];
  const max = clampLimit(limit, 8, 10);
  const rows = await col(db, "stores")
    .find<PublicStore & { searchKeys: string[] }>(
      { status: "published", searchKeys: { $regex: `^${escapeRegex(q)}` } },
      { projection: { ...PUBLIC_PROJECTION, searchKeys: 1 } },
    )
    .limit(50)
    .toArray();
  return rows
    .sort((a, b) => {
      const ea = a.searchKeys.includes(q) ? 1 : 0;
      const eb = b.searchKeys.includes(q) ? 1 : 0;
      return eb - ea || b.stats.activeCoupons - a.stats.activeCoupons || a.name.localeCompare(b.name);
    })
    .slice(0, max)
    .map((row) => {
      const store: Partial<typeof row> = { ...row };
      delete store.searchKeys;
      return store as PublicStore;
    });
}

/** Published stores the owner marked "featured on home", in featured order: the footer's "Popular stores" (D-058). */
export async function listFeaturedPublishedStores(db: Db, limit = 5): Promise<{ name: string; slug: string }[]> {
  return col(db, "stores")
    .find({ status: "published", featuredOnHome: true }, { projection: { _id: 0, name: 1, slug: 1 }, hint: "home_featured" })
    .sort({ featuredOrder: 1, name: 1 })
    .limit(Math.min(Math.max(limit, 1), 20))
    .toArray() as Promise<{ name: string; slug: string }[]>;
}

export type RelatedStoreRow = Pick<StoreDoc, "name" | "slug" | "domain" | "logoUrl" | "stats">;

/**
 * Related merchants (§10): other published stores in the same category family,
 * most active offers first, then by name. Uses `category_listing`.
 */
export async function listRelatedPublishedStores(db: Db, storeId: ObjectId, categoryIds: ObjectId[], limit = 6): Promise<RelatedStoreRow[]> {
  if (categoryIds.length === 0) return [];
  return col(db, "stores")
    .find<RelatedStoreRow>(
      { status: "published", categoryIds: { $in: categoryIds }, _id: { $ne: storeId } },
      { projection: { _id: 0, name: 1, slug: 1, domain: 1, logoUrl: 1, stats: 1 }, hint: "category_listing" },
    )
    .sort({ "stats.activeCoupons": -1, name: 1 })
    .limit(Math.min(Math.max(Math.trunc(limit), 1), 24))
    .toArray();
}

/** What an outbound redirect needs about a store. Never sent to a page. */
export type OutboundStore = Pick<StoreDoc, "_id" | "publicId" | "slug" | "name" | "websiteUrl" | "affiliateLinkId" | "status">;

const OUTBOUND_PROJECTION = { publicId: 1, slug: 1, name: 1, websiteUrl: 1, affiliateLinkId: 1, status: 1 } as const;

export async function findPublishedStoreForOutbound(db: Db, by: { id: ObjectId } | { publicId: unknown }): Promise<OutboundStore | null> {
  if ("publicId" in by) {
    if (!isValidPublicId(by.publicId)) return null;
    return col(db, "stores").findOne<OutboundStore>({ publicId: by.publicId, status: "published" }, { projection: OUTBOUND_PROJECTION });
  }
  return col(db, "stores").findOne<OutboundStore>({ _id: by.id, status: "published" }, { projection: OUTBOUND_PROJECTION });
}
