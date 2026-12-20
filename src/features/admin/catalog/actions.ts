"use server";

import { mediaLibraryReady } from "@/lib/auth/readiness";
import { findAttachableMedia, stillAttachable } from "@/features/media/repository";
import type { MediaKind } from "@/features/media/limits";
import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { col } from "@/lib/db/collections";
import { isCategoryIcon } from "@/config/category-icons";
import { getAuth } from "@/lib/auth/auth";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, ADMIN_FAILED, adminGuard, auditStaffAction, logAdminFailure, type AdminContext } from "@/features/admin/guard";
import { parseCategory, parseCoupon, parseDeal, parseStore, type FieldError } from "@/features/import/rows";
import { recomputeStoreStats } from "@/features/stores/stats";
import { findCategory, loadCategoryOptions, moveCategory, resolveCategoryRefs, saveCategory } from "./categories";
import { findCouponByOfferId, findDealByPublicId, saveCoupon, saveDeal } from "./offers";
import { findStoreByPublicId, mergeStores, saveStore } from "./stores";
import { CONFLICT_MESSAGE, expectedVersion, fieldErrors, formRecord, invalid, localDatesToIso, localInput, parseSeo, type ListFields } from "./shared";

/**
 * Catalog Server Actions (Phase 8B, D-078). Each one is a public POST
 * endpoint, so each runs the admin guard itself (Origin, schema, session,
 * `catalog.manage`, the 2FA rule, rate limit), validates with the import's
 * rules, writes with an `updatedAt` version check, appends an audit entry with
 * the changed fields only, and refreshes the public cache tags it affects.
 */

type Run = (ctx: AdminContext, fd: FormData) => Promise<FormState>;

async function guarded(name: string, fd: FormData, run: Run, scope: "admin" | "admin-sensitive" = "admin"): Promise<FormState> {
  const guard = await adminGuard("catalog.manage", scope);
  if (!guard.ok) return guard.error;
  try {
    return await run(guard.ctx, fd);
  } catch (err) {
    // redirect() and notFound() are control flow, not failures.
    unstable_rethrow(err);
    logAdminFailure(name, err);
    return ADMIN_FAILED;
  }
}

const actor = (ctx: AdminContext) => new ObjectId(ctx.viewer.userId);

/* --------------------------------- stores --------------------------------- */

const STORE_FIELDS = ["id", "updated_at", "name", "slug", "website_url", "status", "aliases", "category_slugs", "description", "featured_on_home", "featured_order", "logo_url", "logo_media", "seo_title", "seo_description", "seo_noindex"] as const;
const STORE_LISTS: ListFields = { checkboxes: ["category_slugs"], lines: ["aliases"] };
const STORE_LABELS: Record<string, string> = {
  name: "Name", slug: "Slug", website_url: "Website", status: "Status", aliases: "Other names", category_slugs: "Categories",
  description: "Description", featured_order: "Featured order", logo_url: "Logo URL", logo_media: "Logo", seo_title: "SEO title", seo_description: "SEO description",
};

/**
 * A media-library choice in a catalog form (D-080). A missing field keeps the
 * current image (for example, an archived one the picker cannot show); an
 * empty value removes it.
 */
async function mediaAlt(ctx: AdminContext, id: ObjectId): Promise<string> {
  const m = await col(ctx.db, "media").findOne({ _id: id }, { projection: { alt: 1 } });
  return m?.alt ?? "Product image";
}

async function chosenMedia(ctx: AdminContext, fd: FormData, field: string, kind: MediaKind): Promise<{ id?: ObjectId | null; error?: FieldError }> {
  if (!fd.has(field)) return {};
  const value = String(fd.get(field) ?? "");
  if (!value) return { id: null };
  if (!(await mediaLibraryReady(ctx.db))) return { error: { field, message: "The media library is not available yet" } };
  const found = await findAttachableMedia(ctx.db, value, kind);
  return found.ok ? { id: found.doc._id } : { error: { field, message: found.message } };
}

