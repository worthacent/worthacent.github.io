"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import type { FormState } from "@/features/accounts/form-state";
import { adminAction, auditStaffAction, type AdminContext } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, diff, echo, expectedVersion } from "@/features/admin/catalog/shared";
import { getHomepageSettingsDoc, HOMEPAGE_SETTINGS_KEY, saveHomepageSettingsIfUnchanged, type HomepageSettings } from "@/features/home/settings";
import { findAttachableMedia, stillAttachable } from "@/features/media/repository";
import { col } from "@/lib/db/collections";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import { auditSettings, HOMEPAGE_CHECKBOXES, HOMEPAGE_FIELDS, parseHomepageForm, toStoredBanner } from "./form";

/**
 * Homepage settings (Phase 8D, D-080): `homepage.manage` (editors,
 * administrators, super administrators). One document, saved only over the
 * version the form loaded. The homepage cache is refreshed on save.
 */

const AUDIT_KEYS = ["thresholds", "limits", "activityWindowDays", "ranking", "hiddenSections", "banner"] as const;

const invalid = (fd: FormData, errors: Record<string, string>): FormState => ({
  status: "error",
  fieldErrors: errors,
  values: echo(fd, HOMEPAGE_FIELDS, { checkboxes: HOMEPAGE_CHECKBOXES }),
});

const save = adminAction({ permission: "homepage.manage", name: "homepage.update" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  const parsed = parseHomepageForm(fd);
  if (!parsed.ok) {
    const { form, ...fields } = parsed.errors;
    return form ? { ...invalid(fd, fields), message: form } : invalid(fd, fields);
  }
  const { settings, pinned, banner } = parsed.value;
  const errors: Record<string, string> = {};
  const now = new Date();

  // Pinned coupons must exist and be published and not expired (a scheduled one appears when it starts).
  if (pinned.length) {
    const found = await col(ctx.db, "coupons")
      .find({ offerId: { $in: pinned }, status: "published", $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] }, { projection: { offerId: 1 } })
      .toArray();
    const ok = new Set(found.map((c) => c.offerId));
    const missing = pinned.filter((p) => !ok.has(p));
    if (missing.length) errors.pinned_offers = `Not a published, unexpired coupon: ${missing.join(", ")}.`;
  }

  let next: HomepageSettings = settings;
  if (banner) {
    if (!(await mediaLibraryReady(ctx.db))) errors.banner_media = "The media library is not available yet: its database change has not been applied.";
    else {
      const media = await findAttachableMedia(ctx.db, banner.mediaPublicId, "banner");
      if (!media.ok) errors.banner_media = media.message;
      else next = { ...settings, banner: toStoredBanner(banner, media.doc._id) };
    }
  }
  if (Object.keys(errors).length) return invalid(fd, errors);

  const current = await getHomepageSettingsDoc(ctx.db);
  const expected = expectedVersion(fd);
  if ((current.updatedAt?.getTime() ?? null) !== (expected?.getTime() ?? null)) return { ...invalid(fd, {}), message: CONFLICT_MESSAGE };
  if (!(await saveHomepageSettingsIfUnchanged(ctx.db, next, current.updatedAt, now))) return { ...invalid(fd, {}), message: CONFLICT_MESSAGE };

  // A banner image deleted or archived while this was saving is not kept (see deleteMedia).
  if (next.banner && !(await stillAttachable(ctx.db, next.banner.mediaId))) {
    await col(ctx.db, "settings").updateOne({ _id: HOMEPAGE_SETTINGS_KEY }, { $unset: { "value.banner": "" } });
    next = { ...next, banner: undefined };
  }

  const change = diff(auditSettings(current.settings), auditSettings(next), AUDIT_KEYS);
  if (change.changed.length) {
    await auditStaffAction(ctx, { action: "homepage.update", entity: "settings", entityId: HOMEPAGE_SETTINGS_KEY, before: change.before, after: change.after }, now);
  }
  updateTag("home");
  redirect("/admin/homepage/?saved=updated");
});

export async function saveHomepageAction(prev: FormState, fd: FormData): Promise<FormState> {
  return save(prev, fd);
}
