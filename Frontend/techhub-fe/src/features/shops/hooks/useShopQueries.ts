import { useQuery } from "@tanstack/react-query";
import { shopApi, type ShopProductsQueryParams } from "../api/shopApi";

export const SHOP_KEYS = {
  all: ["shops"] as const,
  detail: (sellerName: string) => ["shops", "detail", sellerName] as const,
  vouchers: (sellerName: string, orderAmount?: number) =>
    ["shops", "vouchers", sellerName, orderAmount ?? null] as const,
  products: (shopId?: string, shopName?: string, params?: ShopProductsQueryParams) =>
    ["shops", "products", shopId, shopName, params] as const,
};

export function useShopProfileQuery(sellerName: string) {
  return useQuery({
    queryKey: SHOP_KEYS.detail(sellerName),
    queryFn: async () => {
      const res = await shopApi.getPublicShopProfile(sellerName);
      return res.data;
    },
    enabled: Boolean(sellerName),
    staleTime: 60 * 1000,
  });
}

export function useShopVouchersQuery(sellerName: string, orderAmount?: number) {
  return useQuery({
    queryKey: SHOP_KEYS.vouchers(sellerName, orderAmount),
    queryFn: async () => {
      const res = await shopApi.getShopVouchers(sellerName, orderAmount);
      return res.data;
    },
    enabled: Boolean(sellerName),
    staleTime: 60 * 1000,
  });
}

export function useShopProductsQuery(
  shopId?: string,
  shopName?: string,
  params?: ShopProductsQueryParams
) {
  const normalizedParams: ShopProductsQueryParams = {
    keyword: params?.keyword,
    sortBy: params?.sortBy ?? "newest",
    page: params?.page ?? 0,
    size: params?.size ?? 24,
  };

  return useQuery({
    queryKey: SHOP_KEYS.products(shopId, shopName, normalizedParams),
    queryFn: async () => {
      const res = await shopApi.getShopProducts({
        ...normalizedParams,
        shopId,
      });
      return (
        res.data ?? {
          content: [],
          pageNumber: normalizedParams.page ?? 0,
          pageSize: normalizedParams.size ?? 24,
          totalElements: 0,
          totalPages: 0,
          last: true,
        }
      );
    },
    enabled: Boolean(shopId),
    staleTime: 60 * 1000,
  });
}
