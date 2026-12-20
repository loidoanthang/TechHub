import type {
  ProductSummaryResponse,
  PublicProductDetailResponse,
  RecentlyViewedResponse,
  Product,
} from "@/types/product";
import type {
  ProductDetailData,
  ProductVariant,
  AttributeOptionGroup,
  ProductSpec,
} from "@/types/productDetail";
import { normalizeVariantAttributes } from "@/lib/utils";

// Mirror backend SlugUtils.slugify because PublicProductDetailResponse omits categorySlug.
function toCategorySlug(name?: string | null): string {
  if (!name?.trim()) return "";
  return name
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export interface CreateCardFallbackProductOptions {
  id: string;
  slug?: string;
  title: string;
  price: number;
  vendorName: string;
  vendorSlug?: string;
  isVerifiedVendor: boolean;
  isShopPaused?: boolean;
  imageUrl: string;
  inStock: boolean;
  rating?: number;
  reviewsCount?: number;
  soldCount?: number;
}

export function createCardFallbackProduct(opts: CreateCardFallbackProductOptions): Product {
  return {
    id: opts.id,
    slug: opts.slug,
    title: opts.title,
    price: opts.price,
    vendorName: opts.vendorName,
    vendorSlug: opts.vendorSlug,
    isVerifiedVendor: opts.isVerifiedVendor,
    isShopPaused: opts.isShopPaused ?? false,
    imageUrl: opts.imageUrl,
    rating: opts.rating ?? 0,
    reviewsCount: opts.reviewsCount ?? 0,
    inStock: opts.inStock,
    soldCount: opts.soldCount,
  };
}

export function mapProductSummaryToProduct(summary: ProductSummaryResponse): Product {
  return createCardFallbackProduct({
    id: summary.id,
    slug: summary.slug,
    title: summary.name,
    price: Number(summary.price),
    vendorName: summary.shopName,
    vendorSlug: summary.sellerName,
    isVerifiedVendor: Boolean(summary.shopName),
    isShopPaused: Boolean(summary.isShopPaused),
    imageUrl: summary.coverImageUrl || "",
    inStock: Boolean(summary.inStock),
    soldCount: summary.soldCount,
  });
}

export function mapRecentlyViewedToProduct(item: RecentlyViewedResponse): Product {
  const shopName = item.shopName?.trim() || "";
  return createCardFallbackProduct({
    id: item.productId,
    slug: item.slug,
    title: item.productName,
    price: Number(item.minPrice),
    vendorName: shopName,
    isVerifiedVendor: Boolean(shopName),
    isShopPaused: Boolean(item.isShopPaused),
    imageUrl: item.coverImageUrl || "",
    inStock: Boolean(item.inStock),
  });
}

export function mapPublicDetailToProductDetailData(
  detail: PublicProductDetailResponse
): ProductDetailData {
  const images =
    detail.images && detail.images.length > 0
      ? detail.images
          .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
          .map((img) => img.imageUrl)
      : [];

  const variants: ProductVariant[] = (detail.variants || []).map((v) => {
    const cleanAttrs = normalizeVariantAttributes(v.attributes);
    return {
      id: v.id,
      sku: v.sku,
      name: v.variantName,
      attributes: cleanAttrs,
      price: Number(v.price),
      originalPrice: Number(v.price),
      stock: v.stockQuantity,
      imageUrl: v.imageUrl || images[0],
      status: v.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    };
  });

  // Extract attribute groups from active variants (fallback to all if none active)
  const activeVariantsForGroups = variants.filter((v) => v.status !== "INACTIVE");
  const sourceVariantsForGroups =
    activeVariantsForGroups.length > 0 ? activeVariantsForGroups : variants;

  const groupMap: Record<string, Set<string>> = {};
  sourceVariantsForGroups.forEach((v) => {
    Object.entries(v.attributes).forEach(([k, val]) => {
      if (!groupMap[k]) groupMap[k] = new Set();
      groupMap[k].add(val);
    });
  });

  const groupAttrIdByName = new Map<string, string>();
  (detail.variantGroups || []).forEach((vg) => {
    if (vg.attributeId) {
      groupAttrIdByName.set(vg.name.trim().toLowerCase(), vg.attributeId);
    }
  });

  const attributeGroups: AttributeOptionGroup[] = Object.entries(groupMap).map(
    ([name, valuesSet]) => ({
      name,
      values: Array.from(valuesSet),
      attributeId: groupAttrIdByName.get(name.trim().toLowerCase()) ?? null,
    })
  );

  // Extract specs
  const specs: ProductSpec[] = [];
  if (detail.brandName) {
    specs.push({
      label: "Thương hiệu",
      value: detail.brandName,
      isDynamicAttribute: false,
    });
  }
  if (detail.categoryName) {
    specs.push({
      label: "Danh mục",
      value: detail.categoryName,
      isDynamicAttribute: false,
    });
  }
  if (detail.attributes) {
    Object.entries(detail.attributes).forEach(([k, val]) => {
      specs.push({
        label: k,
        value: String(val),
        isDynamicAttribute: true,
      });
    });
  }

  // Parse description
  const descriptionParagraphs = detail.description
    ? detail.description.split("\n\n").filter(Boolean)
    : ["Thông tin chi tiết sản phẩm đang được cập nhật."];

  return {
    id: detail.id,
    slug: detail.slug,
    title: detail.name,
    brandName: detail.brandName || undefined,
    categoryName: detail.categoryName || "Thiết bị",
    categorySlug: toCategorySlug(detail.categoryName),
    rating: 0,
    reviewsCount: 0,
    soldCount: detail.soldCount ?? 0,
    images,
    variants,
    defaultVariantId: detail.defaultVariantId ?? null,
    minPrice: Number(detail.minPrice || 0),
    attributeGroups,
    specs,
    merchant: {
      id: detail.shopId,
      name: detail.shopName,
      sellerName: detail.sellerName || detail.shopName,
      sellerUserId: detail.sellerUserId ?? undefined,
      avatarUrl: detail.shopAvatarUrl || undefined,
      avatarText: (detail.shopName || "TH").substring(0, 2).toUpperCase(),
      joinedText: "Đối tác TechHub",
      rating: null,
      positiveFeedback: "Nhanh",
      totalProducts: 1,
      verified: !detail.isShopPaused,
      status: detail.isShopPaused ? "PAUSED" : "ACTIVE",
    },
    description: {
      intro: descriptionParagraphs,
      features: [],
      materials: [],
      inTheBox: [],
    },
    reviewStats: {
      average: 0,
      totalReviews: 0,
      breakdown: [
        { star: 5, percentage: 0 },
        { star: 4, percentage: 0 },
        { star: 3, percentage: 0 },
        { star: 2, percentage: 0 },
        { star: 1, percentage: 0 },
      ],
    },
    reviews: [],
    recommendations: [],
  };
}
