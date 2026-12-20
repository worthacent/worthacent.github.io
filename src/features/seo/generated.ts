import { HOME_DESCRIPTION, HOME_TITLE } from "@/config/home-meta";
import { audienceTitle, dealsDirectoryTitle } from "@/features/deal-pages/seo";
import { storesDirectoryTitle } from "@/features/directory/seo";
import type { SeoPageKey } from "@/features/content/limits";

/**
 * The titles and descriptions pages generate without SEO settings, shown as
 * the fallback in the SEO editor (Phase 8E, D-081). Descriptions that count
 * live records are described rather than guessed.
 */
export const HOLIDAYS_TITLE = "Holiday Shopping Calendar: US Holidays, Sales Events & Seasons";
export const HOLIDAYS_DESCRIPTION = "US holidays, shopping events and seasons in date order, calculated from each holiday's official rule, with the coupons and deals our team linked to each one.";
export const BLOG_TITLE = "Shopping Guides, Savings Tips and Research";
export const BLOG_INTRO = "Guides, savings tips and research written by the WorthACent team.";
export const RESEARCH_TITLE = "Coupon Research and Savings Data";
export const RESEARCH_INTRO = "Research by the WorthACent team, based on the data and sources each article cites.";

const LIVE = "(Generated from the page's live content, e.g. how many records it lists.)";

export function generatedSeo(key: SeoPageKey): { title: string; description: string } {
  switch (key) {
    case "home":
      return { title: HOME_TITLE, description: HOME_DESCRIPTION };
    case "stores":
      return { title: storesDirectoryTitle(null, null, 1), description: LIVE };
    case "categories":
      return { title: "All Categories: Coupons & Promo Codes by Category", description: LIVE };
    case "deals":
      return { title: dealsDirectoryTitle(null, null, 1), description: LIVE };
    case "holidays":
      return { title: HOLIDAYS_TITLE, description: HOLIDAYS_DESCRIPTION };
    case "student-discounts":
      return { title: audienceTitle("student"), description: LIVE };
    case "military-discounts":
      return { title: audienceTitle("military"), description: LIVE };
    case "blog":
      return { title: BLOG_TITLE, description: BLOG_INTRO };
    case "research":
      return { title: RESEARCH_TITLE, description: RESEARCH_INTRO };
  }
}
