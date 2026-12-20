import "server-only";
/**
 * Validated import (D-045). Two steps:
 *
 * 1. planImport() reads the database (never writes) and validates every row:
 *    field rules (rows.ts), duplicates inside the file, duplicates in the
 *    database, and relationships (stores, categories). It returns a plan with
 *    one action per row: create, update, unchanged or skip.
 * 2. applyImport() writes the plan, ONLY if it has no errors. Order:
 *    categories, stores, coupons, deals. Every write goes through the normal
 *    repository functions or the document schemas, adds an audit log entry
 *    (actor "import-cli") and finally recomputes the stats of affected stores.
 *
 * Rules: existing records are skipped unless `update` is set. Updates change
 * only the columns that are filled in, never delete records, and never touch
 * verification, votes, reviews, ratings or statistics. Imported coupons always
 * start "Not verified yet" (createCoupon).
 */
import { createHash } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { normalizeCouponCode, normalizeDomain, buildStoreSearchKeys, directoryBucket } from "@/lib/text";
import { appendAuditLog } from "@/features/admin/audit-repository";
import { createCategory } from "@/features/categories/repository";
import { createStore } from "@/features/stores/repository";
import { createCoupon, findDuplicateCouponCodes } from "@/features/coupons/repository";
import { createDeal } from "@/features/deals/repository";
import { recomputeStoreStats } from "@/features/stores/stats";
import { storeDocSchema, type StoreDoc } from "@/features/stores/model";
import { couponDocSchema, type CouponDoc } from "@/features/coupons/model";
import { computeDiscountPercent, dealDocSchema, type DealDoc } from "@/features/deals/model";
import { categoryDocSchema, type CategoryDoc } from "@/features/categories/model";
import {
  COLUMNS,
  IMPORT_ENTITIES,
  parseCategory,
  parseCoupon,
  parseDeal,
  parseStore,
  unknownColumns,
  type CategoryRow,
  type CouponRow,
  type DealRow,
  type ImportEntity,
  type StoreRow,
} from "@/features/import/rows";

export const IMPORT_ACTOR = "import-cli";
export const MAX_ROWS_PER_ENTITY = 5000;

export type RawRecord = { line: number; values: Record<string, string> };
export type ImportInput = Partial<Record<ImportEntity, RawRecord[]>>;
export type Issue = { entity: ImportEntity; line: number; field?: string; message: string };
export type Action = "create" | "update" | "unchanged" | "skip";
export type PlanItem = { entity: ImportEntity; line: number; key: string; action: Action; reason?: string; changes?: string[] };

type Internal =
  | { entity: "categories"; item: PlanItem; row: CategoryRow; existing?: CategoryDoc; provided: Set<string> }
  | { entity: "stores"; item: PlanItem; row: StoreRow; existing?: StoreDoc; provided: Set<string> }
  | { entity: "coupons"; item: PlanItem; row: CouponRow; existing?: CouponDoc; provided: Set<string> }
  | { entity: "deals"; item: PlanItem; row: DealRow; existing?: DealDoc; provided: Set<string> };

export type ImportPlan = {
  ok: boolean;
  update: boolean;
  errors: Issue[];
  warnings: Issue[];
  items: PlanItem[];
  counts: Record<ImportEntity, Record<Action, number>>;
  /** Internal: what apply needs. Not printed. */
  readonly internal: Internal[];
};

export type ApplyResult = {
  created: number;
  updated: number;
  skipped: number;
  storesRecomputed: number;
  auditEntries: number;
};

/* ------------------------------- helpers -------------------------------- */

const isFilled = (v: string | undefined) => (v ?? "").trim() !== "";
const filledColumns = (values: Record<string, string>) => new Set(Object.keys(values).filter((k) => isFilled(values[k])));

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a, (_k, v: unknown) => (v instanceof ObjectId ? v.toHexString() : v)) === JSON.stringify(b, (_k, v: unknown) => (v instanceof ObjectId ? v.toHexString() : v));
}

