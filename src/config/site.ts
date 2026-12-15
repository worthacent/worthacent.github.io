/** Site-wide brand constants (D-029). */
export const SITE = {
  name: "WorthACent",
  tagline: "Every cent counts.",
  description:
    "Coupon codes and deals with their verification history shown on each offer. When an offer has not been verified, we say so.",
  /**
   * Pre-launch: pages are not indexable. Switched on at launch (Phase 12) with
   * owner approval; one place controls it.
   */
  indexable: false,
  /**
   * Canonical origin, approved by the owner on 2026-12-14 (apex, no www; no
   * trailing slash). Canonical tags and JSON-LD are emitted only once
   * `indexable` is switched on at launch (D-053), so nothing is published early.
   */
  url: "https://worthacent.com" as string | undefined,
} as const;
