"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  checkoutSchema,
  type CheckoutFormValues,
} from "@/features/cart/schemas/checkoutSchema";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ProductThumbnail } from "@/components/shared";
import {
  Store,
  Plus,
  MapPin,
  Truck,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  Loader2,
  AlertCircle,
  AlertTriangle,
  PlusCircle,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useCart } from "@/features/cart/context/CartContext";
import {
  loadSelectedCartItemIds,
  clearSelectedCartItemIds,
  loadSelectedCartVouchers,
  clearSelectedCartVouchers,
} from "@/features/cart/utils/cartSelectionStorage";
import { useAddressesQuery } from "@/features/account/hooks/useAccountQueries";
import { usePlatformVouchersQuery } from "@/features/checkout/hooks/useVouchers";
import { useCheckoutPreview } from "@/features/checkout/hooks/useCheckoutPreview";
import {
  UnifiedVoucherSection,
  type ShopVoucherGroup,
} from "@/features/checkout/components/UnifiedVoucherSection";
import { shopApi } from "@/features/shops/api/shopApi";
import { SHOP_KEYS } from "@/features/shops/hooks/useShopQueries";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { ORDER_KEYS } from "@/features/orders/hooks/useOrderQueries";
import { checkoutApi } from "@/features/checkout/api/checkoutApi";
import {
  usePaymentInfosQuery,
  useInitiateTokenLinkMutation,
} from "@/features/account/hooks/usePaymentInfoQueries";
import { ROUTES } from "@/lib/constants";
import { isSafeExternalRedirectUrl } from "@/lib/security";
import { isValidUuid as isUuid } from "@/lib/utils";
import { isApiError, isBuyerSuspendedError, getApiErrorMessage } from "@/lib/api/error";
import { toast } from "@/lib/toast";
import type { PaymentMethod } from "@/types/enums";
import type { PlaceOrderResponse, ShopOrderRequest } from "@/types/checkout";
import type { CartPlatformVoucherResponse } from "@/types/voucher";
import type { CartShopVoucherResponse } from "@/features/shops/types/shop";