/** Top-level categories are keyed "slug"; subcategories "parent/child". */
function categoryKey(slug: string, parentSlug?: string) {
  return parentSlug ? `${parentSlug}/${slug}` : slug;
}

function emptyCounts(): ImportPlan["counts"] {
  const c = {} as ImportPlan["counts"];
  for (const e of IMPORT_ENTITIES) c[e] = { create: 0, update: 0, unchanged: 0, skip: 0 };
  return c;
}

/* --------------------------------- plan --------------------------------- */

export async function planImport(db: Db, input: ImportInput, opts: { update?: boolean; now?: Date } = {}): Promise<ImportPlan> {
  const now = opts.now ?? new Date();
  const update = opts.update ?? false;
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const internal: Internal[] = [];

  for (const entity of IMPORT_ENTITIES) {
    const records = input[entity] ?? [];
    if (records.length > MAX_ROWS_PER_ENTITY) {
      errors.push({ entity, line: 0, message: `too many rows (${records.length}); the limit is ${MAX_ROWS_PER_ENTITY} per file` });
    }
    const unknown = unknownColumns(entity, [...new Set(records.flatMap((r) => Object.keys(r.values)))]);
    if (unknown.length) errors.push({ entity, line: 0, message: `unknown column(s): ${unknown.join(", ")}. Allowed: ${COLUMNS[entity].map((c) => c.name).join(", ")}` });
    if (records.some((r) => Object.values(r.values).includes("\u0000object"))) {
      errors.push({ entity, line: 0, message: "nested objects are not allowed; use plain values (arrays become |-separated lists)" });
    }
  }
  if (errors.length) return finish();

  /* ---- categories ---- */
  const allCategories = await col(db, "categories").find({}, { projection: { _id: 1, slug: 1, parentId: 1, name: 1 } }).limit(5000).toArray();
  const catById = new Map(allCategories.map((c) => [c._id.toHexString(), c]));
  const categoryKeys = new Map<string, ObjectId | "pending">();
  for (const c of allCategories) {
    const parent = c.parentId ? catById.get(c.parentId.toHexString()) : undefined;
    categoryKeys.set(categoryKey(c.slug, parent?.slug), c._id);
  }
  const seenCategory = new Set<string>();
  for (const rec of input.categories ?? []) {
    const parsed = parseCategory(rec.values);
    if (!parsed.ok) {
      for (const e of parsed.errors) errors.push({ entity: "categories", line: rec.line, ...e });
      continue;
    }
    const row = parsed.value;
    const key = categoryKey(row.slug, row.parentSlug);
    if (seenCategory.has(key)) {
      errors.push({ entity: "categories", line: rec.line, field: "slug", message: `duplicate category "${key}" in this file` });
      continue;
    }
    seenCategory.add(key);
    if (row.parentSlug) {
      if (row.parentSlug.includes("/")) errors.push({ entity: "categories", line: rec.line, field: "parent_slug", message: "must be a top-level category" });
      else if (!categoryKeys.has(row.parentSlug)) {
        errors.push({ entity: "categories", line: rec.line, field: "parent_slug", message: `parent "${row.parentSlug}" not found (it must be a top-level category in the database or earlier in this file)` });
        continue;
      }
    }
    const existingId = categoryKeys.get(key);
    const existing = existingId && existingId !== "pending" ? await col(db, "categories").findOne({ _id: existingId }) : undefined;
    const item: PlanItem = { entity: "categories", line: rec.line, key, action: "create" };
    if (existing) planUpdate(item, update, categoryChanges(existing, row, filledColumns(rec.values)));
    else categoryKeys.set(key, "pending");
    internal.push({ entity: "categories", item, row, existing: existing ?? undefined, provided: filledColumns(rec.values) });
  }

  const checkCategoryRefs = (entity: ImportEntity, line: number, refs: string[]) => {
    for (const ref of refs) if (!categoryKeys.has(ref)) errors.push({ entity, line, field: "category_slugs", message: `category "${ref}" not found` });
  };

  /* ---- stores ---- */
  const storeRows = input.stores ?? [];
  const storeSlugsInFile = storeRows.map((r) => (r.values.slug ?? "").trim()).filter(Boolean);
  const existingStores = new Map<string, StoreDoc>();
  for (const s of await col(db, "stores").find({ slug: { $in: storeSlugsInFile } }).limit(MAX_ROWS_PER_ENTITY).toArray()) existingStores.set(s.slug, s);
  const storeSlugs = new Map<string, ObjectId | "pending">();
  const seenStore = new Set<string>();
  const seenDomain = new Map<string, string>();
  for (const rec of storeRows) {
    const parsed = parseStore(rec.values);
    if (!parsed.ok) {
      for (const e of parsed.errors) errors.push({ entity: "stores", line: rec.line, ...e });
      continue;
    }
    const row = parsed.value;
    if (seenStore.has(row.slug)) {
      errors.push({ entity: "stores", line: rec.line, field: "slug", message: `duplicate store "${row.slug}" in this file` });
      continue;
    }
    seenStore.add(row.slug);
    checkCategoryRefs("stores", rec.line, row.categoryRefs);
    let existing = existingStores.get(row.slug);
    if (!existing && !isFilled(rec.values.slug)) existing = (await col(db, "stores").findOne({ slug: row.slug })) ?? undefined;
    const domain = normalizeDomain(row.websiteUrl);
    if (domain) {
      const other = seenDomain.get(domain);
      if (other) errors.push({ entity: "stores", line: rec.line, field: "website_url", message: `same domain as store "${other}" in this file` });
      seenDomain.set(domain, row.slug);
      const byDomain = await col(db, "stores").findOne({ domain }, { projection: { slug: 1 } });
      if (byDomain && byDomain.slug !== row.slug) {
        errors.push({ entity: "stores", line: rec.line, field: "website_url", message: `domain ${domain} already belongs to store "${byDomain.slug}"` });
      }
    }
    const item: PlanItem = { entity: "stores", line: rec.line, key: row.slug, action: "create" };
    if (existing) {
      planUpdate(item, update, storeChanges(existing, row, filledColumns(rec.values)));
      storeSlugs.set(row.slug, existing._id);
    } else storeSlugs.set(row.slug, "pending");
    internal.push({ entity: "stores", item, row, existing, provided: filledColumns(rec.values) });
  }

  const referencedStores = [...(input.coupons ?? []), ...(input.deals ?? [])].map((r) => (r.values.store_slug ?? "").trim()).filter(Boolean);
  for (const s of await col(db, "stores").find({ slug: { $in: referencedStores } }, { projection: { _id: 1, slug: 1 } }).limit(MAX_ROWS_PER_ENTITY).toArray()) {
    if (!storeSlugs.has(s.slug)) storeSlugs.set(s.slug, s._id);
  }
  const resolveStore = (entity: ImportEntity, line: number, slug: string) => {
    if (!storeSlugs.has(slug)) {
      errors.push({ entity, line, field: "store_slug", message: `store "${slug}" not found (in the database or in this import)` });
      return undefined;
    }
    return storeSlugs.get(slug);
  };

  /* ---- coupons ---- */
  const seenCoupon = new Set<string>();
  for (const rec of input.coupons ?? []) {
    const parsed = parseCoupon(rec.values, now);
    if (!parsed.ok) {
      for (const e of parsed.errors) errors.push({ entity: "coupons", line: rec.line, ...e });
      continue;
    }
    const row = parsed.value;
    const storeId = resolveStore("coupons", rec.line, row.storeSlug);
    if (!storeId) continue;
    const fileKey = row.offerId ?? `${row.storeSlug}|${row.code ? `code:${normalizeCouponCode(row.code)}` : `title:${row.title.toLowerCase()}`}`;
    if (seenCoupon.has(fileKey)) {
      errors.push({ entity: "coupons", line: rec.line, field: row.offerId ? "offer_id" : row.code ? "code" : "title", message: "duplicate coupon in this file" });
      continue;
    }
    seenCoupon.add(fileKey);
    const item: PlanItem = { entity: "coupons", line: rec.line, key: row.offerId ?? `${row.storeSlug}: ${row.title}`, action: "create" };
    let existing: CouponDoc | undefined;
    if (row.offerId) {
      if (!update) {
        errors.push({ entity: "coupons", line: rec.line, field: "offer_id", message: "offer_id is only used with --update; leave it empty to create a coupon" });
        continue;
      }
      existing = (await col(db, "coupons").findOne({ offerId: row.offerId })) ?? undefined;
      if (!existing) {
        errors.push({ entity: "coupons", line: rec.line, field: "offer_id", message: "no coupon has this offer_id" });
        continue;
      }
      if (storeId === "pending" || !existing.storeId.equals(storeId)) {
        errors.push({ entity: "coupons", line: rec.line, field: "store_slug", message: "a coupon cannot be moved to another store by import" });
        continue;
      }
      if (row.code) {
        const dupes = (await findDuplicateCouponCodes(db, storeId, row.code, now)).filter((d) => d.offerId !== row.offerId);
        if (dupes.length) errors.push({ entity: "coupons", line: rec.line, field: "code", message: `another live coupon of this store has this code (${dupes.map((d) => d.offerId).join(", ")})` });
      }
      planUpdate(item, true, couponChanges(existing, row, filledColumns(rec.values)));
    } else if (row.code && storeId !== "pending") {
      const dupes = await findDuplicateCouponCodes(db, storeId, row.code, now);
      if (dupes.length) {
        item.action = "skip";
        item.reason = `a live coupon with this code exists (${dupes.map((d) => d.offerId).join(", ")}); use offer_id with --update to change it`;
      }
    } else if (!row.code && storeId !== "pending") {
      const sameTitle = await col(db, "coupons").findOne({ storeId, title: row.title, status: { $in: ["published", "draft", "pending_review"] } }, { projection: { offerId: 1 } });
      if (sameTitle) warnings.push({ entity: "coupons", line: rec.line, field: "title", message: `a coupon with the same title exists (${sameTitle.offerId}); a new one will still be created` });
    }
    if (row.status === "published" && !row.expiresAt) warnings.push({ entity: "coupons", line: rec.line, field: "expires_at", message: "no expiry date: the coupon shows until it is disabled" });
    internal.push({ entity: "coupons", item, row, existing, provided: filledColumns(rec.values) });
  }

  /* ---- deals ---- */
  const dealRows = input.deals ?? [];
  const seenDeal = new Set<string>();
  for (const rec of dealRows) {
    const parsed = parseDeal(rec.values, now);
    if (!parsed.ok) {
      for (const e of parsed.errors) errors.push({ entity: "deals", line: rec.line, ...e });
      continue;
    }
    const row = parsed.value;
    const storeId = resolveStore("deals", rec.line, row.storeSlug);
    if (!storeId) continue;
    checkCategoryRefs("deals", rec.line, row.categoryRefs);
    if (seenDeal.has(row.slug)) {
      errors.push({ entity: "deals", line: rec.line, field: "slug", message: `duplicate deal "${row.slug}" in this file` });
      continue;
    }
    seenDeal.add(row.slug);
    const existing = (await col(db, "deals").findOne({ slug: row.slug })) ?? undefined;
    const item: PlanItem = { entity: "deals", line: rec.line, key: row.slug, action: "create" };
    if (existing) {
      if (storeId === "pending" || !existing.storeId.equals(storeId)) {
        errors.push({ entity: "deals", line: rec.line, field: "slug", message: `slug "${row.slug}" is already used by a deal of another store` });
        continue;
      }
      planUpdate(item, update, dealChanges(existing, row, filledColumns(rec.values)));
    }
    if (row.price?.originalMinor !== undefined && row.price.saleMinor !== undefined && computeDiscountPercent(row.price.originalMinor, row.price.saleMinor) === undefined) {
      warnings.push({ entity: "deals", line: rec.line, field: "price_sale", message: "no discount percentage is shown (prices equal, or below 1%)" });
    }
    internal.push({ entity: "deals", item, row, existing, provided: filledColumns(rec.values) });
  }

  return finish();

  function finish(): ImportPlan {
    const counts = emptyCounts();
    for (const i of internal) counts[i.entity][i.item.action]++;
    return { ok: errors.length === 0, update, errors, warnings, items: internal.map((i) => i.item), counts, internal };
  }
}