export async function saveStoreAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded("store.save", fd, async (ctx) => {
    const id = String(fd.get("id") ?? "");
    const existing = id ? await findStoreByPublicId(ctx.db, id) : null;
    if (id && !existing) return ADMIN_DENIED;
    const record = formRecord(fd, STORE_FIELDS, STORE_LISTS);
    const parsed = parseStore(record);
    const seo = parseSeo(fd);
    const options = await loadCategoryOptions(ctx.db);
    const refs = parsed.ok ? parsed.value.categoryRefs : [];
    const cats = resolveCategoryRefs(options, refs, "category_slugs");
    const logo = await chosenMedia(ctx, fd, "logo_media", "logo");
    const errors: FieldError[] = [...(parsed.ok ? [] : parsed.errors), ...seo.errors, ...cats.errors, ...(logo.error ? [logo.error] : [])];
    if (!parsed.ok || errors.length) return invalid(fd, STORE_FIELDS, fieldErrors(errors, STORE_LABELS), STORE_LISTS);

    const result = await saveStore(ctx.db, existing, expectedVersion(fd), {
      row: parsed.value,
      categoryIds: cats.ids,
      ...(seo.seo ? { seo: seo.seo } : {}),
      ...(logo.id !== undefined ? { logoMediaId: logo.id } : {}),
    });
    if (!result.ok) {
      if (result.conflict) return { status: "error", message: CONFLICT_MESSAGE };
      return invalid(fd, STORE_FIELDS, fieldErrors(result.fieldErrors ?? [], STORE_LABELS), STORE_LISTS);
    }
    const doc = result.doc;
    // The logo may have been deleted while this form was saved: undo the reference (see deleteMedia).
    if (logo.id && !existing?.logoMediaId?.equals(logo.id) && !(await stillAttachable(ctx.db, logo.id))) {
      await col(ctx.db, "stores").updateOne({ _id: doc._id, logoMediaId: logo.id }, { $unset: { logoMediaId: "" } });
      return invalid(fd, STORE_FIELDS, { logo_media: "That image was removed from the media library while you were saving. Choose another one." }, STORE_LISTS);
    }
    await auditStaffAction(ctx, { action: existing ? "store.update" : "store.create", entity: "store", entityId: doc.publicId, before: result.audit.before, after: result.audit.after });
    for (const tag of ["stores", "directory", "home", `store:${doc.slug}`, ...(existing && existing.slug !== doc.slug ? [`store:${existing.slug}`] : [])]) updateTag(tag);
    redirect(`/admin/stores/${doc.publicId}/?saved=${existing ? "updated" : "created"}`);
  });
}

const MERGE_FIELDS = ["id", "updated_at", "target", "target_updated_at", "confirm"] as const;

/** Merges the store being edited (the duplicate) into another store. Needs the password again. */
export async function mergeStoreAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded(
    "store.merge",
    fd,
    async (ctx) => {
      const source = await findStoreByPublicId(ctx.db, String(fd.get("id") ?? ""));
      if (!source) return ADMIN_DENIED;
      const target = await findStoreByPublicId(ctx.db, String(fd.get("target") ?? ""));
      const values = Object.fromEntries(MERGE_FIELDS.filter((k) => k !== "confirm").map((k) => [k, String(fd.get(k) ?? "")]));
      if (!target) return { status: "error", fieldErrors: { target: "Choose the store that stays." }, values };
      if (String(fd.get("confirm") ?? "").trim() !== "MERGE") return { status: "error", fieldErrors: { confirm: 'Type MERGE to confirm.' }, values };
      const password = String(fd.get("password") ?? "");
      if (!password) return { status: "error", fieldErrors: { password: "Enter your password." }, values };
      try {
        await (await getAuth()).api.verifyPassword({ body: { password }, headers: ctx.h });
      } catch {
        return { status: "error", fieldErrors: { password: "Your password is incorrect." }, values };
      }
      const expected = expectedVersion(fd);
      if (!expected || expected.getTime() !== source.updatedAt.getTime()) return { status: "error", message: CONFLICT_MESSAGE };
      const result = await mergeStores(ctx.db, source, target, actor(ctx));
      if (!result.ok) {
        const message =
          result.reason === "same_store" ? "A store cannot be merged into itself."
          : result.reason === "target_disabled" ? "The store that stays is disabled. Publish it or save it as a draft first."
          : result.reason === "conflicting_codes" ? `Both stores have live coupons with the same code (offers ${result.conflictingCodes!.join(", ")} on this store). Disable or change the duplicates first.`
          : CONFLICT_MESSAGE;
        return { status: "error", message, values };
      }
      for (const tag of ["stores", "directory", "home", "coupons", "deals", "reviews", `store:${source.slug}`, `store:${target.slug}`]) updateTag(tag);
      redirect(`/admin/stores/${target.publicId}/?saved=merged`);
    },
    "admin-sensitive",
  );
}

