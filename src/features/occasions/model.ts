/**
 * Occasions and audiences that an offer can be linked to (Phase 6, D-068).
 * Client-safe. Both are optional, staff-set links on coupons and deals:
 * - occasions: the slug of a holiday or shopping event from the calculated
 *   calendar (features/holidays/calendar.ts). It says only that staff linked
 *   the offer to that occasion; it never implies a holiday sale.
 * - audiences: who the offer is FOR (student, military). An offer is listed on
 *   a special discount page only when staff set the audience; it is never
 *   inferred from free text such as `eligibility`.
 */
import { SHOPPING_DATE_DEFS } from "@/features/holidays/calendar";

export const OCCASION_SLUGS = SHOPPING_DATE_DEFS.map((d) => d.slug) as readonly string[];
export const MAX_OCCASIONS = 10;

export const AUDIENCES = ["student", "military"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const AUDIENCE_PAGES: Record<Audience, { label: string; heading: string; who: string }> = {
  student: { label: "Student discounts", heading: "Student discounts", who: "students" },
  military: { label: "Military discounts", heading: "Military discounts", who: "military members and veterans" },
};

export function isOccasionSlug(value: string): boolean {
  return OCCASION_SLUGS.includes(value);
}
