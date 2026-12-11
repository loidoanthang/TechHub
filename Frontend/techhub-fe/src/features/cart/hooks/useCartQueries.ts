import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { cartApi } from "../api/cartApi";
import type {
  AddToCartRequest,
  UpdateCartItemRequest,
  CartPreviewRequest,
} from "@/types/cart";
import { useAuth } from "@/features/auth/hooks/useAuth";

export const CART_KEYS = {
  cart: ["cart"] as const,
  count: ["cart", "count"] as const,
  recent: ["cart", "recent"] as const,
};

function useInvalidateCartQueries() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: CART_KEYS.cart });
    queryClient.invalidateQueries({ queryKey: CART_KEYS.count });
    queryClient.invalidateQueries({ queryKey: CART_KEYS.recent });
  };
}

export function useCartQuery() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: CART_KEYS.cart,
    queryFn: async () => {
      const res = await cartApi.getCart();
      return res.data;
    },
    enabled: isAuthenticated,
  });
}

export function useCartCountQuery() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: CART_KEYS.count,
    queryFn: async () => {
      const res = await cartApi.getCartCount();
      return res.data;
    },
    enabled: isAuthenticated,
  });
}

export function useRecentCartQuery() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: CART_KEYS.recent,
    queryFn: async () => {
      const res = await cartApi.getRecent();
      return res.data;
    },
    enabled: isAuthenticated,
    staleTime: 1000 * 30,
  });
}

export function useAddToCartMutation() {
  const invalidateCartQueries = useInvalidateCartQueries();
  return useMutation({
    mutationFn: (data: AddToCartRequest) => cartApi.addToCart(data),
    onSuccess: () => {
      invalidateCartQueries();
    },
  });
}

export function useUpdateCartItemMutation() {
  const invalidateCartQueries = useInvalidateCartQueries();
  return useMutation({
    mutationFn: ({
      itemId,
      data,
    }: {
      itemId: string;
      data: UpdateCartItemRequest;
    }) => cartApi.updateCartItem(itemId, data),
    onSuccess: () => {
      invalidateCartQueries();
    },
  });
}

export function useDeleteCartItemMutation() {
  const invalidateCartQueries = useInvalidateCartQueries();
  return useMutation({
    mutationFn: (itemId: string) => cartApi.deleteCartItem(itemId),
    onSuccess: () => {
      invalidateCartQueries();
    },
  });
}

export function useDeleteCartItemsMutation() {
  const invalidateCartQueries = useInvalidateCartQueries();
  return useMutation({
    mutationFn: (cartItemIds: string[]) => cartApi.deleteCartItems(cartItemIds),
    onSuccess: () => {
      invalidateCartQueries();
    },
  });
}

export function usePreviewCartMutation() {
  return useMutation({
    mutationFn: (data: CartPreviewRequest) => cartApi.previewCart(data),
  });
}
