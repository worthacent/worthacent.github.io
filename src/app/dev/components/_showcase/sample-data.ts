import type { NavPreview } from "@/components/layout/types";

/**
 * SAMPLE DATA FOR THE DEVELOPMENT SHOWCASE ONLY (D-032).
 * Clearly labelled placeholders, never written to any database and never
 * rendered in production. Domains use the reserved ".example" TLD.
 */
const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];

function sampleStores() {
  const stores: NavPreview["stores"] = [];
  for (const l of LETTERS) {
    const count = l === "q" || l === "x" ? 0 : l === "a" ? 14 : 4; // "q" and "x" show the empty state
    for (let n = 1; n <= count; n++) {
      const slug = `${l}-sample-store-${n}`;
      stores.push({ name: `${l.toUpperCase()}-Sample Store ${n}`, slug, domain: `${slug}.example` });
    }
  }
  for (let n = 1; n <= 3; n++) stores.push({ name: `${n}-Sample Store`, slug: `${n}-sample-store`, domain: null });
  return stores;
}

export const SAMPLE_PREVIEW: NavPreview = {
  stores: sampleStores(),
  categories: Array.from({ length: 8 }, (_, i) => ({
    name: `Sample Category ${i + 1}`,
    slug: `sample-category-${i + 1}`,
    children: Array.from({ length: i % 3 === 0 ? 6 : i % 3 }, (_, j) => ({
      name: `Sample Subcategory ${i + 1}.${j + 1}`,
      slug: `sample-subcategory-${i + 1}-${j + 1}`,
    })),
  })),
  holidays: Array.from({ length: 6 }, (_, i) => ({ name: `Sample Event ${i + 1}`, slug: `sample-event-${i + 1}` })),
};

export const SAMPLE_PREVIEW_SIGNED_IN: NavPreview = { ...SAMPLE_PREVIEW, user: { displayName: "Sample User With A Long Display Name" } };