function planUpdate(item: PlanItem, update: boolean, changes: string[]) {
  if (!update) {
    item.action = "skip";
    item.reason = "already exists (use --update to change it)";
  } else if (changes.length === 0) {
    item.action = "unchanged";
  } else {
    item.action = "update";
    item.changes = changes;
  }
}

/* -------------------------- update patches (pure) ------------------------ */
// Each returns the changed field names. Only FILLED columns are considered.

function categoryPatch(row: CategoryRow, provided: Set<string>): Partial<CategoryDoc> {
  const p: Partial<CategoryDoc> = { name: row.name, status: row.status };
  if (provided.has("order")) p.order = row.order;
  if (row.description !== undefined) p.description = row.description;
  if (row.icon !== undefined) p.icon = row.icon;
  return p;
}
function changed<T extends object>(existing: T, patch: Partial<T>): string[] {
  return Object.entries(patch)
    .filter(([k, v]) => !sameValue((existing as Record<string, unknown>)[k], v))
    .map(([k]) => k);
}
function categoryChanges(existing: CategoryDoc, row: CategoryRow, provided: Set<string>) {
  return changed(existing, categoryPatch(row, provided));
}

function storePatch(row: StoreRow, provided: Set<string>): Partial<StoreDoc> {
  const p: Partial<StoreDoc> = { name: row.name, websiteUrl: row.websiteUrl, status: row.status };
  if (provided.has("aliases")) p.aliases = row.aliases;
  if (row.description !== undefined) p.description = row.description;
  if (provided.has("featured_on_home")) p.featuredOnHome = row.featuredOnHome;
  if (row.featuredOrder !== undefined) p.featuredOrder = row.featuredOrder;
  if (row.logoUrl !== undefined) p.logoUrl = row.logoUrl;
  return p;
}
function storeChanges(existing: StoreDoc, row: StoreRow, provided: Set<string>) {
  const c = changed(existing, storePatch(row, provided));
  if (provided.has("category_slugs")) c.push("categoryIds");
  return c;
}

