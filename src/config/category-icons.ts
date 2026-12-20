/**
 * The fixed list of category icons staff can choose from (PHASE_8_PLAN §4.3):
 * keys of icons that ship with the design system's icon set (lucide-react),
 * never uploads. Client-safe. The stored value is the key; an unknown key is
 * refused by the admin form. components/admin/category-icon.tsx renders them.
 */
export const CATEGORY_ICONS = {
  "shopping-bag": "Shopping bag",
  shirt: "Clothing",
  gem: "Jewelry",
  sparkles: "Beauty",
  "heart-pulse": "Health",
  laptop: "Computers",
  smartphone: "Phones",
  tv: "TV and electronics",
  "gamepad-2": "Games",
  house: "Home",
  sofa: "Furniture",
  flower: "Garden",
  wrench: "Tools",
  utensils: "Food",
  dumbbell: "Sports",
  plane: "Travel",
  car: "Auto",
  baby: "Baby",
  "paw-print": "Pets",
  "book-open": "Books",
  music: "Music",
  gift: "Gifts",
  briefcase: "Office",
  "graduation-cap": "Education",
} as const;

export type CategoryIconKey = keyof typeof CATEGORY_ICONS;

export function isCategoryIcon(value: string): value is CategoryIconKey {
  return Object.hasOwn(CATEGORY_ICONS, value);
}
