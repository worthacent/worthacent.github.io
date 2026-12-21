import "server-only";
import { z } from "zod";
import { dateSchema, objectIdSchema } from "@/lib/db/model-helpers";

/**
 * Daily statistics (Phase 9, D-082). Aggregates only: counts per day, never a
 * visitor, a session, an IP address or a user. Raw click rows expire after
 * CLICK_EVENT_RETENTION_DAYS (D-018); these totals are what remains for
 * long-term history (DATABASE_SCHEMA "Retention").
 *
 * Two kinds of metric:
 * - **Counted** metrics are computed from records of one complete day
 *   (clicks). They are recomputed only while every raw row of that day still
 *   exists, so a total is never lowered by retention.
 * - **Snapshot** metrics (live coupons, verified coupons, live deals) are the
 *   state when the rollup ran. They cannot be rebuilt for a past day, so a day
 *   without a snapshot simply has none; nothing is backfilled or estimated.
 */

export const COUNTED_METRICS = [
  "clicks.coupon_reveal",
  "clicks.deal_out",
  "clicks.store_visit",
  // Clicks that went to an approved affiliate link (a click, not a sale).
  "clicks.affiliate",
  // Distinct daily click keys (one per browser per day, D-018). Site-wide only.
  "clicks.distinct_daily",
] as const;
/**
 * The metrics written per store (`storeId` set). All are additive counts of
 * click rows, so two stores' rows for the same day can be added together (store
 * merge). `clicks.distinct_daily` is site-wide only: distinct counts cannot be
 * added.
 */
export const STORE_METRICS = ["clicks.coupon_reveal", "clicks.deal_out", "clicks.store_visit", "clicks.affiliate"] as const satisfies readonly (typeof COUNTED_METRICS)[number][];
export const SNAPSHOT_METRICS = ["coupons.live", "coupons.verified", "deals.live"] as const;
export const DAILY_METRICS = [...COUNTED_METRICS, ...SNAPSHOT_METRICS] as const;
export type DailyMetric = (typeof DAILY_METRICS)[number];

/** A calendar day in the market's display time zone (D-024), "YYYY-MM-DD". */
export const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const dailyStatisticDocSchema = z
  .object({
    _id: objectIdSchema,
    day: z.string().regex(DAY_PATTERN),
    metric: z.enum(DAILY_METRICS),
    /** Absent for site-wide totals. */
    storeId: objectIdSchema.optional(),
    value: z.number().int().min(0),
    computedAt: dateSchema,
  })
  .strict();

export type DailyStatisticDoc = z.infer<typeof dailyStatisticDocSchema>;
