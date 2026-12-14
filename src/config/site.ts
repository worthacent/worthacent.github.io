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
} as const;