/* ------------------------------- categories ------------------------------- */

const CATEGORY_FIELDS = ["id", "updated_at", "name", "slug", "parent", "order", "status", "description", "icon", "seo_title", "seo_description", "seo_noindex"] as const;
const CATEGORY_LABELS: Record<string, string> = { name: "Name", slug: "Slug", parent: "Parent", order: "Order", status: "Status", description: "Description", icon: "Icon", seo_title: "SEO title", seo_description: "SEO description" };

export async function saveCategoryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded("category.save", fd, async (ctx) => {
    const id = String(fd.get("id") ?? "");
    const existing = id ? await findCategory(ctx.db, id) : null;
    if (id && !existing) return ADMIN_DENIED;
    const record = formRecord(fd, CATEGORY_FIELDS);
    const parsed = parseCategory(record);
    const seo = parseSeo(fd);
    const errors: FieldError[] = [...(parsed.ok ? [] : parsed.errors), ...seo.errors];
    if (record.icon && !isCategoryIcon(record.icon)) errors.push({ field: "icon", message: "must be one of the listed icons" });
    const parentRaw = record.parent ?? "";
    if (parentRaw && !/^[0-9a-f]{24}$/.test(parentRaw)) errors.push({ field: "parent", message: "is not a category" });
    if (!parsed.ok || errors.length) return invalid(fd, CATEGORY_FIELDS, fieldErrors(errors, CATEGORY_LABELS));
    const result = await saveCategory(ctx.db, existing, expectedVersion(fd), { row: parsed.value, ...(parentRaw ? { parentId: new ObjectId(parentRaw) } : {}), ...(seo.seo ? { seo: seo.seo } : {}) });
    if (!result.ok) {
      if (result.conflict) return { status: "error", message: CONFLICT_MESSAGE };
      return invalid(fd, CATEGORY_FIELDS, fieldErrors(result.fieldErrors ?? [], CATEGORY_LABELS));
    }
    const doc = result.doc;
    await auditStaffAction(ctx, { action: existing ? "category.update" : "category.create", entity: "category", entityId: doc._id.toHexString(), before: result.audit.before, after: result.audit.after });
    for (const tag of ["categories", "stores", "directory", "home", `category:${doc.slug}`, ...(existing && existing.slug !== doc.slug ? [`category:${existing.slug}`] : [])]) updateTag(tag);
    redirect(`/admin/categories/${doc._id.toHexString()}/?saved=${existing ? "updated" : "created"}`);
  });
}

/** Up / down buttons in the category list. */
export async function moveCategoryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded("category.move", fd, async (ctx) => {
    const id = String(fd.get("id") ?? "");
    const direction = fd.get("direction");
    if (!/^[0-9a-f]{24}$/.test(id) || (direction !== "up" && direction !== "down")) return ADMIN_DENIED;
    const res = await moveCategory(ctx.db, new ObjectId(id), direction);
    if (!res.moved) return { status: "error", message: res.name ? `${res.name} is already ${direction === "up" ? "first" : "last"}.` : "That category no longer exists." };
    await auditStaffAction(ctx, { action: "category.move", entity: "category", entityId: id, after: { direction } });
    for (const tag of ["categories", "directory", "home"]) updateTag(tag);
    return { status: "success", message: `Moved ${res.name} ${direction}.` };
  });
}

/* --------------------------------- coupons -------------------------------- */

const COUPON_FIELDS = [
  "id", "updated_at", "store_slug", "title", "offer_type", "code", "discount_percent", "discount_amount", "min_spend", "description", "restrictions",
  "eligibility", "products", "applies_to", "stacking", "destination_url", "starts_at", "expires_at", "status", "featured", "staff_pick", "occasions", "audiences",
] as const;
const OFFER_LISTS: ListFields = { checkboxes: ["occasions", "audiences", "category_slugs", "labels"] };
const COUPON_LABELS: Record<string, string> = {
  store_slug: "Store", title: "Title", offer_type: "Offer type", code: "Code", discount_percent: "Percent off", discount_amount: "Amount off",
  min_spend: "Minimum order", description: "Description", restrictions: "Restrictions", eligibility: "Eligibility", products: "Products",
  applies_to: "Applies to", stacking: "Stacking", destination_url: "Offer page", starts_at: "Starts", expires_at: "Expires", status: "Status",
  occasions: "Occasions", audiences: "Audiences",
};

