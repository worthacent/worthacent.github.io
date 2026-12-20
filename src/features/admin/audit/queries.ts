import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import type { AuditLogDoc } from "@/features/admin/model";
import { localInputToDate } from "@/lib/time/zoned";
import { csvLine } from "@/features/admin/export/csv";

/**
 * Audit-log viewer queries (Phase 8E, D-081; PHASE_8_PLAN §4 row 14).
 * Read-only: the app has no way to edit or delete audit entries. Moderators
 * and editors see only their own actions (`audit.view_own`).
 */

export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_EXPORT_MAX = 5_000;

export type AuditFilters = { actor: string; action: string; entity: string; entityId: string; from: string; to: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseAuditFilters(sp: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string, max: number) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v ?? "").trim().slice(0, max);
  };
  return {
    actor: /^[a-f0-9]{24}$/.test(one("actor", 24)) ? one("actor", 24) : "",
    action: /^[a-z0-9_.]{1,80}$/.test(one("action", 80)) ? one("action", 80) : "",
    entity: /^[a-z0-9_]{1,40}$/.test(one("entity", 40)) ? one("entity", 40) : "",
    entityId: one("entity_id", 64),
    from: DAY.test(one("from", 10)) ? one("from", 10) : "",
    to: DAY.test(one("to", 10)) ? one("to", 10) : "",
  };
}

/** `ownOnly` is the viewer's own user id when they may see only their own actions. */
export function auditFilter(f: AuditFilters, ownOnly: string | null): Filter<AuditLogDoc> {
  const filter: Filter<AuditLogDoc> = {};
  if (ownOnly) filter.actorId = new ObjectId(ownOnly);
  else if (f.actor) filter.actorId = new ObjectId(f.actor);
  // Prefix match on the action ("store." finds every store action), anchored so the index is not needed for correctness.
  if (f.action) filter.action = f.action.endsWith(".") ? { $regex: `^${f.action.replace(/\./g, "\\.")}` } : f.action;
  if (f.entity) filter.entity = f.entity;
  if (f.entityId) filter.entityId = f.entityId;
  const from = f.from ? localInputToDate(`${f.from}T00:00`) : null;
  const to = f.to ? localInputToDate(`${f.to}T00:00`) : null;
  if (from || to) filter.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lt: new Date(to.getTime() + 86_400_000) } : {}) };
  return filter;
}

export type AuditRow = { id: string; actor: string; actorId: string; action: string; entity: string; entityId: string; before?: Record<string, unknown>; after?: Record<string, unknown>; createdAt: Date };

async function actorNames(db: Db, rows: AuditLogDoc[]): Promise<Map<string, string>> {
  const ids = [...new Map(rows.map((r) => r.actorId).filter((v): v is ObjectId => v instanceof ObjectId).map((i) => [i.toHexString(), i])).values()];
  const users = ids.length ? await col(db, "users").find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray() : [];
  return new Map(users.map((u) => [u._id.toHexString(), u.name]));
}

const actorLabel = (r: AuditLogDoc, names: Map<string, string>) =>
  r.actorId instanceof ObjectId ? (names.get(r.actorId.toHexString()) ?? "Deleted account") : String(r.actorId).startsWith("system:") ? "Command line" : "System";

export async function listAudit(db: Db, filter: Filter<AuditLogDoc>, page: number): Promise<{ rows: AuditRow[]; total: number; pages: number }> {
  const [docs, total] = await Promise.all([
    col(db, "audit_logs").find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * AUDIT_PAGE_SIZE).limit(AUDIT_PAGE_SIZE).toArray(),
    col(db, "audit_logs").countDocuments(filter),
  ]);
  const names = await actorNames(db, docs);
  return {
    rows: docs.map((r) => ({
      id: r._id.toHexString(),
      actor: actorLabel(r, names),
      actorId: r.actorId instanceof ObjectId ? r.actorId.toHexString() : String(r.actorId),
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      ...(r.before ? { before: r.before } : {}),
      ...(r.after ? { after: r.after } : {}),
      createdAt: r.createdAt,
    })),
    total,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
  };
}

/** Staff who appear in the log, for the actor filter (administrators only). */
export async function auditActors(db: Db): Promise<{ value: string; label: string }[]> {
  const ids = (await col(db, "audit_logs").distinct("actorId")).filter((v): v is ObjectId => v instanceof ObjectId).slice(0, 500);
  const users = ids.length ? await col(db, "users").find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray() : [];
  return users.map((u) => ({ value: u._id.toHexString(), label: u.name || "Unnamed account" })).sort((a, b) => a.label.localeCompare(b.label));
}

export async function auditEntities(db: Db, filter: Filter<AuditLogDoc>): Promise<string[]> {
  return ((await col(db, "audit_logs").distinct("entity", filter)) as string[]).sort().slice(0, 100);
}

/**
 * CSV of matching entries (administrators). No personal data: actors are
 * account ids, not names or email addresses (PHASE_8_PLAN §6). Entries never
 * hold passwords, tokens or unpublished coupon codes in the first place.
 */
export async function auditCsv(db: Db, filter: Filter<AuditLogDoc>): Promise<{ text: string; rows: number; truncated: boolean }> {
  const docs = await col(db, "audit_logs").find(filter).sort({ createdAt: -1, _id: -1 }).limit(AUDIT_EXPORT_MAX + 1).toArray();
  const truncated = docs.length > AUDIT_EXPORT_MAX;
  const rows = docs.slice(0, AUDIT_EXPORT_MAX);
  const lines = [csvLine(["created_at", "actor_id", "action", "entity", "entity_id", "before", "after"])];
  for (const r of rows) {
    lines.push(
      csvLine([
        r.createdAt.toISOString(),
        r.actorId instanceof ObjectId ? r.actorId.toHexString() : String(r.actorId),
        r.action,
        r.entity,
        r.entityId,
        r.before ? JSON.stringify(r.before) : "",
        r.after ? JSON.stringify(r.after) : "",
      ]),
    );
  }
  return { text: `\uFEFF${lines.join("\r\n")}\r\n`, rows: rows.length, truncated };
}
