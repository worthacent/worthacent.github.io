import "server-only";
import type { CategoryDoc } from "@/features/categories/model";
import type { CouponDoc } from "@/features/coupons/model";
import type { DealDoc } from "@/features/deals/model";
import type { StoreDoc } from "@/features/stores/model";
import { categoryRefsFor, type CategoryOption } from "./categories";
import { localInput } from "./shared";

/**
 * Stored records → the editors' initial form values (import column names).
 * Money is shown in dollars from integer cents without floating point.
 */
type Values = Record<string, string | string[]>;

export function dollars(minor: number | undefined): string {
  if (minor === undefined) return "";
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
}

const flag = (b: boolean | undefined) => (b ? "true" : "");
const version = (d: Date) => d.toISOString();

function seoValues(seo: StoreDoc["seo"]): Values {
  return { seo_title: seo?.title ?? "", seo_description: seo?.description ?? "", seo_noindex: flag(seo?.noindex) };
}

export function storeValues(doc: StoreDoc, categories: CategoryOption[]): Values {
  return {
    id: doc.publicId,
    updated_at: version(doc.updatedAt),
    name: doc.name,
    slug: doc.slug,
    website_url: doc.websiteUrl,
    status: doc.status,
    aliases: doc.aliases.join("\n"),
    category_slugs: categoryRefsFor(categories, doc.categoryIds),
    description: doc.description ?? "",
    featured_on_home: flag(doc.featuredOnHome),
    featured_order: doc.featuredOrder === undefined ? "" : String(doc.featuredOrder),
    logo_url: doc.logoUrl ?? "",
    ...seoValues(doc.seo),
  };
}

export function categoryValues(doc: CategoryDoc): Values {
  return {
    id: doc._id.toHexString(),
    updated_at: version(doc.updatedAt),
    name: doc.name,
    slug: doc.slug,
    parent: doc.parentId?.toHexString() ?? "",
    order: String(doc.order),
    status: doc.status,
    description: doc.description ?? "",
    icon: doc.icon ?? "",
    ...seoValues(doc.seo),
  };
}

export function couponValues(doc: CouponDoc, storeSlug: string): Values {
  return {
    id: doc.offerId,
    updated_at: version(doc.updatedAt),
    store_slug: storeSlug,
    title: doc.title,
    offer_type: doc.offerType,
    code: doc.code ?? "",
    discount_percent: doc.discount?.unit === "percent" ? String(doc.discount.value) : "",
    discount_amount: doc.discount?.unit === "amount" ? dollars(doc.discount.amountMinor) : "",
    min_spend: dollars(doc.minSpend?.amountMinor),
    description: doc.description ?? "",
    restrictions: doc.restrictions ?? "",
    eligibility: doc.eligibility ?? "",
    products: doc.products ?? "",
    applies_to: doc.appliesTo,
    stacking: doc.stacking,
    destination_url: doc.destinationUrl ?? "",
    starts_at: localInput(doc.startsAt),
    expires_at: localInput(doc.expiresAt),
    status: doc.status,
    featured: flag(doc.featured),
    staff_pick: flag(doc.staffPick),
    occasions: doc.occasions ?? [],
    audiences: doc.audiences ?? [],
  };
}

export function dealValues(doc: DealDoc, storeSlug: string, categories: CategoryOption[]): Values {
  const image = doc.images[0];
  return {
    id: doc.publicId,
    updated_at: version(doc.updatedAt),
    store_slug: storeSlug,
    slug: doc.slug,
    title: doc.title,
    product_name: doc.productName,
    destination_url: doc.destinationUrl,
    price_original: dollars(doc.price?.originalMinor),
    price_sale: dollars(doc.price?.saleMinor),
    description: doc.description ?? "",
    reasons: doc.reasons ?? "",
    // A URL image is edited here; a media-library image (D-080) is chosen in the picker and keeps its description.
    image_url: image?.url ?? "",
    image_alt: image?.alt ?? "",
    labels: doc.labels,
    category_slugs: categoryRefsFor(categories, doc.categoryIds),
    starts_at: localInput(doc.startsAt),
    expires_at: localInput(doc.expiresAt),
    status: doc.status,
    featured: flag(doc.featured),
    occasions: doc.occasions ?? [],
    audiences: doc.audiences ?? [],
  };
}