/**
 * The import refuses past expiry dates. Editing an offer that already expired
 * must still work (for example, to disable it), so an UNCHANGED expiry is kept
 * as stored and only a newly entered date has to be in the future.
 */
function keepUnchangedExpiry(record: Record<string, string>, existing: { expiresAt?: Date } | null): Date | undefined {
  if (!existing?.expiresAt || record.expires_at?.trim() !== localInput(existing.expiresAt)) return undefined;
  record.expires_at = "";
  return existing.expiresAt;
}

function restoreExpiry(kept: Date | undefined, value: { startsAt?: Date; expiresAt?: Date }, errors: FieldError[]): void {
  if (!kept) return;
  if (value.startsAt && value.startsAt >= kept) errors.push({ field: "expires_at", message: "must be after starts_at" });
  value.expiresAt = kept;
}

async function storeBySlug(ctx: AdminContext, slug: string) {
  return slug ? col(ctx.db, "stores").findOne({ slug }, { projection: { _id: 1, slug: 1 } }) : null;
}

export async function saveCouponAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded("coupon.save", fd, async (ctx) => {
    const id = String(fd.get("id") ?? "");
    const existing = id ? await findCouponByOfferId(ctx.db, id) : null;
    if (id && !existing) return ADMIN_DENIED;
    const record = formRecord(fd, COUPON_FIELDS, OFFER_LISTS);
    const kept = keepUnchangedExpiry(record, existing);
    const errors = localDatesToIso(record, ["starts_at", "expires_at"]);
    const parsed = parseCoupon(record, new Date());
    if (parsed.ok) restoreExpiry(kept, parsed.value, errors);
    const store = await storeBySlug(ctx, record.store_slug ?? "");
    if (record.store_slug && !store) errors.push({ field: "store_slug", message: "is not a store" });
    const all = [...(parsed.ok ? [] : parsed.errors.filter((e) => !errors.some((x) => x.field === e.field))), ...errors];
    if (!parsed.ok || all.length || !store) return invalid(fd, COUPON_FIELDS, fieldErrors(all, COUPON_LABELS), OFFER_LISTS);

    const result = await saveCoupon(ctx.db, existing, expectedVersion(fd), parsed.value, store._id, actor(ctx));
    if (!result.ok) {
      if (result.conflict) return { status: "error", message: CONFLICT_MESSAGE };
      return invalid(fd, COUPON_FIELDS, fieldErrors(result.fieldErrors ?? [], COUPON_LABELS), OFFER_LISTS);
    }
    const doc = result.doc;
    await auditStaffAction(ctx, { action: existing ? "coupon.update" : "coupon.create", entity: "coupon", entityId: doc.offerId, before: result.audit.before, after: result.audit.after });
    await recomputeStoreStats(ctx.db, doc.storeId);
    const stores = [store.slug];
    if (existing && !existing.storeId.equals(doc.storeId)) {
      await recomputeStoreStats(ctx.db, existing.storeId);
      const old = await col(ctx.db, "stores").findOne({ _id: existing.storeId }, { projection: { slug: 1 } });
      if (old) stores.push(old.slug);
    }
    for (const tag of ["coupons", "home", "holidays", ...stores.map((s) => `store:${s}`)]) updateTag(tag);
    redirect(`/admin/coupons/${doc.offerId}/?saved=${existing ? "updated" : "created"}`);
  });
}

/* ---------------------------------- deals --------------------------------- */

const DEAL_FIELDS = [
  "id", "updated_at", "store_slug", "slug", "title", "product_name", "destination_url", "price_original", "price_sale", "description", "reasons",
  "image_url", "image_alt", "image_media", "remove_image", "labels", "category_slugs", "starts_at", "expires_at", "status", "featured", "occasions", "audiences",
] as const;
const DEAL_LABELS: Record<string, string> = {
  store_slug: "Store", slug: "Slug", title: "Title", product_name: "Product name", destination_url: "Product page", price_original: "Original price",
  price_sale: "Sale price", description: "Description", reasons: "Why it is a good deal", image_url: "Image URL", image_alt: "Image description", image_media: "Library image",
  labels: "Labels", category_slugs: "Categories", starts_at: "Starts", expires_at: "Expires", status: "Status", occasions: "Occasions", audiences: "Audiences",
};

