import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { productApi, type GetProductsParams } from "../api/productApi";
import type { CategoryProductsParams } from "@/types/category";

export const PRODUCT_KEYS = {
  products: (params?: GetProductsParams) => ["products", params] as const,
  productDetail: (slug: string) => ["products", "detail", slug] as const,
  similarProducts: (id: string) => ["products", id, "similar"] as const,
  topSelling: (limit?: number) => ["products", "top-selling", limit] as const,
  recentlyViewed: () => ["products", "recently-viewed"] as const,
  categories: (params?: { page?: number; size?: number }) =>
    ["categories", params] as const,
  categoriesPage: (params?: { page?: number; size?: number }) =>
    ["categories", "page", params] as const,
  categoryProducts: (slug: string, params?: CategoryProductsParams) =>
    ["categories", "slug", slug, params] as const,
  categoryAttributes: (id: string, filterableOnly?: boolean) =>
    ["categories", id, "attributes", { filterableOnly }] as const,
};

export function useProductsQuery(
  params?: GetProductsParams,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: PRODUCT_KEYS.products(params),
    queryFn: async () => {
      const res = await productApi.getProducts(params);
      return res.data;
    },
    enabled: options?.enabled ?? true,
  });
}

export function useProductDetailQuery(slug: string) {
  return useQuery({
    queryKey: PRODUCT_KEYS.productDetail(slug),
    queryFn: async () => {
      const res = await productApi.getProductBySlug(slug);
      return res.data;
    },
    enabled: !!slug,
  });
}

export function useCategoriesQuery(params?: {
  page?: number;
  size?: number;
}) {
  return useQuery({
    queryKey: PRODUCT_KEYS.categories(params),
    queryFn: async () => {
      const res = await productApi.getCategories(params);
      return res.data?.content ?? [];
    },
  });
}

export function useCategoriesPageQuery(params?: {
  page?: number;
  size?: number;
}) {
  return useQuery({
    queryKey: PRODUCT_KEYS.categoriesPage(params),
    queryFn: async () => {
      const res = await productApi.getCategories(params);
      return res.data;
    },
  });
}

export function useCategoryProductsQuery(
  slug: string,
  params?: CategoryProductsParams
) {
  return useQuery({
    queryKey: PRODUCT_KEYS.categoryProducts(slug, params),
    queryFn: async () => {
      const res = await productApi.getCategoryProductsBySlug(slug, params);
      return res.data;
    },
    enabled: !!slug,
  });
}

export function useCategoryAttributesQuery(
  id: string,
  filterableOnly?: boolean
) {
  return useQuery({
    queryKey: PRODUCT_KEYS.categoryAttributes(id, filterableOnly),
    queryFn: async () => {
      const res = await productApi.getCategoryAttributes(id, filterableOnly);
      return res.data;
    },
    enabled: !!id,
  });
}

export function useSimilarProductsQuery(id: string) {
  return useQuery({
    queryKey: PRODUCT_KEYS.similarProducts(id),
    queryFn: async () => {
      const res = await productApi.getSimilarProducts(id);
      return res.data;
    },
    enabled: !!id,
  });
}

export function useTopSellingProductsQuery(limit = 12) {
  return useQuery({
    queryKey: PRODUCT_KEYS.topSelling(limit),
    queryFn: async () => {
      const res = await productApi.getTopSellingProducts(limit);
      return res.data ?? [];
    },
  });
}

export function useRecentlyViewedProductsQuery(enabled = true) {
  return useQuery({
    queryKey: PRODUCT_KEYS.recentlyViewed(),
    queryFn: async () => {
      const res = await productApi.getRecentlyViewed();
      return res.data;
    },
    enabled,
  });
}

export function useRecordProductViewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (productId: string) => productApi.recordProductView(productId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PRODUCT_KEYS.recentlyViewed() });
    },
  });
}