function couponPatch(row: CouponRow, provided: Set<string>): Partial<CouponDoc> {
  const p: Partial<CouponDoc> = { title: row.title, offerType: row.offerType, status: row.status };
  if (row.discount) p.discount = row.discount;
  if (row.code !== undefined) p.code = row.code;
  if (row.minSpend) p.minSpend = row.minSpend;
  for (const k of ["description", "restrictions", "eligibility", "products", "destinationUrl", "startsAt", "expiresAt"] as const) {
    if (row[k] !== undefined) (p as Record<string, unknown>)[k] = row[k];
  }
  if (provided.has("applies_to")) p.appliesTo = row.appliesTo;
  if (provided.has("stacking")) p.stacking = row.stacking;
  if (provided.has("featured")) p.featured = row.featured;
  if (provided.has("staff_pick")) p.staffPick = row.staffPick;
  if (provided.has("occasions")) p.occasions = row.occasions;
  if (provided.has("audiences")) p.audiences = row.audiences;
  return p;
}
function couponChanges(existing: CouponDoc, row: CouponRow, provided: Set<string>) {
  const c = changed(existing, couponPatch(row, provided));
  // A discount that no longer fits the offer type is removed.
  if (existing.discount && !row.discount && !["percent", "fixed"].includes(row.offerType)) c.push("discount");
  return c.map((k) => (k === "code" ? "code (value not shown)" : k));
}

