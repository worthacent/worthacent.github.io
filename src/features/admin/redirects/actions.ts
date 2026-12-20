"use server";

import { redirect } from "next/navigation";
import type { Db } from "mongodb";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, auditStaffAction, confirmPassword } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, expectedVersion } from "@/features/admin/catalog/shared";
import { findRedirect, saveRedirect } from "@/features/redirects/repository";
import { col } from "@/lib/db/collections";
import { checkInternalTarget, checkRedirectSource, normalizePath, sourceRecord } from "./rules";

/**
 * Redirect Server Action (Phase 8E, D-081): `seo.manage`. Needs the password
 * again, because a wrong redirect can hide a live page. The proxy picks up
 * changes within a minute (its table is reloaded at most once a minute).
 */

const FIELDS = ["id", "updated_at", "from_path", "to_path", "status_code", "active"] as const;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

/** A redirect from a published page would hide it: refuse. */
async function liveRecordAt(db: Db, path: string): Promise<boolean> {
  const r = sourceRecord(path);
  if (!r) return false;
  switch (r.kind) {
    case "store":
      return Boolean(await col(db, "stores").findOne({ slug: r.slug, status: "published" }, { projection: { _id: 1 } }));
    case "deal":
      return Boolean(await col(db, "deals").findOne({ slug: r.slug, status: "published" }, { projection: { _id: 1 } }));
    case "category":
      return Boolean(await col(db, "categories").findOne({ slug: r.slug, status: "published" }, { projection: { _id: 1 } }));
    case "article":
      return Boolean(await col(db, "articles").findOne({ slug: r.slug, status: "published" }, { projection: { _id: 1 } }));
    case "author":
      return Boolean(await col(db, "authors").findOne({ slug: r.slug, status: "published" }, { projection: { _id: 1 } }));
  }
}

export const saveRedirectAction = adminAction({ permission: "seo.manage", scope: "admin-sensitive", name: "redirect.save" }, async (ctx, fd): Promise<FormState> => {
  const values = Object.fromEntries(FIELDS.map((k) => [k, str(fd, k)]));
  const id = str(fd, "id");
  const existing = id ? await findRedirect(ctx.db, id) : null;
  if (id && !existing) return ADMIN_DENIED;
  const errors: Record<string, string> = {};
  const fromPath = existing ? existing.fromPath : normalizePath(str(fd, "from_path"));
  const toPath = normalizePath(str(fd, "to_path"));
  const active = str(fd, "active") === "true";
  const code = str(fd, "status_code") === "308" ? 308 : 301;
  if (!existing) {
    const problem = fromPath ? checkRedirectSource(fromPath) : "Enter the old address.";
    if (problem) errors.from_path = problem;
  }
  const targetProblem = toPath ? checkInternalTarget(toPath) : "Enter the new address.";
  if (targetProblem) errors.to_path = targetProblem;
  if (!errors.from_path && active && (await liveRecordAt(ctx.db, fromPath))) {
    errors.from_path = "A published page lives at this address. A redirect would hide it. Unpublish or move that record first.";
  }
  if (Object.keys(errors).length) return { status: "error", fieldErrors: errors, values };
  const wrong = await confirmPassword(ctx, fd);
  if (wrong) return { status: "error", fieldErrors: { password: wrong }, values };
  const result = await saveRedirect(ctx.db, existing, expectedVersion(fd), { fromPath, toPath, statusCode: code, active });
  if (!result.ok) {
    if ("conflict" in result) return { status: "error", message: CONFLICT_MESSAGE };
    return { status: "error", fieldErrors: result.fieldErrors, values };
  }
  const action = !existing ? "redirect.create" : existing.active && !active ? "redirect.deactivate" : !existing.active && active ? "redirect.activate" : "redirect.update";
  await auditStaffAction(ctx, {
    action,
    entity: "redirect",
    entityId: result.doc._id.toHexString(),
    before: result.before,
    after: { ...result.after, ...(result.repointed ? { repointed: result.repointed } : {}) },
  });
  redirect(`/admin/redirects/${result.doc._id.toHexString()}/?saved=redirect_saved`);
});
