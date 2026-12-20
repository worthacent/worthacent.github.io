"use server";

import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { col } from "@/lib/db/collections";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, auditStaffAction, confirmPassword, type AdminContext } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, expectedVersion } from "@/features/admin/catalog/shared";
import { findStoreByPublicId } from "@/features/admin/catalog/stores";
import { buildAffiliateUrl, checkAffiliateDestination, parseTrackingParams, saveAffiliateLink } from "./repository";

/**
 * Affiliate link Server Actions (Phase 8C, D-079), `affiliate.manage` only
 * (administrators and super administrators). A new destination, or a change
 * to an existing one, needs the password again (PHASE_8_PLAN §3).
 */

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const FIELDS = ["id", "updated_at", "store", "scope", "offer", "network", "base_url", "params", "campaign", "notes"] as const;
const echo = (fd: FormData) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, str(fd, k)])), active: fd.get("active") === "true" ? "true" : "" });

const save = adminAction({ permission: "affiliate.manage", name: "affiliate.save" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const values = echo(fd);
  const errors: Record<string, string> = {};
  const id = str(fd, "id");
  const existing = id ? (/^[0-9a-f]{24}$/.test(id) ? await col(ctx.db, "affiliate_links").findOne({ _id: new ObjectId(id) }) : null) : null;
  if (id && !existing) return ADMIN_DENIED;

  // Scope: fixed once the link exists.
  let storeId: ObjectId | undefined = existing?.storeId;
  let couponId: ObjectId | undefined;
  let dealId: ObjectId | undefined;
  let domain: string | undefined;
  if (existing) {
    const store = await col(ctx.db, "stores").findOne({ _id: existing.storeId }, { projection: { domain: 1 } });
    domain = store?.domain;
  } else {
    const store = await findStoreByPublicId(ctx.db, str(fd, "store"));
    if (!store) errors.store = "Choose a store.";
    else {
      storeId = store._id;
      domain = store.domain;
      const scope = str(fd, "scope");
      const offer = str(fd, "offer").trim();
      if (scope === "coupon" || scope === "deal") {
        const found =
          scope === "coupon"
            ? await col(ctx.db, "coupons").findOne({ offerId: offer, storeId: store._id }, { projection: { _id: 1 } })
            : await col(ctx.db, "deals").findOne({ publicId: offer, storeId: store._id }, { projection: { _id: 1 } });
        if (!offer || !found) errors.offer = `Enter the ID of a ${scope === "coupon" ? "coupon" : "deal"} of this store.`;
        else if (scope === "coupon") couponId = found._id;
        else dealId = found._id;
      } else if (scope !== "store") errors.scope = "Choose where the link is used.";
    }
  }

  const network = str(fd, "network").trim().replace(/\s+/g, " ");
  if (!network || network.length > 60) errors.network = "Enter the network or program name (up to 60 characters).";
  const campaign = str(fd, "campaign").trim();
  if (campaign.length > 120) errors.campaign = "Use at most 120 characters.";
  const notes = str(fd, "notes").trim();
  if (notes.length > 1000) errors.notes = "Use at most 1000 characters.";
  const params = parseTrackingParams(str(fd, "params"));
  if (!params.ok) errors.params = params.message;
  const url = params.ok ? buildAffiliateUrl(str(fd, "base_url"), params.params) : null;
  if (!url) errors.base_url ??= "Enter the full link, starting with https://.";
  else {
    const check = checkAffiliateDestination(url, domain);
    if (!check.ok) errors.base_url = check.message;
  }
  if (Object.keys(errors).length) return { status: "error", fieldErrors: errors, values };

  if (!existing || existing.url !== url) {
    const passwordError = await confirmPassword(ctx, fd);
    if (passwordError) return { status: "error", fieldErrors: { password: passwordError }, values };
  }
  const result = await saveAffiliateLink(ctx.db, existing, expectedVersion(fd), {
    network,
    url: url!,
    ...(campaign ? { campaign } : {}),
    ...(notes ? { notes } : {}),
    active: fd.get("active") === "true",
    ...(storeId ? { storeId } : {}),
    ...(couponId ? { couponId } : {}),
    ...(dealId ? { dealId } : {}),
  });
  if (!result.ok) return { status: "error", message: CONFLICT_MESSAGE, values };
  await auditStaffAction(ctx, {
    action: existing ? "affiliate.update" : "affiliate.create",
    entity: "affiliate_links",
    entityId: result.doc._id.toHexString(),
    before: result.before,
    after: result.after,
  });
  redirect(`/admin/affiliate-links/${result.doc._id.toHexString()}/?saved=${existing ? "updated" : "created"}`);
});

/** Activate or deactivate without changing the destination. */
const toggle = adminAction({ permission: "affiliate.manage", name: "affiliate.toggle" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const id = str(fd, "id");
  const existing = /^[0-9a-f]{24}$/.test(id) ? await col(ctx.db, "affiliate_links").findOne({ _id: new ObjectId(id) }) : null;
  if (!existing) return ADMIN_DENIED;
  const active = str(fd, "active") === "true";
  if (active === existing.active) return { status: "error", message: CONFLICT_MESSAGE };
  if (active) {
    // The destination is checked again: the merchant's domain may have changed since it was saved.
    const store = await col(ctx.db, "stores").findOne({ _id: existing.storeId }, { projection: { domain: 1 } });
    const check = checkAffiliateDestination(existing.url, store?.domain);
    if (!check.ok) return { status: "error", message: `This link cannot be activated: ${check.message}` };
  }
  const { _id: _i, createdAt: _c, updatedAt: _u, storeId: _s, couponId: _co, dealId: _d, ...rest } = existing;
  void [_i, _c, _u, _s, _co, _d];
  const result = await saveAffiliateLink(ctx.db, existing, expectedVersion(fd), { ...rest, active });
  if (!result.ok) return { status: "error", message: CONFLICT_MESSAGE };
  await auditStaffAction(ctx, { action: active ? "affiliate.activate" : "affiliate.deactivate", entity: "affiliate_links", entityId: id, before: { active: !active }, after: { active } });
  redirect(`/admin/affiliate-links/${id}/?saved=${active ? "activated" : "deactivated"}`);
});

export async function saveAffiliateLinkAction(prev: FormState, fd: FormData): Promise<FormState> {
  return save(prev, fd);
}
export async function setAffiliateLinkActiveAction(prev: FormState, fd: FormData): Promise<FormState> {
  return toggle(prev, fd);
}
