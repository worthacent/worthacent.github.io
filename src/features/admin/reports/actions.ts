"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/features/accounts/form-state";
import { adminAction, auditStaffAction, type AdminContext } from "@/features/admin/guard";
import { rollupDailyStatistics } from "@/features/analytics/rollup";
import { analyticsReady } from "@/lib/auth/readiness";
import { getDbEnv } from "@/lib/env";

/**
 * Runs the daily statistics rollup now (Phase 9, D-082). Administrators only
 * (`settings.manage`). It is idempotent and writes only `daily_statistics`:
 * the same totals the scheduled command writes. It recounts the last
 * BUTTON_DAYS complete days (older days are counted by the command, which
 * backfills every day whose records still exist); measured in TESTING_REPORT.
 */
const BUTTON_DAYS = 7;
const rollup = adminAction({ permission: "settings.manage", name: "stats.rollup" }, async (ctx: AdminContext): Promise<FormState> => {
  if (!(await analyticsReady(ctx.db))) return { status: "error", message: "Daily statistics are not available yet: the database update for them has not been applied." };
  const now = new Date();
  const r = await rollupDailyStatistics(ctx.db, { retentionDays: getDbEnv().CLICK_EVENT_RETENTION_DAYS, now, maxDays: BUTTON_DAYS });
  await auditStaffAction(
    ctx,
    { action: "stats.rollup", entity: "daily_statistics", entityId: r.snapshotDay, after: { rows: r.rows, from: r.days[0] ?? null, to: r.days.at(-1) ?? null } },
    now,
  );
  redirect("/admin/reports/?saved=stats_updated");
});

export async function rollupStatisticsAction(prev: FormState, fd: FormData): Promise<FormState> {
  return rollup(prev, fd);
}