function dealPatch(existing: DealDoc | undefined, row: DealRow, provided: Set<string>): Partial<DealDoc> {
  const p: Partial<DealDoc> = { title: row.title, productName: row.productName, destinationUrl: row.destinationUrl, status: row.status };
  if (row.price) p.price = { ...(existing?.price ?? {}), ...row.price };
  for (const k of ["description", "reasons", "startsAt", "expiresAt"] as const) {
    if (row[k] !== undefined) (p as Record<string, unknown>)[k] = row[k];
  }
  if (row.image) p.images = [row.image];
  if (provided.has("labels")) p.labels = row.labels;
  if (provided.has("featured")) p.featured = row.featured;
  if (provided.has("occasions")) p.occasions = row.occasions;
  if (provided.has("audiences")) p.audiences = row.audiences;
  return p;
}
function dealChanges(existing: DealDoc, row: DealRow, provided: Set<string>) {
  const c = changed(existing, dealPatch(existing, row, provided));
  if (provided.has("category_slugs")) c.push("categoryIds");
  return c;
}

/* --------------------------------- apply -------------------------------- */

export async function applyImport(db: Db, plan: ImportPlan, opts: { now?: Date; actor?: ObjectId } = {}): Promise<ApplyResult> {
  if (!plan.ok) throw new Error("The import has errors. Nothing was written.");
  const now = opts.now ?? new Date();
  // The CLI records "import-cli"; the admin import (Phase 8D) records the staff member.
  const actor = opts.actor ?? IMPORT_ACTOR;
  const result: ApplyResult = { created: 0, updated: 0, skipped: 0, storesRecomputed: 0, auditEntries: 0 };
  const affectedStores = new Map<string, ObjectId>();

  // Resolution maps, filled as records are written.
  const categoryIds = new Map<string, ObjectId>();
  const loadCategoryIds = async () => {
    const all = await col(db, "categories").find({}, { projection: { _id: 1, slug: 1, parentId: 1 } }).limit(5000).toArray();
    const byId = new Map(all.map((c) => [c._id.toHexString(), c]));
    categoryIds.clear();
    for (const c of all) categoryIds.set(categoryKey(c.slug, c.parentId ? byId.get(c.parentId.toHexString())?.slug : undefined), c._id);
  };
  const resolveCategories = (refs: string[]) =>
    refs.map((r) => {
      const id = categoryIds.get(r);
      if (!id) throw new Error(`Category "${r}" disappeared during the import`);
      return id;
    });
  const storeId = async (slug: string) => {
    const s = await col(db, "stores").findOne({ slug }, { projection: { _id: 1 } });
    if (!s) throw new Error(`Store "${slug}" disappeared during the import`);
    return s._id;
  };
  const audit = async (action: "import.create" | "import.update", entity: string, entityId: string, after: Record<string, unknown>, before?: Record<string, unknown>) => {
    await appendAuditLog(db, { actorId: actor, action, entity, entityId, after, ...(before ? { before } : {}) }, now);
    result.auditEntries++;
  };

  for (const entity of IMPORT_ENTITIES) {
    if (entity === "stores" || entity === "deals") await loadCategoryIds();
    for (const it of plan.internal.filter((i) => i.entity === entity)) {
      const { item } = it;
      if (item.action === "skip" || item.action === "unchanged") {
        result.skipped++;
        continue;
      }
      try {
        await applyOne(it);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new ImportApplyError(`${entity} line ${item.line} (${item.key}): ${msg}`, result);
      }
    }
  }

  for (const id of affectedStores.values()) {
    await recomputeStoreStats(db, id, now);
    result.storesRecomputed++;
  }
  return result;

  async function applyOne(it: Internal) {
    const create = it.item.action === "create";
    switch (it.entity) {
      case "categories": {
        const { row } = it;
        if (create) {
          const parentId = row.parentSlug ? (await col(db, "categories").findOne({ slug: row.parentSlug, parentId: { $exists: false } }, { projection: { _id: 1 } }))?._id : undefined;
          if (row.parentSlug && !parentId) throw new Error(`Parent category "${row.parentSlug}" not found`);
          const doc = await createCategory(db, { name: row.name, slug: row.slug, status: row.status, order: row.order, ...(parentId ? { parentId } : {}), ...(row.description ? { description: row.description } : {}), ...(row.icon ? { icon: row.icon } : {}) }, now);
          await audit("import.create", "category", doc._id.toHexString(), { slug: it.item.key, status: doc.status });
          result.created++;
        } else {
          const existing = it.existing!;
          const merged = categoryDocSchema.parse({ ...existing, ...categoryPatch(row, it.provided), updatedAt: now });
          await replaceChecked("categories", existing, merged);
          await audit("import.update", "category", existing._id.toHexString(), pick(merged, it.item.changes), pick(existing, it.item.changes));
          result.updated++;
        }
        return;
      }
      case "stores": {
        const { row } = it;
        const categoryIdList = resolveCategories(row.categoryRefs);
        if (create) {
          const doc = await createStore(
            db,
            {
              name: row.name,
              slug: row.slug,
              websiteUrl: row.websiteUrl,
              status: row.status,
              aliases: row.aliases,
              categoryIds: categoryIdList,
              featuredOnHome: row.featuredOnHome,
              ...(row.featuredOrder !== undefined ? { featuredOrder: row.featuredOrder } : {}),
              ...(row.description ? { description: row.description } : {}),
              ...(row.logoUrl ? { logoUrl: row.logoUrl } : {}),
            },
            now,
          );
          await audit("import.create", "store", doc.publicId, { slug: doc.slug, status: doc.status });
          affectedStores.set(doc._id.toHexString(), doc._id);
          result.created++;
        } else {
          const existing = it.existing!;
          const patched = { ...existing, ...storePatch(row, it.provided), ...(it.provided.has("category_slugs") ? { categoryIds: categoryIdList } : {}) };
          const domain = normalizeDomain(patched.websiteUrl);
          const merged = storeDocSchema.parse({
            ...patched,
            ...(domain ? { domain } : {}),
            searchKeys: buildStoreSearchKeys(patched.name, patched.aliases, domain),
            directoryBucket: directoryBucket(patched.name),
            updatedAt: now,
          });
          if (!domain) delete (merged as Partial<StoreDoc>).domain;
          await replaceChecked("stores", existing, merged);
          await audit("import.update", "store", existing.publicId, pick(merged, it.item.changes), pick(existing, it.item.changes));
          affectedStores.set(existing._id.toHexString(), existing._id);
          result.updated++;
        }
        return;
      }
      case "coupons": {
        const { row } = it;
        if (create) {
          const sid = await storeId(row.storeSlug);
          const { storeSlug: _s, offerId: _o, occasions, audiences, ...fields } = row;
          void _s;
          void _o;
          const doc = await createCoupon(
            db,
            { ...fields, ...(occasions.length ? { occasions } : {}), ...(audiences.length ? { audiences } : {}), storeId: sid, source: "import", createdBy: actor },
            now,
          );
          await audit("import.create", "coupon", doc.offerId, { store: row.storeSlug, status: doc.status, hasCode: Boolean(doc.code) });
          affectedStores.set(sid.toHexString(), sid);
          result.created++;
        } else {
          const existing = it.existing!;
          const patched: Partial<CouponDoc> = { ...existing, ...couponPatch(row, it.provided), updatedAt: now };
          if (!["percent", "fixed"].includes(patched.offerType!)) delete patched.discount;
          if (patched.code) patched.codeNormalized = normalizeCouponCode(patched.code);
          const merged = couponDocSchema.parse(patched);
          await replaceChecked("coupons", existing, merged);
          const shown = (it.item.changes ?? []).filter((c) => !c.startsWith("code"));
          await audit("import.update", "coupon", existing.offerId, { ...pick(merged, shown), ...(row.code ? { code: "[changed or confirmed, not logged]" } : {}) }, pick(existing, shown));
          affectedStores.set(existing.storeId.toHexString(), existing.storeId);
          result.updated++;
        }
        return;
      }
      case "deals": {
        const { row } = it;
        const categoryIdList = resolveCategories(row.categoryRefs);
        if (create) {
          const sid = await storeId(row.storeSlug);
          const doc = await createDeal(
            db,
            {
              slug: row.slug,
              storeId: sid,
              title: row.title,
              productName: row.productName,
              destinationUrl: row.destinationUrl,
              categoryIds: categoryIdList,
              images: row.image ? [row.image] : [],
              labels: row.labels,
              ...(row.occasions.length ? { occasions: row.occasions } : {}),
              ...(row.audiences.length ? { audiences: row.audiences } : {}),
              status: row.status,
              featured: row.featured,
              createdBy: actor,
              ...(row.price ? { price: row.price } : {}),
              ...(row.description ? { description: row.description } : {}),
              ...(row.reasons ? { reasons: row.reasons } : {}),
              ...(row.startsAt ? { startsAt: row.startsAt } : {}),
              ...(row.expiresAt ? { expiresAt: row.expiresAt } : {}),
            },
            now,
          );
          await audit("import.create", "deal", doc.publicId, { slug: doc.slug, status: doc.status });
          affectedStores.set(sid.toHexString(), sid);
          result.created++;
        } else {
          const existing = it.existing!;
          const patched: Partial<DealDoc> = { ...existing, ...dealPatch(existing, row, it.provided), ...(it.provided.has("category_slugs") ? { categoryIds: categoryIdList } : {}), updatedAt: now };
          const pct = computeDiscountPercent(patched.price?.originalMinor, patched.price?.saleMinor);
          if (pct === undefined) delete patched.discountPercent;
          else patched.discountPercent = pct;
          const merged = dealDocSchema.parse(patched);
          await replaceChecked("deals", existing, merged);
          await audit("import.update", "deal", existing.publicId, pick(merged, it.item.changes), pick(existing, it.item.changes));
          affectedStores.set(existing.storeId.toHexString(), existing.storeId);
          result.updated++;
        }
        return;
      }
    }
  }

  /** Optimistic concurrency: the record must not have changed since planning. */
  async function replaceChecked(name: "categories" | "stores" | "coupons" | "deals", existing: { _id: ObjectId; updatedAt: Date }, merged: object) {
    // The collection type differs per name; the merged doc was parsed by that collection's schema.
    const res = await (col(db, name) as unknown as import("mongodb").Collection<{ _id: ObjectId; updatedAt: Date }>).replaceOne(
      { _id: existing._id, updatedAt: existing.updatedAt },
      merged as { _id: ObjectId; updatedAt: Date },
    );
    if (res.matchedCount !== 1) throw new Error("the record changed after the plan was made; run the import again");
  }
}

