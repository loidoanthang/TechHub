import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/constants";
import type { ApiResponse, PageResponse } from "@/types/api";
import type {
  ProductSummaryResponse,
  PublicProductDetailResponse,
  RecentlyViewedResponse,
} from "@/types/product";
import type {
  CategorySummaryResponse,
  CategoryAttributeResponse,
  CategoryProductsParams,
} from "@/types/category";

export interface GetProductsParams {
  keyword?: string;
  categoryId?: string;
  brandName?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sortBy?: string;
  page?: number;
  size?: number;
}

export const productApi = {
  getProducts: (
    params?: GetProductsParams
  ): Promise<ApiResponse<PageResponse<ProductSummaryResponse>>> => {
    return apiClient.get(API_ENDPOINTS.PRODUCTS.BASE, { params });
  },

  getProductBySlug: (
    slug: string
  ): Promise<ApiResponse<PublicProductDetailResponse>> => {
    return apiClient.get(API_ENDPOINTS.PRODUCTS.BY_SLUG(slug));
  },

  getCategories: (params?: {
    page?: number;
    size?: number;
  }): Promise<ApiResponse<PageResponse<CategorySummaryResponse>>> => {
    return apiClient.get(API_ENDPOINTS.CATEGORIES.BASE, {
      params: { page: params?.page ?? 0, size: params?.size ?? 10 },
    });
  },

  getCategoryProductsBySlug: (
    slug: string,
    params?: CategoryProductsParams
  ): Promise<ApiResponse<PageResponse<ProductSummaryResponse>>> => {
    const searchParams = new URLSearchParams();
    if (params?.brandName) searchParams.set("brandName", params.brandName);
    if (params?.minPrice !== undefined) searchParams.set("minPrice", String(params.minPrice));
    if (params?.maxPrice !== undefined) searchParams.set("maxPrice", String(params.maxPrice));
    if (params?.specs?.length) {
      params.specs.forEach((spec) => searchParams.append("specs", spec));
    }
    if (params?.sortBy) searchParams.set("sortBy", params.sortBy);
    if (params?.page !== undefined) searchParams.set("page", String(params.page));
    if (params?.size !== undefined) searchParams.set("size", String(params.size));

    const queryString = searchParams.toString();
    const url = queryString
      ? `${API_ENDPOINTS.CATEGORIES.BY_SLUG(slug)}?${queryString}`
      : API_ENDPOINTS.CATEGORIES.BY_SLUG(slug);

    return apiClient.get(url);
  },

  getCategoryAttributes: (
    id: string,
    filterableOnly?: boolean
  ): Promise<ApiResponse<CategoryAttributeResponse[]>> => {
    return apiClient.get(API_ENDPOINTS.CATEGORIES.ATTRIBUTES(id), {
      params: filterableOnly !== undefined ? { filterableOnly } : undefined,
    });
  },

  getShopInfo: (sellerName: string): Promise<ApiResponse<unknown>> => {
    return apiClient.get(API_ENDPOINTS.SHOPS.DETAIL(sellerName));
  },

  getShopVouchers: (
    sellerName: string,
    orderAmount?: number
  ): Promise<ApiResponse<unknown>> => {
    return apiClient.get(API_ENDPOINTS.SHOPS.VOUCHERS(sellerName), {
      params: { orderAmount },
    });
  },

  getPlatformVouchers: (params?: {
    orderAmount?: number;
    shippingFee?: number;
    appliesTo?: string;
  }): Promise<ApiResponse<unknown>> => {
    return apiClient.get(API_ENDPOINTS.VOUCHERS.PLATFORM, { params });
  },

  recordProductView: (id: string): Promise<ApiResponse<void>> => {
    return apiClient.post(API_ENDPOINTS.PRODUCTS.RECORD_VIEW(id));
  },

  getRecentlyViewed: (): Promise<ApiResponse<RecentlyViewedResponse[]>> => {
    return apiClient.get(API_ENDPOINTS.PRODUCTS.RECENTLY_VIEWED);
  },

  getSimilarProducts: (
    id: string
  ): Promise<ApiResponse<ProductSummaryResponse[]>> => {
    return apiClient.get(API_ENDPOINTS.PRODUCTS.SIMILAR(id));
  },

  getTopSellingProducts: (
    limit = 12
  ): Promise<ApiResponse<ProductSummaryResponse[]>> => {
    return apiClient.get(API_ENDPOINTS.PRODUCTS.TOP_SELLING, {
      params: { limit },
    });
  },
};
