import "server-only";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { clampLimit, isDuplicateKeyError } from "@/lib/db/model-helpers";
import { generatePublicId, isValidPublicId } from "@/lib/ids";
import { buildStoreSearchKeys, directoryBucket, normalizeDomain } from "@/lib/text";
import { rankStoreMatches, searchTerms, storeKeyRegex, type SearchTerms } from "@/features/search/match";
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
 * Store search candidates (D-065): published stores whose search keys match
 * the query (prefix, or anywhere before the key's first "." for queries of 2+
 * characters). The pattern is regex-escaped and anchored, and is answered
 * from the `search_prefix` index keys. Callers rank with rankStoreMatches.
 * At most `max` + 1 documents are read, so callers can tell when there were more.
 */
export async function findStoreSearchCandidates<P extends Record<string, 1>>(
  db: Db,
  terms: SearchTerms,
  max: number,
  projection: P,
): Promise<(Pick<StoreDoc, "_id" | "name" | "searchKeys" | "stats"> & Record<keyof P, unknown>)[]> {
  return col(db, "stores")
    .find<Pick<StoreDoc, "_id" | "name" | "searchKeys" | "stats"> & Record<keyof P, unknown>>(
      { status: "published", searchKeys: { $regex: storeKeyRegex(terms) } },
      { projection: { ...projection, name: 1, searchKeys: 1, stats: 1 }, hint: "search_prefix" },
    )
    .limit(Math.min(Math.max(Math.trunc(max), 1), 1_000) + 1)
    .toArray();
}

/**
 * Autocomplete (header, hero, mobile): the best `limit` published stores for
 * the query, ranked exact, prefix, word prefix, then midword (D-065), then by
 * active coupons and name. Input is length-capped and regex-escaped.
 */
export async function searchPublishedStores(db: Db, query: string, limit?: number): Promise<PublicStore[]> {
  const terms = searchTerms(query);
  if (!terms) return [];
  const max = clampLimit(limit, 8, 10);
  const rows = await findStoreSearchCandidates(db, terms, 200, PUBLIC_PROJECTION);
  return rankStoreMatches(
    rows.map((r) => ({ ...r, activeCoupons: r.stats.activeCoupons })),
    terms,
  )
    .slice(0, max)
    .map((row) => {
      const store: Partial<typeof row> = { ...row };
      delete store.searchKeys;
      delete store.match;
      delete store.activeCoupons;
      return store as unknown as PublicStore;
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

export type RelatedStoreRow = Pick<StoreDoc, "name" | "slug" | "domain" | "logoUrl" | "logoMediaId" | "stats">;

/**
 * Related merchants (§10): other published stores in the same category family,
 * most active offers first, then by name. Uses `category_listing`.
 */
export async function listRelatedPublishedStores(db: Db, storeId: ObjectId, categoryIds: ObjectId[], limit = 6): Promise<RelatedStoreRow[]> {
  if (categoryIds.length === 0) return [];
  return col(db, "stores")
    .find<RelatedStoreRow>(
      { status: "published", categoryIds: { $in: categoryIds }, _id: { $ne: storeId } },
      { projection: { _id: 0, name: 1, slug: 1, domain: 1, logoUrl: 1, logoMediaId: 1, stats: 1 }, hint: "category_listing" },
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

/** Store choices for community forms: published stores, A–Z (bounded). */
export async function listPublishedStoreOptions(db: Db, limit = 2000): Promise<{ name: string; slug: string; domain?: string }[]> {
  const rows = await col(db, "stores")
    .find({ status: "published" }, { projection: { name: 1, slug: 1, domain: 1 } })
    .sort({ name: 1 })
    .collation({ locale: "en", strength: 2 })
    .limit(limit)
    .toArray();
  return rows.map((r) => ({ name: r.name, slug: r.slug, ...(r.domain ? { domain: r.domain } : {}) }));
}