function pick(doc: object, keys: string[] | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys ?? []) {
    const v = (doc as Record<string, unknown>)[k];
    if (k === "code" || k === "codeNormalized") continue;
    out[k] = v instanceof ObjectId ? v.toHexString() : Array.isArray(v) ? v.map((x: unknown) => (x instanceof ObjectId ? x.toHexString() : x)) : v;
  }
  return out;
}

export class ImportApplyError extends Error {
  constructor(
    message: string,
    public readonly partial: ApplyResult,
  ) {
    super(message);
    this.name = "ImportApplyError";
  }
}

/**
 * Fingerprint of what a plan would do (Phase 8D/8E admin import): every
 * planned action and changed column, plus the id and version (`updatedAt`) of
 * every existing record the plan touches. A commit is accepted only if a fresh
 * plan has the same fingerprint as the reviewed dry run, so any conflicting
 * change in the database since the review (a record edited, created or
 * removed) is detected even when the counts happen to match.
 */
export function planFingerprint(plan: ImportPlan): string {
  const parts = plan.internal.map((i) => ({
    e: i.entity,
    l: i.item.line,
    k: i.item.key,
    a: i.item.action,
    c: i.item.changes ?? [],
    r: i.item.reason ?? "",
    x: i.existing ? `${i.existing._id.toHexString()}@${i.existing.updatedAt.toISOString()}` : "",
  }));
  return createHash("sha256").update(JSON.stringify({ update: plan.update, ok: plan.ok, items: parts })).digest("hex");
}