export function CheckoutView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const buyNowItemId = searchParams.get("buyNow");
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const isBuyerSuspended = user?.status === "SUSPENDED";
  const {
    items,
    totalCount,
    isLoading: isLoadingCart,
    isFetching: isFetchingCart,
    isFetched: isCartFetched,
    refetchCart,
  } = useCart();
  const { data: addresses = [], isLoading: isLoadingAddresses } = useAddressesQuery();

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasInitializedSelection, setHasInitializedSelection] = useState(false);

  const {
    handleSubmit: handleCheckoutSubmit,
    setValue,
    watch,
    formState: { errors: formErrors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      addressId: "",
      paymentMethod: "vnpay",
      selectedCardId: null,
    },
  });

  const selectedAddressId = watch("addressId");
  const paymentMethod = watch("paymentMethod");
  const selectedCardId = watch("selectedCardId") ?? null;

  const setSelectedAddressId = (id: string) =>
    setValue("addressId", id, { shouldValidate: true });
  const setPaymentMethod = (method: "vnpay" | "cod" | "token") =>
    setValue("paymentMethod", method, { shouldValidate: true });
  const setSelectedCardId = (id: string | null) =>
    setValue("selectedCardId", id, { shouldValidate: true });

  // Voucher state
  const [selectedPlatformVouchers, setSelectedPlatformVouchers] = useState<
    CartPlatformVoucherResponse[]
  >([]);
  // Shop vouchers are keyed by shop id; each shop can apply one product and one shipping voucher.
  const [selectedShopVouchers, setSelectedShopVouchers] = useState<
    Record<string, CartShopVoucherResponse[]>
  >({});

  // Payment state & Linked Cards
  const { data: savedCards = [], isLoading: isLoadingCards } = usePaymentInfosQuery();
  const initiateTokenMutation = useInitiateTokenLinkMutation();

  // Auto select default card if available
  useEffect(() => {
    if (savedCards.length > 0 && !selectedCardId) {
      const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0];
      if (defaultCard) {
        setSelectedCardId(defaultCard.id);
      }
    }
  }, [savedCards, selectedCardId]);

  // Submission state
  const idempotencyKeyRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<PlaceOrderResponse | null>(null);
  const [isPlaced, setIsPlaced] = useState(false);

  const [hasHydratedCartVouchers, setHasHydratedCartVouchers] = useState(false);
  const handledInvalidBuyNowRef = useRef<{ id: string; at: number } | null>(null);
  const hasRedirectedBuyNowRef = useRef(false);

  const resetCheckoutState = useCallback(() => {
    idempotencyKeyRef.current = null;
    isSubmittingRef.current = false;
    hasRedirectedBuyNowRef.current = false;
    setIsSubmitting(false);
    setSubmitError(null);
    setConfirmedOrder(null);
    setIsPlaced(false);
    setSelectedIds([]);
    setHasInitializedSelection(false);
    setSelectedPlatformVouchers([]);
    setSelectedShopVouchers({});
    setHasHydratedCartVouchers(false);
  }, []);

  // Reset ephemeral state when Next.js Cache Components hides this route via <Activity>
  // or when navigating between different buyNow targets.
  useLayoutEffect(() => {
    return () => {
      resetCheckoutState();
    };
  }, [buyNowItemId, resetCheckoutState]);

  useEffect(() => {
    if (isPlaced) {
      window.scrollTo(0, 0);
    }
  }, [isPlaced]);

  // Auto select default address
  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
      if (defaultAddr) {
        setSelectedAddressId(defaultAddr.id);
      }
    }
  }, [addresses, selectedAddressId]);

  const availableIds = useMemo(
    () =>
      new Set(
        items
          .filter(
            (item) =>
              !item.isOutOfStock &&
              item.isAvailable !== false &&
              (item.stockQuantity === undefined || item.quantity <= item.stockQuantity)
          )
          .map((item) => item.id)
      ),
    [items]
  );

  // Initialize selected items from buyNow query param or /cart sessionStorage.
  // Buy Now never overwrites or clears /cart sessionStorage state.
  useEffect(() => {
    if (hasInitializedSelection || isPlaced) return;

    if (buyNowItemId) {
      if (availableIds.has(buyNowItemId)) {
        handledInvalidBuyNowRef.current = null;
        hasRedirectedBuyNowRef.current = false;
        setSelectedIds([buyNowItemId]);
        setHasInitializedSelection(true);
        return;
      }
      if (isAuthLoading) {
        return;
      }
      if (!isAuthenticated) {
        if (!hasRedirectedBuyNowRef.current) {
          hasRedirectedBuyNowRef.current = true;
          const returnUrl = `${ROUTES.CHECKOUT}?buyNow=${encodeURIComponent(buyNowItemId)}`;
          router.replace(`${ROUTES.LOGIN}?returnUrl=${encodeURIComponent(returnUrl)}`);
        }
        return;
      }
      if (isLoadingCart || isFetchingCart || !isCartFetched) {
        return;
      }
      if (hasRedirectedBuyNowRef.current) {
        return;
      }
      hasRedirectedBuyNowRef.current = true;
      const now = Date.now();
      const last = handledInvalidBuyNowRef.current;
      // Suppress repeat toast across React Strict Mode double-mount while still redirecting on real re-entry.
      if (!last || last.id !== buyNowItemId || now - last.at > 1500) {
        handledInvalidBuyNowRef.current = { id: buyNowItemId, at: now };
        toast.error("Sản phẩm mua ngay không còn khả dụng. Vui lòng kiểm tra lại giỏ hàng.");
      }
      router.replace(ROUTES.CART);
      return;
    }

    handledInvalidBuyNowRef.current = null;
    hasRedirectedBuyNowRef.current = false;
    if (items.length === 0) return;

    const savedIds = loadSelectedCartItemIds();
    const validSaved = savedIds.filter((id) => availableIds.has(id));
    if (validSaved.length === 0) {
      router.replace(ROUTES.CART);
      return;
    }
    setSelectedIds(validSaved);
    setHasInitializedSelection(true);
  }, [
    items.length,
    availableIds,
    hasInitializedSelection,
    isPlaced,
    buyNowItemId,
    isAuthLoading,
    isAuthenticated,
    isLoadingCart,
    isFetchingCart,
    isCartFetched,
    router,
  ]);

  // Sync selectedIds when cart items change to avoid stale IDs
  useEffect(() => {
    if (!hasInitializedSelection || isPlaced) return;
    const next = selectedIds.filter((id) => availableIds.has(id));
    if (next.length === 0) {
      if (!buyNowItemId) {
        clearSelectedCartItemIds();
      }
      router.replace(ROUTES.CART);
      return;
    }
    if (next.length !== selectedIds.length) {
      setSelectedIds(next);
    }
  }, [availableIds, selectedIds, hasInitializedSelection, isPlaced, buyNowItemId, router]);

  const formatPrice = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(val);
  };

  const selectableItems = items.filter(
    (item) =>
      !item.isOutOfStock &&
      item.isAvailable !== false &&
      (item.stockQuantity === undefined || item.quantity <= item.stockQuantity)
  );
  const isAllSelected =
    selectableItems.length > 0 && selectedIds.length === selectableItems.length;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableItems.map((i) => i.id));
    }
  };

  const toggleSelectItem = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const selectedItems = items.filter((item) => selectedIds.includes(item.id));
  const selectedSubtotal = selectedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  // Selected shops with their subtotal (used for shop voucher eligibility and display).
  const selectedShopInfo = useMemo(() => {
    const map = new Map<string, { shopName: string; subtotal: number }>();
    items.forEach((item) => {
      if (!selectedIds.includes(item.id)) return;
      if (!item.storeId || !isUuid(item.storeId)) return;
      const entry =
        map.get(item.storeId) ??
        { shopName: item.storeName || "Gian hàng TechHub", subtotal: 0 };
      entry.subtotal += item.price * item.quantity;
      map.set(item.storeId, entry);
    });
    return map;
  }, [items, selectedIds]);

  const activeShopIds = useMemo(
    () => Array.from(selectedShopInfo.keys()),
    [selectedShopInfo]
  );
  const activeShopIdsKey = activeShopIds.join(",");

  const selectedShopVoucherIds = useMemo(
    () =>
      Object.values(selectedShopVouchers)
        .flat()
        .map((voucher) => voucher.id),
    [selectedShopVouchers]
  );

  // Drop shop vouchers when their shop is no longer part of the selection.
  useEffect(() => {
    const activeShopIdSet = new Set(activeShopIdsKey ? activeShopIdsKey.split(",") : []);
    setSelectedShopVouchers((prev) => {
      const entries = Object.entries(prev);
      const next: Record<string, CartShopVoucherResponse[]> = {};
      let changed = false;
      entries.forEach(([shopId, vouchers]) => {
        if (activeShopIdSet.has(shopId)) {
          next[shopId] = vouchers;
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [activeShopIdsKey]);

  const platformProductVoucher =
    selectedPlatformVouchers.find((voucher) => voucher.appliesTo === "PRODUCT") ?? null;
  const platformShippingVoucher =
    selectedPlatformVouchers.find((voucher) => voucher.appliesTo === "SHIPPING_FEE") ?? null;
  const validCartItemIds = selectedItems.map((i) => i.id).filter(isUuid);
  const validCartItemIdsKey = validCartItemIds.join(",");
  const selectedShopVoucherIdsKey = selectedShopVoucherIds.join(",");

  // Reset idempotency key when order configuration changes so a modified checkout gets a new key.
  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [
    selectedAddressId,
    paymentMethod,
    selectedCardId,
    validCartItemIdsKey,
    selectedShopVoucherIdsKey,
    platformProductVoucher?.id,
    platformShippingVoucher?.id,
  ]);

  // Group items by storeId for selected items only
  const selectedGroupedStores = selectedItems.reduce<Record<string, typeof selectedItems>>((acc, item) => {
    const storeKey = item.storeId || item.storeName || "unknown-shop";
    if (!acc[storeKey]) acc[storeKey] = [];
    acc[storeKey].push(item);
    return acc;
  }, {});

  // Group all items by store for cart items list
  const groupedStores = items.reduce<Record<string, typeof items>>((acc, item) => {
    const store = item.storeName || "TechHub Verified Store";
    if (!acc[store]) acc[store] = [];
    acc[store].push(item);
    return acc;
  }, {});

  // Dynamic preview calculation from Backend API (BR-17)
  const previewParams = useMemo(() => ({
    selectedCartItemIds: validCartItemIds,
    addressId: selectedAddressId && isUuid(selectedAddressId) ? selectedAddressId : undefined,
    platformVoucherId: platformProductVoucher?.id,
    platformShippingVoucherId: platformShippingVoucher?.id,
    shopVoucherIds: selectedShopVoucherIds,
  }), [
    validCartItemIds,
    selectedAddressId,
    platformProductVoucher?.id,
    platformShippingVoucher?.id,
    selectedShopVoucherIds,
  ]);

  const { data: previewData, isLoading: isLoadingPreview } = useCheckoutPreview(
    previewParams,
    validCartItemIds.length > 0
  );

  // Multi-shop shipping fallback (30.000₫ per shop)
  const selectedShopsCount = Object.keys(selectedGroupedStores).length || 1;
  const fallbackShippingFee = selectedItems.length > 0 ? selectedShopsCount * 30000 : 0;

  // Authoritative totals from backend preview; fall back to local estimate when preview is unavailable
  const totalProductAmount = previewData?.totalProductAmount ?? selectedSubtotal;
  const totalShippingFee = previewData?.totalShippingFee ?? fallbackShippingFee;
  const finalShippingFee = previewData?.finalShippingFee ?? totalShippingFee;
  const shippingDiscount = Math.max(0, totalShippingFee - finalShippingFee);
  const totalSavedAmount =
    previewData?.totalSavedAmount ??
    (previewData?.totalShopDiscountAmount ?? 0) +
      (previewData?.totalPlatformDiscountAmount ?? 0);
  const productDiscount = Math.max(0, totalSavedAmount - shippingDiscount);
  const totalSelectedItems =
    previewData?.totalSelectedItems ?? selectedItems.length;

  const estimatedShopProductDiscount = useMemo(
    () =>
      Object.values(selectedShopVouchers)
        .flat()
        .filter((v) => v.appliesTo === "PRODUCT")
        .reduce((sum, v) => sum + (v.estimatedDiscount ?? 0), 0),
    [selectedShopVouchers]
  );

  const platformOrderAmount = Math.max(
    0,
    totalProductAmount - estimatedShopProductDiscount
  );

  // Query platform vouchers from Backend using post-shop-voucher subtotal
  const { data: platformVouchers = [], isLoading: isPlatformVouchersLoading } = usePlatformVouchersQuery({
    orderAmount: platformOrderAmount,
    shippingFee: totalShippingFee,
  });

  // Query each selected shop's vouchers using the same cache shape as CartView.
  const shopVoucherQueries = useQueries({
    queries: activeShopIds.map((shopId) => {
      const orderAmount = selectedShopInfo.get(shopId)?.subtotal ?? 0;
      return {
        queryKey: SHOP_KEYS.vouchers(shopId, orderAmount),
        queryFn: () => shopApi.getShopVouchers(shopId, orderAmount),
        enabled: selectedIds.length > 0 && orderAmount > 0,
        select: (res: { data?: CartShopVoucherResponse[] } | CartShopVoucherResponse[]) =>
          Array.isArray(res) ? res : (res?.data ?? []),
        staleTime: 60 * 1000,
      };
    }),
  });

  const shopVoucherGroups: ShopVoucherGroup[] = activeShopIds.map((shopId, index) => {
    const info = selectedShopInfo.get(shopId);
    const rawVouchers = shopVoucherQueries[index]?.data;
    return {
      shopId,
      shopName: info?.shopName ?? "Gian hàng TechHub",
      orderAmount: info?.subtotal ?? 0,
      vouchers: Array.isArray(rawVouchers) ? rawVouchers : [],
    };
  });

  // Hydrate vouchers pre-selected in /cart once voucher lists finish loading.
  useEffect(() => {
    if (hasHydratedCartVouchers || buyNowItemId) return;
    const saved = loadSelectedCartVouchers();
    if (!saved) {
      setHasHydratedCartVouchers(true);
      return;
    }

    const hasPlatformNeed = saved.platformVoucherIds.length > 0;
    const hasShopNeed = Object.values(saved.shopVoucherIds).some((ids) => ids.length > 0);
    if (!hasPlatformNeed && !hasShopNeed) {
      clearSelectedCartVouchers();
      setHasHydratedCartVouchers(true);
      return;
    }

    if (hasPlatformNeed && isPlatformVouchersLoading) return;
    if (
      hasShopNeed &&
      (shopVoucherGroups.length === 0 ||
        shopVoucherQueries.some((q) => q.isLoading))
    ) {
      return;
    }

    if (hasPlatformNeed) {
      const matchedPlatform = platformVouchers.filter(
        (v) => saved.platformVoucherIds.includes(v.id) && v.isEligible !== false
      );
      if (matchedPlatform.length > 0) {
        setSelectedPlatformVouchers(matchedPlatform);
      }
    }

    if (hasShopNeed) {
      const nextShop: Record<string, CartShopVoucherResponse[]> = {};
      shopVoucherGroups.forEach((group) => {
        const targetIds = saved.shopVoucherIds[group.shopId] ?? [];
        if (targetIds.length === 0) return;
        const vouchersList = Array.isArray(group.vouchers) ? group.vouchers : [];
        const matched = vouchersList.filter(
          (v) => targetIds.includes(v.id) && v.isEligible !== false
        );
        if (matched.length > 0) {
          nextShop[group.shopId] = matched;
        }
      });
      if (Object.keys(nextShop).length > 0) {
        setSelectedShopVouchers(nextShop);
      }
    }

    clearSelectedCartVouchers();
    setHasHydratedCartVouchers(true);
  }, [
    hasHydratedCartVouchers,
    buyNowItemId,
    platformVouchers,
    shopVoucherQueries,
    shopVoucherGroups,
  ]);

  // Drop or refresh platform vouchers when the cart total or voucher list changes.
  useEffect(() => {
    if (selectedPlatformVouchers.length === 0 || platformVouchers.length === 0) return;

    const next = selectedPlatformVouchers.flatMap((selected) => {
      const updated = platformVouchers.find((voucher) => voucher.id === selected.id);
      return updated && updated.isEligible !== false ? [updated] : [];
    });

    const changed =
      next.length !== selectedPlatformVouchers.length ||
      next.some(
        (voucher, index) =>
          voucher.id !== selectedPlatformVouchers[index].id ||
          voucher.estimatedDiscount !== selectedPlatformVouchers[index].estimatedDiscount
      );

    if (changed) setSelectedPlatformVouchers(next);
  }, [platformVouchers, selectedPlatformVouchers]);

  const grandTotal = previewData?.finalTotalAmount !== undefined
    ? previewData.finalTotalAmount
    : Math.max(0, totalProductAmount + finalShippingFee - productDiscount);

  // Build shop delivery packages to render
  const shopsToRender = previewData?.shops && previewData.shops.length > 0
    ? previewData.shops
    : Object.entries(selectedGroupedStores).map(([storeKey, storeItems]) => ({
        shopId: storeItems[0]?.storeId || storeKey,
        shopName: storeItems[0]?.storeName || "Gian hàng TechHub",
        shopSubtotal: storeItems.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0
        ),
        shippingFee: 30000,
        shopProductDiscount: 0,
        shopShippingDiscount: 0,
        allocatedPlatformProductDiscount: 0,
        allocatedPlatformShippingDiscount: 0,
        finalShippingFee: 30000,
        shopDiscountAmount: 0,
        appliedShopVouchers: [],
        items: [],
      }));

  // Item-level discounted prices from backend preview, keyed by cart item id
  const previewItemMap = useMemo(() => {
    const map = new Map<
      string,
      {
        originalPrice: number;
        itemDiscountAmount: number;
        discountedUnitPrice: number;
        finalItemSubtotal: number;
      }
    >();
    previewData?.shops?.forEach((shop) => {
      shop.items?.forEach((item) => {
        map.set(item.cartItemId, item);
      });
    });
    return map;
  }, [previewData]);

  const onPlaceOrder = async (values: CheckoutFormValues) => {
    if (isSubmittingRef.current) return;
    if (selectedItems.length === 0) return;
    setSubmitError(null);

    if (!isAuthenticated) {
      router.push(`${ROUTES.LOGIN}?returnUrl=/cart`);
      return;
    }

    if (isBuyerSuspended) {
      setSubmitError("Tài khoản của bạn đang bị tạm ngưng đặc quyền mua sắm. Bạn không thể đặt đơn mới vào lúc này.");
      return;
    }

    if (addresses.length === 0) {
      setSubmitError("Bạn chưa có địa chỉ nhận hàng. Vui lòng thêm địa chỉ nhận hàng trước.");
      return;
    }

    if (validCartItemIds.length === 0) {
      setSubmitError("Giỏ hàng chưa được đồng bộ với hệ thống. Vui lòng tải lại trang và thử lại.");
      return;
    }

    const hasMissingShopId = selectedItems.some(
      (item) => !item.storeId || !isUuid(item.storeId)
    );
    if (hasMissingShopId) {
      setSubmitError("Không thể xác định thông tin gian hàng cho sản phẩm đã chọn. Vui lòng quay lại giỏ hàng và thử lại.");
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      let mappedPaymentMethod: PaymentMethod = "VNPAY";
      if (values.paymentMethod === "cod") {
        mappedPaymentMethod = "COD";
      } else if (values.paymentMethod === "token") {
        mappedPaymentMethod = "VNPAY_TOKEN";
      }

      // Group shop orders strictly from selected items using validated shop IDs
      const shopOrders: ShopOrderRequest[] = Object.entries(selectedGroupedStores).map(([, storeItems]) => {
        const shopId = storeItems[0].storeId as string;
        return {
          shopId,
          note: "",
          shopVoucherIds: (selectedShopVouchers[shopId] ?? []).map((voucher) => voucher.id),
        };
      });

      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = crypto.randomUUID();
      }

      // Call Backend Checkout API
      const res = await checkoutApi.placeOrder({
        addressId: values.addressId,
        paymentMethod: mappedPaymentMethod,
        paymentInfoId: mappedPaymentMethod === "VNPAY_TOKEN" ? (values.selectedCardId ?? null) : null,
        selectedCartItemIds: validCartItemIds,
        shopOrders,
        platformVoucherId: platformProductVoucher?.id ?? null,
        platformShippingVoucherId: platformShippingVoucher?.id ?? null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      // VNPay Payment redirect
      if (mappedPaymentMethod === "VNPAY" && res.data.paymentUrl) {
        idempotencyKeyRef.current = null;
        if (!buyNowItemId) {
          clearSelectedCartItemIds();
        }
        queryClient.invalidateQueries({ queryKey: ORDER_KEYS.all });
        if (!isSafeExternalRedirectUrl(res.data.paymentUrl)) {
          setSubmitError("Đơn hàng đã được tạo nhưng đường dẫn thanh toán không hợp lệ. Vui lòng thanh toán lại trong mục Đơn mua.");
          return;
        }
        window.location.href = res.data.paymentUrl;
        return;
      }

      // 1-Click Token Pay or COD success -> Show confirmation screen
      idempotencyKeyRef.current = null;
      setConfirmedOrder(res.data);
      if (!buyNowItemId) {
        clearSelectedCartItemIds();
      }
      queryClient.invalidateQueries({ queryKey: ORDER_KEYS.all });
      setIsPlaced(true);
      refetchCart();
    } catch (err: unknown) {
      // Keep the idempotency key on network/timeout or 5xx errors so retries reuse it;
      // reset on deterministic 4xx business errors so the next attempt generates a new key.
      const isRetryableTransportError =
        isApiError(err) && (!err.response || err.response.status >= 500);
      if (!isRetryableTransportError) {
        idempotencyKeyRef.current = null;
      }

      const rawMsg = isBuyerSuspendedError(err)
        ? "Tài khoản của bạn đang bị tạm ngưng đặc quyền mua sắm. Bạn không thể đặt đơn mới vào lúc này."
        : getApiErrorMessage(err, "Đặt hàng thất bại. Vui lòng kiểm tra lại thông tin hoặc thử lại sau.");

      if (rawMsg.toLowerCase().includes("cart item not found")) {
        if (!buyNowItemId) {
          clearSelectedCartItemIds();
        }
        await refetchCart();
        setSubmitError("Một số sản phẩm trong giỏ hàng đã thay đổi hoặc không còn tồn tại. Vui lòng quay lại giỏ hàng để chọn lại.");
      } else {
        setSubmitError(rawMsg);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || addresses[0];

  const isCardLimitReached = savedCards.length >= 5;

  if (isPlaced) {
    const orderNumbers = confirmedOrder?.orders?.map((o) => o.orderNumber).join(", ") || "Đang cập nhật";
    const finalPaid = confirmedOrder?.finalTotalAmount ?? grandTotal;

    return (
      <div className="w-full bg-[#f8f9ff] min-h-[calc(100vh-160px)] py-12 flex items-center justify-center">
        <div className="max-w-md w-full mx-4 bg-white rounded-2xl shadow-lg border border-[#c3c5d9]/30 p-6 sm:p-8 text-center flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0b1c30] tracking-tight">
            Đặt hàng thành công!
          </h1>
          <p className="text-sm text-[#434656] leading-relaxed break-words">
            Cảm ơn bạn đã mua sắm tại TechHub. Mã đơn hàng của bạn là{" "}
            <span className="font-mono font-bold text-[#0b1c30] break-all">{orderNumbers}</span>.
          </p>
          <div className="w-full bg-[#eff4ff] rounded-xl p-4 text-xs flex flex-col gap-2 my-2 text-left">
            <div className="flex justify-between gap-2 min-w-0">
              <span className="text-[#737688] shrink-0">Tổng thanh toán:</span>
              <span className="font-bold text-[#0045cc] font-mono text-right break-words min-w-0">
                {formatPrice(finalPaid)}
              </span>
            </div>
            <div className="flex justify-between gap-2 min-w-0">
              <span className="text-[#737688] shrink-0">Phương thức:</span>
              <span className="font-semibold text-emerald-600 uppercase text-right break-words min-w-0">
                {paymentMethod === "vnpay"
                  ? "VNPay QR"
                  : paymentMethod === "token"
                  ? "Thẻ liên kết (1-Click Pay)"
                  : "Thanh toán khi nhận hàng (COD)"}
              </span>
            </div>
            <div className="flex justify-between gap-2 min-w-0">
              <span className="text-[#737688] shrink-0">Dự kiến giao hàng:</span>
              <span className="font-semibold text-[#0b1c30] text-right break-words min-w-0">
                2-3 ngày làm việc (Giao tiêu chuẩn)
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 w-full mt-2">
            <Link
              href={ROUTES.ACCOUNT.ORDERS}
              className="w-full py-3 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <span>Xem đơn mua của tôi</span>
            </Link>
            <Link
              href={ROUTES.HOME}
              className="w-full py-3 rounded-xl bg-[#eff4ff] hover:bg-[#dce9ff] text-[#0045cc] text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <span>Tiếp tục mua sắm</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (buyNowItemId && !hasInitializedSelection) {
    return (
      <div className="w-full bg-[#f8f9ff] min-h-[calc(100vh-160px)] py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#434656]">
        <Loader2 className="w-7 h-7 animate-spin text-[#0045cc]" />
        <span>Đang chuẩn bị thông tin thanh toán...</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#f8f9ff] min-h-[calc(100vh-160px)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12 flex flex-col gap-6">
        {/* Navigation Breadcrumb */}
        <div className="flex flex-col gap-2">
          <nav aria-label="Tiến trình mua hàng" className="mb-2">
            <ol className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm font-medium">
              <li className="flex items-center gap-2 text-[#0045cc] font-semibold">
                <Link href="/cart" className="flex items-center gap-2 hover:underline">
                  <span className="w-6 h-6 rounded-full bg-[#eff4ff] text-[#0045cc] flex items-center justify-center text-xs font-bold">
                    ✓
                  </span>
                  <span>Giỏ hàng</span>
                </Link>
              </li>
              <span className="hidden sm:inline text-[#c5c7d3]">/</span>
              <li className="flex items-center gap-2 text-[#0045cc] font-semibold">
                <span className="w-6 h-6 rounded-full bg-[#0045cc] text-white flex items-center justify-center text-xs font-bold">
                  2
                </span>
                <span>Thanh toán</span>
              </li>
              <span className="hidden sm:inline text-[#c5c7d3]">/</span>
              <li className="flex items-center gap-2 text-[#737688]">
                <span className="w-6 h-6 rounded-full bg-[#eff4ff] text-[#737688] flex items-center justify-center text-xs font-semibold">
                  3
                </span>
                <span>Hoàn tất</span>
              </li>
            </ol>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0b1c30] tracking-tight">
              Thanh toán đơn hàng
            </h1>
            <Link
              href="/cart"
              className="text-xs sm:text-sm font-semibold text-[#0045cc] hover:underline inline-flex items-center gap-1"
            >
              ← Quay lại giỏ hàng
            </Link>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-12 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-[#eff4ff] text-[#0045cc] flex items-center justify-center mb-4">
              <Store className="w-8 h-8" />
            </div>
            <h2 className="font-heading text-xl font-bold text-[#0b1c30] mb-2">
              Giỏ hàng của bạn đang trống
            </h2>
            <p className="text-sm text-[#434656] max-w-sm mb-6">
              Bạn chưa thêm sản phẩm công nghệ nào vào giỏ. Khám phá các thiết bị phần cứng chính hãng ngay hôm nay!
            </p>
            <Link
              href="/search"
              className="px-6 py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-sm font-semibold transition-colors shadow-sm"
            >
              Khám phá sản phẩm
            </Link>
          </div>
        ) : (
          <div>
            {isBuyerSuspended && (
              <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 animate-in fade-in">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <p className="text-xs font-semibold text-amber-900 leading-relaxed">
                  <strong>Đặc quyền mua sắm đang bị tạm ngưng:</strong> Tài khoản của bạn hiện tại không thể đặt đơn hàng mới. Nếu bạn là Người bán (Seller), kênh quản lý gian hàng của bạn vẫn hoạt động bình thường.
                </p>
              </div>
            )}
            <form onSubmit={handleCheckoutSubmit(onPlaceOrder)} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (8 cols): Cart Items + Shipping Address + Shipping Service + Payment */}
            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Selected Items Summary Header (Read-only) */}
              <div className="bg-white rounded-xl p-4 sm:px-6 border border-[#c3c5d9]/30 shadow-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-[#0b1c30]">
                  Sản phẩm đã chọn mua ({selectedItems.length} sản phẩm)
                </span>
                <Link
                  href="/cart"
                  className="text-xs font-semibold text-[#0045cc] hover:underline"
                >
                  Thay đổi sản phẩm
                </Link>
              </div>

              {/* Selected Cart Items by Store (Read-only) */}
              {Object.entries(groupedStores).map(([storeName, storeItems]) => {
                const selectedStoreItems = storeItems.filter((i) =>
                  selectedIds.includes(i.id)
                );
                if (selectedStoreItems.length === 0) return null;

                return (
                  <div
                    key={storeName}
                    className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs overflow-hidden flex flex-col"
                  >
                    {/* Store Header */}
                    <div className="px-4 sm:px-6 py-3.5 border-b border-[#c3c5d9]/20 flex items-center justify-between gap-2 bg-[#f8faff]">
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-[#0045cc] shrink-0" />
                        <span className="text-sm font-bold text-[#0b1c30] truncate">
                          {storeName}
                        </span>
                      </div>
                    </div>

                    {/* Store Items List */}
                    <div className="divide-y divide-[#c3c5d9]/20">
                      {selectedStoreItems.map((item) => {
                        const isUnavailable = Boolean(item.isOutOfStock || item.isAvailable === false);
                        const previewItem = previewItemMap.get(item.id);
                        const unitPrice = previewItem?.discountedUnitPrice ?? item.price;
                        const lineSubtotal =
                          previewItem?.finalItemSubtotal ?? item.price * item.quantity;
                        const hasItemDiscount =
                          (previewItem?.itemDiscountAmount ?? 0) > 0;

                        return (
                          <div
                            key={item.id}
                            className={`p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 ${
                              isUnavailable ? "bg-slate-50/70 opacity-80" : ""
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              {item.productSlug ? (
                                <Link
                                  href={`/products/${item.productSlug}`}
                                  className="shrink-0"
                                >
                                  <ProductThumbnail
                                    src={item.imageUrl}
                                    alt={item.title}
                                    sizeClassName="w-20 h-20"
                                  />
                                </Link>
                              ) : (
                                <ProductThumbnail
                                  src={item.imageUrl}
                                  alt={item.title}
                                  sizeClassName="w-20 h-20"
                                />
                              )}
                            </div>

                            <div className="flex-1 min-w-0 flex flex-col gap-1">
                              {item.productSlug ? (
                                <Link
                                  href={`/products/${item.productSlug}`}
                                  className="text-sm font-bold text-[#0b1c30] line-clamp-2 leading-snug hover:text-[#0045cc] transition-colors"
                                >
                                  {item.title}
                                </Link>
                              ) : (
                                <h3 className="text-sm font-bold text-[#0b1c30] line-clamp-2 leading-snug">
                                  {item.title}
                                </h3>
                              )}
                              {item.specs && (
                                <div className="text-xs text-[#737688]">
                                  Phân loại:{" "}
                                  <span className="text-[#434656] font-medium">
                                    {item.specs}
                                  </span>
                                </div>
                              )}
                              {isUnavailable && (
                                <span className="inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-[#ba1a1a] text-xs font-semibold border border-red-200 mt-0.5">
                                  {item.unavailableReason || "Sản phẩm tạm hết hàng"}
                                </span>
                              )}
                              <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                                <span className="text-[#0045cc] font-bold text-base">
                                  {formatPrice(unitPrice)}
                                </span>
                                {hasItemDiscount && previewItem && (
                                  <span className="text-xs line-through text-[#737688]">
                                    {formatPrice(previewItem.originalPrice)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto mt-2 sm:mt-0 flex-shrink-0">
                              <span className="text-xs font-semibold text-[#434656] bg-[#eff4ff] px-2.5 py-1 rounded-lg font-mono">
                                x{item.quantity}
                              </span>
                              <span className="text-sm font-bold text-[#0b1c30] font-mono">
                                {formatPrice(lineSubtotal)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Delivery Address Section (Connected to Real Backend API) */}
              <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c3c5d9]/20 pb-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0b1c30]">
                    <MapPin className="w-4 h-4 text-[#0045cc]" />
                    <span>Địa chỉ nhận hàng</span>
                  </div>
                  <Link
                    href={ROUTES.ACCOUNT.ADDRESSES}
                    className="text-xs font-semibold text-[#0045cc] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>Quản lý địa chỉ</span>
                  </Link>
                </div>

                {isLoadingAddresses ? (
                  <div className="py-4 flex items-center gap-2 text-xs text-[#737688]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0045cc]" />
                    <span>Đang tải địa chỉ nhận hàng...</span>
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Bạn chưa có địa chỉ nhận hàng nào trong hệ thống.</span>
                    </div>
                    <Link
                      href={ROUTES.ACCOUNT.ADDRESSES}
                      className="px-3 py-1.5 bg-[#0045cc] hover:bg-[#0d5bff] text-white rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 text-center"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Thêm địa chỉ ngay</span>
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        onClick={() => setSelectedAddressId(addr.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                          selectedAddressId === addr.id
                            ? "border-[#0045cc] bg-[#eff4ff]/60 ring-2 ring-[#0045cc]/15"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="delivery_address"
                          checked={selectedAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                          className="mt-1 accent-[#0045cc]"
                        />
                        <div className="flex flex-col gap-1 text-sm flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[#0b1c30] break-words">{addr.recipientName}</span>
                              {addr.isDefault && (
                                <span className="bg-[#eff4ff] text-[#0045cc] text-xs font-bold px-2 py-0.5 rounded uppercase">
                                  Mặc định
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-normal text-[#737688]">
                              ({addr.phone})
                            </span>
                          </div>
                          <p className="text-xs text-[#434656] leading-relaxed break-words">
                            {addr.fullAddress || `${addr.streetAddress}, ${addr.ward}, ${addr.district}, ${addr.province}`}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
                {formErrors.addressId && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formErrors.addressId.message}</span>
                  </div>
                )}
              </div>

              {/* Shipping Method Section */}
              <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c3c5d9]/20 pb-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0b1c30]">
                    <Truck className="w-4 h-4 text-[#0045cc]" />
                    <span>Phương thức vận chuyển ({shopsToRender.length} kiện hàng)</span>
                  </div>
                  {isLoadingPreview && (
                    <div className="flex items-center gap-1.5 text-xs text-[#0045cc]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang cập nhật cước...</span>
                    </div>
                  )}
                </div>

                {/* Backend warnings banner */}
                {previewData?.warnings && previewData.warnings.length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div className="flex flex-col gap-0.5">
                      {previewData.warnings.map((warn, idx) => (
                        <p key={idx}>{warn}</p>
                      ))}
                    </div>
                  </div>
                )}

                {/* Per-Shop Shipping Packages */}
                <div className="flex flex-col gap-3">
                  {shopsToRender.map((shop, idx) => {
                    const shopOrigFee = shop.shippingFee ?? 30000;
                    const shopShippingDiscount =
                      (shop.shopShippingDiscount ?? 0) +
                      (shop.allocatedPlatformShippingDiscount ?? 0);
                    const shopProductDiscount =
                      (shop.shopProductDiscount ?? 0) +
                      (shop.allocatedPlatformProductDiscount ?? 0);
                    const shopFinalFee =
                      shop.finalShippingFee ?? Math.max(0, shopOrigFee - shopShippingDiscount);

                    return (
                      <div
                        key={shop.shopId || idx}
                        className="p-4 rounded-xl border border-[#0045cc]/20 bg-[#eff4ff]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white border border-[#c3c5d9]/40 items-center justify-center text-[#0045cc] shrink-0 mt-0.5 shadow-xs">
                            <Store className="w-4 h-4" />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#0b1c30]">
                                {shop.shopName || "Gian hàng TechHub"}
                              </span>
                              <span className="text-xs font-semibold bg-emerald-100 text-[#006b5b] px-1.5 py-0.5 rounded">
                                Tiêu chuẩn
                              </span>
                            </div>
                            <span className="text-xs text-[#737688]">
                              Giao từ 2 - 3 ngày làm việc • Đóng gói niêm phong chống sốc phần cứng
                            </span>
                            {shopProductDiscount > 0 && (
                              <span className="text-xs font-medium text-[#006b5b]">
                                Đã giảm {formatPrice(shopProductDiscount)} tiền hàng
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200/60">
                          {shopShippingDiscount > 0 ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs line-through text-[#737688]">
                                {formatPrice(shopOrigFee)}
                              </span>
                              <span className="text-xs font-mono font-bold text-[#006b5b]">
                                {shopFinalFee === 0 ? "Miễn phí" : formatPrice(shopFinalFee)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-mono font-bold text-[#0045cc]">
                              {formatPrice(shopOrigFee)}
                            </span>
                          )}
                          <span className="text-xs text-[#737688]">
                            {shopShippingDiscount > 0 ? "Đã giảm phí ship sàn" : "Phí vận chuyển kiện"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Shipping Voucher Savings Highlight */}
                {shippingDiscount > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-xl border border-emerald-200 text-xs text-emerald-800">
                    <span className="font-medium flex items-center gap-1.5">
                      Ưu đãi Voucher Freeship Sàn đã áp dụng
                    </span>
                    <span className="font-bold font-mono text-emerald-700">
                      -{formatPrice(shippingDiscount)}
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Methods Section */}
              <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-sm p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0b1c30] border-b border-[#c3c5d9]/20 pb-3">
                  <CreditCard className="w-4 h-4 text-[#0045cc]" />
                  <span>Phương thức thanh toán</span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {/* Linked Card (1-Click Token Pay) */}
                  {savedCards.length > 0 && (
                    <div
                      className={`border rounded-xl p-4 flex flex-col gap-3 transition-all ${
                        paymentMethod === "token"
                          ? "border-[#0045cc] bg-[#eff4ff]/60 ring-2 ring-[#0045cc]/15"
                          : "border-[#c3c5d9]/30 bg-white hover:bg-neutral-50"
                      }`}
                    >
                      <label
                        onClick={() => setPaymentMethod("token")}
                        className="flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="payment"
                            checked={paymentMethod === "token"}
                            onChange={() => setPaymentMethod("token")}
                            className="accent-[#0045cc]"
                          />
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-[#0b1c30] flex flex-wrap items-center gap-1.5">
                              Thẻ đã liên kết (1-Click Pay)
                              <span className="text-xs font-bold text-[#006b5b] bg-emerald-100 px-2 py-0.5 rounded">
                                Thanh toán tức thì
                              </span>
                            </span>
                            <span className="text-xs text-[#737688]">
                              Không cần quét QR hay redirect, xác nhận đơn ngay lập tức
                            </span>
                          </div>
                        </div>
                      </label>

                      {/* Card Selection Chips when token method active */}
                      {paymentMethod === "token" && (
                        <div className="pt-2 border-t border-[#c3c5d9]/20 flex flex-col gap-2 pl-7">
                          <span className="text-xs font-semibold text-[#434656]">Chọn thẻ thanh toán:</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {savedCards.map((card) => {
                              const isSelected = (selectedCardId || savedCards[0]?.id) === card.id;
                              return (
                                <button
                                  key={card.id}
                                  type="button"
                                  onClick={() => setSelectedCardId(card.id)}
                                  className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${
                                    isSelected
                                      ? "border-[#0045cc] bg-white ring-1 ring-[#0045cc] shadow-2xs"
                                      : "border-[#c3c5d9]/30 bg-white/70 hover:bg-white"
                                  }`}
                                >
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-xs font-mono font-bold text-[#0b1c30] truncate">
                                      {card.cardMask}
                                    </span>
                                    <span className="text-xs text-[#737688] uppercase">
                                      {card.bankCode} • {card.cardType || "Card"}
                                    </span>
                                  </div>
                                  {card.isDefault && (
                                    <span className="text-xs font-bold text-[#0045cc] bg-[#eff4ff] px-1.5 py-0.5 rounded shrink-0">
                                      Mặc định
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Link Card Option (disabled with notice when 5-card limit is reached) */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl border ${
                      isCardLimitReached
                        ? "bg-slate-50 border-slate-200"
                        : "bg-blue-50/50 border-dashed border-blue-200"
                    }`}
                  >
                    <span className="text-xs text-[#434656]">
                      {isCardLimitReached
                        ? "Bạn đã đạt giới hạn tối đa 5 thẻ liên kết."
                        : savedCards.length === 0
                        ? "Bạn chưa liên kết thẻ VNPAY?"
                        : "Muốn thêm thẻ ngân hàng khác?"}
                    </span>
                    <button
                      type="button"
                      title={
                        isCardLimitReached
                          ? "Đã đạt giới hạn tối đa 5 thẻ"
                          : "Liên kết thẻ mới"
                      }
                      onClick={async () => {
                        if (isCardLimitReached) return;
                        try {
                          const res = await initiateTokenMutation.mutateAsync();
                          if (res.data?.redirectUrl && isSafeExternalRedirectUrl(res.data.redirectUrl)) {
                            window.location.href = res.data.redirectUrl;
                          } else if (res.data?.redirectUrl) {
                            setSubmitError("Đường dẫn liên kết thẻ trả về không hợp lệ.");
                          }
                        } catch {
                          setSubmitError("Không thể chuyển tới trang liên kết thẻ. Vui lòng thử lại sau.");
                        }
                      }}
                      disabled={initiateTokenMutation.isPending || isCardLimitReached}
                      className={`text-xs font-bold flex items-center gap-1 ${
                        isCardLimitReached
                          ? "text-slate-400 cursor-not-allowed"
                          : "text-[#0045cc] hover:underline cursor-pointer disabled:opacity-50"
                      }`}
                    >
                      {initiateTokenMutation.isPending ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                      <span>
                        {isCardLimitReached ? "Đã đạt giới hạn" : "Liên kết thẻ mới"}
                      </span>
                    </button>
                  </div>

                  {/* VNPay */}
                  <label
                    onClick={() => setPaymentMethod("vnpay")}
                    className={`border rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-all ${
                      paymentMethod === "vnpay"
                        ? "border-[#0045cc] bg-[#eff4ff]/60 ring-2 ring-[#0045cc]/15"
                        : "border-[#c3c5d9]/30 bg-white hover:bg-neutral-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "vnpay"}
                        onChange={() => setPaymentMethod("vnpay")}
                        className="accent-[#0045cc]"
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-[#0b1c30]">
                          Cổng VNPay (Quét mã QR / Ứng dụng ngân hàng)
                        </span>
                        <span className="text-xs text-[#737688]">
                          Chuyển hướng sang VNPay để quét QR hoặc chọn ngân hàng
                        </span>
                      </div>
                    </div>
                    {savedCards.length === 0 && (
                      <span className="text-xs font-bold text-[#0045cc] bg-[#eff4ff] px-2 py-0.5 rounded">
                        Khuyên dùng
                      </span>
                    )}
                  </label>

                  {/* COD */}
                  <label
                    onClick={() => setPaymentMethod("cod")}
                    className={`border rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-all ${
                      paymentMethod === "cod"
                        ? "border-[#0045cc] bg-[#eff4ff]/60 ring-2 ring-[#0045cc]/15"
                        : "border-[#c3c5d9]/30 bg-white hover:bg-neutral-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "cod"}
                        onChange={() => setPaymentMethod("cod")}
                        className="accent-[#0045cc]"
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-[#0b1c30]">
                          Thanh toán khi nhận hàng (COD)
                        </span>
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* Right Column (4 cols Sticky): Vouchers & Final Checkout Order Summary */}
            <div className="lg:col-span-4 flex flex-col gap-4 lg:sticky lg:top-[132px]">
              {/* Unified voucher input: platform and shop codes share one field */}
              <UnifiedVoucherSection
                platformVouchers={platformVouchers}
                shopGroups={shopVoucherGroups}
                selectedPlatformVouchers={selectedPlatformVouchers}
                selectedShopVouchers={selectedShopVouchers}
                totalProductAmount={totalProductAmount}
                onApplyPlatformVoucher={(appliesTo, voucher) => {
                  setSelectedPlatformVouchers((prev) => {
                    const others = prev.filter(
                      (item) => item.appliesTo !== appliesTo
                    );
                    return voucher ? [...others, voucher] : others;
                  });
                }}
                onApplyShopVoucher={(shopId, appliesTo, voucher) => {
                  setSelectedShopVouchers((prev) => {
                    const current = prev[shopId] ?? [];
                    const others = current.filter(
                      (item) => item.appliesTo !== appliesTo
                    );
                    return {
                      ...prev,
                      [shopId]: voucher ? [...others, voucher] : others,
                    };
                  });
                }}
              />

              {/* Order Summary Card */}
              <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-4 sm:p-6 space-y-4">
                <h2 className="font-heading text-base font-bold text-[#0b1c30] border-b border-[#c3c5d9]/20 pb-3">
                  Tóm tắt đơn hàng
                </h2>

                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between text-[#434656]">
                    <span>Tạm tính ({totalSelectedItems} sản phẩm)</span>
                    <span className="font-mono font-semibold text-[#0b1c30]">
                      {formatPrice(totalProductAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[#434656]">
                    <span>Phí vận chuyển ({shopsToRender.length} kiện)</span>
                    <span className="font-mono font-semibold text-[#0b1c30]">
                      {selectedItems.length > 0 ? formatPrice(totalShippingFee) : formatPrice(0)}
                    </span>
                  </div>
                  {shippingDiscount > 0 && (
                    <div className="flex items-center justify-between text-[#006b5b]">
                      <span>Giảm giá vận chuyển</span>
                      <span className="font-mono font-semibold">
                        -{formatPrice(shippingDiscount)}
                      </span>
                    </div>
                  )}
                  {productDiscount > 0 && (
                    <div className="flex items-center justify-between text-[#006b5b]">
                      <span>Giảm giá sản phẩm</span>
                      <span className="font-mono font-semibold">
                        -{formatPrice(productDiscount)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#c3c5d9]/20">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0b1c30]">
                      Tổng cộng
                    </span>
                    <div className="flex items-center gap-2 font-bold text-xl text-[#0045cc] font-mono">
                      {isLoadingPreview && (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0045cc]" />
                      )}
                      <span>{formatPrice(grandTotal)}</span>
                    </div>
                  </div>
                  {totalSavedAmount > 0 && (
                    <div className="flex items-center justify-between text-xs text-[#006b5b] font-medium mt-1.5">
                      <span>Tổng tiết kiệm</span>
                      <span className="font-mono font-bold">
                        {formatPrice(totalSavedAmount)}
                      </span>
                    </div>
                  )}
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="hidden lg:block pt-2 border-t border-[#c3c5d9]/20">
                  <button
                    type="submit"
                    disabled={isSubmitting || selectedItems.length === 0 || isBuyerSuspended}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Đang xử lý đơn hàng...</span>
                      </>
                    ) : (
                      <>
                        <span>{isBuyerSuspended ? "Tài khoản bị tạm ngưng mua sắm" : "Đặt hàng"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
            {/* Mobile Sticky Bottom Bar */}
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#dce1ff] px-4 py-3 shadow-lg flex flex-col gap-2">
              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs text-red-700 font-medium flex items-center gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{submitError}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#737688]">
                    Tổng cộng ({totalSelectedItems} sản phẩm)
                  </div>
                  <div className="text-base font-bold text-[#0045cc] font-mono flex items-center gap-1.5">
                    <span>{formatPrice(grandTotal)}</span>
                    {isLoadingPreview && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0045cc]" />
                    )}
                  </div>
                  {totalSavedAmount > 0 && (
                    <div className="text-xs text-[#006b5b] font-medium">
                      Tiết kiệm {formatPrice(totalSavedAmount)}
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting || selectedItems.length === 0 || isBuyerSuspended}
                  className="inline-flex items-center gap-1.5 px-5 py-3 bg-[#0045cc] hover:bg-[#0d5bff] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : (
                    <>
                      <span>{isBuyerSuspended ? "Bị tạm ngưng" : "Đặt hàng"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
          </div>
        )}
      </div>
    </div>
  );
}