export async function saveDealAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guarded("deal.save", fd, async (ctx) => {
    const id = String(fd.get("id") ?? "");
    const existing = id ? await findDealByPublicId(ctx.db, id) : null;
    if (id && !existing) return ADMIN_DENIED;
    const record = formRecord(fd, DEAL_FIELDS, OFFER_LISTS);
    const picked = await chosenMedia(ctx, fd, "image_media", "deal_image");
    const libraryAlt = (record.image_alt ?? "").trim();
    // Without an image URL the description can only belong to a library image.
    if (!record.image_url) record.image_alt = "";
    const kept = keepUnchangedExpiry(record, existing);
    const errors = localDatesToIso(record, ["starts_at", "expires_at"]);
    const parsed = parseDeal(record, new Date());
    if (parsed.ok) restoreExpiry(kept, parsed.value, errors);
    const store = await storeBySlug(ctx, record.store_slug ?? "");
    if (record.store_slug && !store) errors.push({ field: "store_slug", message: "is not a store" });
    const cats = resolveCategoryRefs(await loadCategoryOptions(ctx.db), parsed.ok ? parsed.value.categoryRefs : [], "category_slugs");
    const all = [...(parsed.ok ? [] : parsed.errors.filter((e) => !errors.some((x) => x.field === e.field))), ...errors, ...cats.errors];
    if (cats.ids.length > 10) all.push({ field: "category_slugs", message: "at most 10 values" });
    if (picked.error) all.push(picked.error);
    if (picked.id && record.image_url) all.push({ field: "image_media", message: "Choose either an image URL or a library image, not both" });
    if (!parsed.ok || all.length || !store) return invalid(fd, DEAL_FIELDS, fieldErrors(all, DEAL_LABELS), OFFER_LISTS);

    const result = await saveDeal(ctx.db, existing, expectedVersion(fd), parsed.value, { storeId: store._id, categoryIds: cats.ids, removeImage: fd.get("remove_image") === "true",
      actorId: actor(ctx),
      ...(picked.id !== undefined ? { libraryImage: picked.id ? { mediaId: picked.id, alt: libraryAlt || (await mediaAlt(ctx, picked.id)) } : null } : {}),
    });
    if (!result.ok) {
      if (result.conflict) return { status: "error", message: CONFLICT_MESSAGE };
      return invalid(fd, DEAL_FIELDS, fieldErrors(result.fieldErrors ?? [], DEAL_LABELS), OFFER_LISTS);
    }
    const doc = result.doc;
    if (picked.id && !existing?.images.some((i) => i.mediaId?.equals(picked.id!)) && !(await stillAttachable(ctx.db, picked.id))) {
      await col(ctx.db, "deals").updateOne({ _id: doc._id }, { $pull: { images: { mediaId: picked.id } } });
      return invalid(fd, DEAL_FIELDS, { image_media: "That image was removed from the media library while you were saving. Choose another one." }, OFFER_LISTS);
    }
    await auditStaffAction(ctx, { action: existing ? "deal.update" : "deal.create", entity: "deal", entityId: doc.publicId, before: result.audit.before, after: result.audit.after });
    await recomputeStoreStats(ctx.db, doc.storeId);
    const stores = [store.slug];
    if (existing && !existing.storeId.equals(doc.storeId)) {
      await recomputeStoreStats(ctx.db, existing.storeId);
      const old = await col(ctx.db, "stores").findOne({ _id: existing.storeId }, { projection: { slug: 1 } });
      if (old) stores.push(old.slug);
    }
    for (const tag of ["deals", "home", "holidays", `deal:${doc.slug}`, ...(existing && existing.slug !== doc.slug ? [`deal:${existing.slug}`] : []), ...stores.map((s) => `store:${s}`)]) updateTag(tag);
    redirect(`/admin/deals/${doc.publicId}/?saved=${existing ? "updated" : "created"}`);
  });
}
