"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductThumbnail } from "@/components/shared";
import {
  Store,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useCart } from "@/features/cart/context/CartContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  useDeleteCartItemsMutation,
  usePreviewCartMutation,
} from "@/features/cart/hooks/useCartQueries";
import {
  loadSelectedCartItemIds,
  saveSelectedCartItemIds,
  saveSelectedCartVouchers,
} from "@/features/cart/utils/cartSelectionStorage";
import type { CartItem, CartPreviewResponse } from "@/types/cart";
import type { CartPlatformVoucherResponse } from "@/types/voucher";
import type { CartShopVoucherResponse } from "@/features/shops/types/shop";
import { usePlatformVouchersQuery } from "@/features/checkout/hooks/useVouchers";
import {
  UnifiedVoucherSection,
  type ShopVoucherGroup,
} from "@/features/checkout/components/UnifiedVoucherSection";
import { shopApi } from "@/features/shops/api/shopApi";
import { SHOP_KEYS } from "@/features/shops/hooks/useShopQueries";
import { useQueries } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { getApiErrorMessage, isBuyerSuspendedError } from "@/lib/api/error";

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(amount);
}

export function CartView() {
  const router = useRouter();
  const { user } = useAuth();
  const isBuyerSuspended = user?.status === "SUSPENDED";
  const { items, rawCart, updateQuantity, removeItem, isLoading, refetchCart } = useCart();
  const previewMutation = usePreviewCartMutation();
  const deleteManyMutation = useDeleteCartItemsMutation();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [previewData, setPreviewData] = useState<CartPreviewResponse | null>(null);
  const [selectedPlatformVouchers, setSelectedPlatformVouchers] = useState<
    CartPlatformVoucherResponse[]
  >([]);
  const [selectedShopVouchers, setSelectedShopVouchers] = useState<
    Record<string, CartShopVoucherResponse[]>
  >({});

  const selectedShopInfo = useMemo(() => {
    const map = new Map<string, { shopName: string; subtotal: number }>();
    items.forEach((item) => {
      if (!selectedIds.includes(item.id) || !item.storeId) return;
      const entry = map.get(item.storeId) ?? {
        shopName: item.storeName || "Gian hàng TechHub",
        subtotal: 0,
      };
      entry.subtotal += item.price * item.quantity;
      map.set(item.storeId, entry);
    });
    return map;
  }, [items, selectedIds]);

  const activeShopIds = useMemo(
    () => Array.from(selectedShopInfo.keys()),
    [selectedShopInfo]
  );

  const selectedProductSubtotal = useMemo(
    () =>
      items
        .filter((i) => selectedIds.includes(i.id))
        .reduce((sum, i) => sum + i.price * i.quantity, 0),
    [items, selectedIds]
  );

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
    selectedProductSubtotal - estimatedShopProductDiscount
  );

  const { data: platformVouchers = [] } = usePlatformVouchersQuery(
    selectedIds.length > 0
      ? { orderAmount: platformOrderAmount }
      : undefined
  );

  const shopVoucherQueries = useQueries({
    queries: activeShopIds.map((shopId) => {
      const subtotal = selectedShopInfo.get(shopId)?.subtotal ?? 0;
      return {
        queryKey: SHOP_KEYS.vouchers(shopId, subtotal),
        queryFn: () => shopApi.getShopVouchers(shopId, subtotal),
        enabled: selectedIds.length > 0 && subtotal > 0,
        select: (res: { data?: CartShopVoucherResponse[] }) => res.data ?? [],
      };
    }),
  });

  const shopVoucherGroups: ShopVoucherGroup[] = useMemo(
    () =>
      activeShopIds.map((shopId, index) => {
        const info = selectedShopInfo.get(shopId);
        return {
          shopId,
          shopName: info?.shopName ?? "Gian hàng TechHub",
          orderAmount: info?.subtotal ?? 0,
          vouchers: shopVoucherQueries[index]?.data ?? [],
        };
      }),
    [activeShopIds, selectedShopInfo, shopVoucherQueries]
  );

  const platformProductVoucher =
    selectedPlatformVouchers.find((v) => v.appliesTo === "PRODUCT") ?? null;
  const platformShippingVoucher =
    selectedPlatformVouchers.find((v) => v.appliesTo === "SHIPPING_FEE") ?? null;
  const selectedShopVoucherIds = useMemo(
    () =>
      Object.values(selectedShopVouchers)
        .flat()
        .map((v) => v.id),
    [selectedShopVouchers]
  );

  const pausedShopIds = useMemo(() => {
    const set = new Set<string>();
    rawCart?.shops?.forEach((shop) => {
      if (shop.isShopPaused || shop.shopStatus === "PAUSED") {
        set.add(shop.shopId);
      }
    });
    return set;
  }, [rawCart]);

  const isItemSelectable = useMemo(
    () => (item: CartItem) => {
      const isShopPaused = Boolean(item.storeId && pausedShopIds.has(item.storeId));
      const isOverStock =
        item.stockQuantity !== undefined && item.quantity > item.stockQuantity;
      return (
        !item.isOutOfStock &&
        item.isAvailable !== false &&
        !isShopPaused &&
        !isOverStock
      );
    },
    [pausedShopIds]
  );

  // Initialize selection from sessionStorage or default to all available items
  useEffect(() => {
    if (hasInitialized || items.length === 0) return;
    const savedIds = loadSelectedCartItemIds();
    const availableIds = new Set(
      items.filter(isItemSelectable).map((item) => item.id)
    );
    const validSaved = savedIds.filter((id) => availableIds.has(id));
    setSelectedIds(validSaved);
    setHasInitialized(true);
  }, [items, hasInitialized, isItemSelectable]);

  // Sync selection when items are removed from cart or become unavailable
  useEffect(() => {
    if (!hasInitialized) return;
    const currentAvailableIds = new Set(
      items.filter(isItemSelectable).map((item) => item.id)
    );
    setSelectedIds((prev) => prev.filter((id) => currentAvailableIds.has(id)));
  }, [items, hasInitialized, isItemSelectable]);

  // Fetch cart preview whenever selection or quantities change
  useEffect(() => {
    if (selectedIds.length === 0) {
      setPreviewData(null);
      return;
    }
    const timer = setTimeout(() => {
      previewMutation.mutate(
        {
          selectedCartItemIds: selectedIds,
          platformVoucherId: platformProductVoucher?.id ?? null,
          platformShippingVoucherId: platformShippingVoucher?.id ?? null,
          shopVoucherIds:
            selectedShopVoucherIds.length > 0 ? selectedShopVoucherIds : undefined,
        },
        {
          onSuccess: (res) => {
            if (res.data) {
              setPreviewData(res.data);
              const warnings = res.data.warnings ?? [];
              if (warnings.length > 0) {
                const isRejected = (code: string) =>
                  warnings.some((w) => w.includes(code));
                setSelectedPlatformVouchers((prev) =>
                  prev.some((v) => isRejected(v.code))
                    ? prev.filter((v) => !isRejected(v.code))
                    : prev
                );
                setSelectedShopVouchers((prev) => {
                  let changed = false;
                  const next: Record<string, CartShopVoucherResponse[]> = {};
                  Object.entries(prev).forEach(([shopId, list]) => {
                    const filtered = list.filter((v) => !isRejected(v.code));
                    if (filtered.length !== list.length) changed = true;
                    next[shopId] = filtered;
                  });
                  return changed ? next : prev;
                });
              }
            }
          },
          onError: (err) => {
            toast.error(
              getApiErrorMessage(
                err,
                "Một số sản phẩm không khả dụng. Đang đồng bộ lại giỏ hàng."
              )
            );
            refetchCart();
          },
        }
      );
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedIds,
    items,
    platformProductVoucher?.id,
    platformShippingVoucher?.id,
    selectedShopVoucherIds,
  ]);

  const availableItems = useMemo(
    () => items.filter(isItemSelectable),
    [items, isItemSelectable]
  );

  const isAllSelected =
    availableItems.length > 0 &&
    availableItems.every((item) => selectedIds.includes(item.id));

  // Group cart items by shop
  const shopGroups = useMemo(() => {
    const map = new Map<
      string,
      { shopId: string; shopName: string; isShopPaused: boolean; items: CartItem[] }
    >();
    for (const item of items) {
      const shopId = item.storeId || "default-shop";
      const shopName = item.storeName || "Gian hàng TechHub";
      if (!map.has(shopId)) {
        map.set(shopId, {
          shopId,
          shopName,
          isShopPaused: shopId !== "default-shop" && pausedShopIds.has(shopId),
          items: [],
        });
      }
      map.get(shopId)!.items.push(item);
    }
    return Array.from(map.values());
  }, [items, pausedShopIds]);

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(availableItems.map((i) => i.id));
    }
  };

  const toggleSelectShop = (shopItems: CartItem[]) => {
    const shopAvailableIds = shopItems
      .filter(isItemSelectable)
      .map((i) => i.id);
    if (shopAvailableIds.length === 0) return;

    const allShopSelected = shopAvailableIds.every((id) => selectedIds.includes(id));
    if (allShopSelected) {
      setSelectedIds((prev) => prev.filter((id) => !shopAvailableIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...shopAvailableIds])));
    }
  };

  const toggleSelectItem = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleRemoveSelected = async () => {
    if (selectedIds.length === 0 || deleteManyMutation.isPending) return;
    const BATCH_SIZE = 50;
    try {
      for (let i = 0; i < selectedIds.length; i += BATCH_SIZE) {
        await deleteManyMutation.mutateAsync(
          selectedIds.slice(i, i + BATCH_SIZE)
        );
      }
      setSelectedIds([]);
    } catch (err) {
      const status =
        (err as { status?: number; response?: { status?: number } })?.status ??
        (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        // Out-of-sync cart (e.g. deleted in another tab): refresh actual state.
        refetchCart();
        setSelectedIds([]);
        return;
      }
      if (isBuyerSuspendedError(err)) {
        toast.error("Tài khoản của bạn đang bị tạm ngưng đặc quyền mua sắm.");
        router.push("/suspended");
        return;
      }
      toast.error(
        getApiErrorMessage(err, "Không thể xóa các sản phẩm đã chọn.")
      );
    }
  };

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.includes(i.id)),
    [items, selectedIds]
  );

  const hasInvalidSelectedItem = useMemo(
    () => selectedItems.some((item) => !isItemSelectable(item)),
    [selectedItems, isItemSelectable]
  );

  const handleProceedToCheckout = () => {
    if (selectedIds.length === 0 || hasInvalidSelectedItem) return;
    saveSelectedCartItemIds(selectedIds);
    saveSelectedCartVouchers({
      platformVoucherIds: selectedPlatformVouchers.map((v) => v.id),
      shopVoucherIds: Object.fromEntries(
        Object.entries(selectedShopVouchers).map(([shopId, vouchers]) => [
          shopId,
          vouchers.map((v) => v.id),
        ])
      ),
    });
    router.push("/checkout");
  };

  const fallbackSubtotal = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0),
    [selectedItems]
  );

  const fallbackShippingFee = useMemo(() => {
    const shopIds = new Set(
      selectedItems.map((item) => item.storeId || "default-shop")
    );
    return shopIds.size * 30000;
  }, [selectedItems]);

  // Map item-level discounted prices from backend preview by cartItemId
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
      shop.items?.forEach((previewItem) => {
        map.set(previewItem.cartItemId, previewItem);
      });
    });
    return map;
  }, [previewData]);

  const displaySubtotal = previewData?.totalProductAmount ?? fallbackSubtotal;
  const displayDiscount = previewData?.totalSavedAmount ?? 0;
  const displayRawShipping =
    previewData?.totalShippingFee ??
    (selectedIds.length > 0 ? fallbackShippingFee : 0);
  const displayShippingDiscount = previewData
    ? Math.max(0, previewData.totalShippingFee - previewData.finalShippingFee)
    : 0;
  const displayProductDiscount = previewData
    ? Math.max(0, previewData.totalProductAmount - previewData.finalProductAmount)
    : 0;
  const displayShopCount = previewData?.shops?.length ?? activeShopIds.length;
  const displayTotal =
    previewData?.finalTotalAmount ??
    Math.max(0, displaySubtotal - displayDiscount + displayRawShipping);
  const displaySelectedCount = previewData?.totalSelectedItems ?? selectedIds.length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
          Giỏ hàng của bạn
        </h1>
        <span className="text-sm text-[#434656]">
          {items.length} sản phẩm trong giỏ
        </span>
      </div>

      {isLoading && items.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#c3c5d9]/30 p-16 flex flex-col items-center justify-center gap-3 shadow-xs">
          <Loader2 className="w-8 h-8 text-[#0045cc] animate-spin" />
          <p className="text-sm text-[#737688]">Đang tải giỏ hàng...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#c3c5d9]/30 p-12 sm:p-16 flex flex-col items-center justify-center text-center shadow-xs">
          <ShoppingBag className="w-14 h-14 text-[#737688] mb-4 stroke-1" />
          <h2 className="text-lg font-semibold text-[#0b1c30]">Giỏ hàng đang trống</h2>
          <p className="text-sm text-[#737688] mt-1 max-w-md">
            Hãy khám phá các sản phẩm công nghệ chính hãng trên TechHub và thêm vào giỏ hàng nhé.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 bg-[#0045cc] hover:bg-[#0d5bff] text-white text-sm font-semibold rounded-xl shadow-sm transition-colors"
          >
            <span>Khám phá sản phẩm</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Shop item groups */}
          <div className="lg:col-span-8 space-y-4">
            {/* Select all bar */}
            <div className="bg-white rounded-xl border border-[#c3c5d9]/30 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 rounded border-[#c5c7d3] text-[#0045cc] focus:ring-[#0045cc] cursor-pointer"
                />
                <span className="text-sm font-medium text-[#0b1c30]">
                  Chọn tất cả ({availableItems.length} sản phẩm)
                </span>
              </label>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  disabled={deleteManyMutation.isPending}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deleteManyMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Xóa đã chọn ({selectedIds.length})</span>
                </button>
              )}
            </div>

            {/* Shop groups */}
            {shopGroups.map((group) => {
              const shopAvailableIds = group.items
                .filter(isItemSelectable)
                .map((i) => i.id);
              const isShopAllSelected =
                shopAvailableIds.length > 0 &&
                shopAvailableIds.every((id) => selectedIds.includes(id));

              return (
                <div
                  key={group.shopId}
                  className="bg-white rounded-xl border border-[#c3c5d9]/30 overflow-hidden shadow-xs"
                >
                  {/* Shop Header */}
                  <div className="px-4 sm:px-5 py-3.5 bg-[#f8faff] border-b border-[#eff4ff] flex flex-wrap items-center gap-2 sm:gap-3">
                    <input
                      type="checkbox"
                      checked={isShopAllSelected}
                      disabled={group.isShopPaused || shopAvailableIds.length === 0}
                      onChange={() => toggleSelectShop(group.items)}
                      aria-label={`Chọn tất cả sản phẩm từ ${group.shopName}`}
                      className="w-4 h-4 rounded border-[#c5c7d3] text-[#0045cc] focus:ring-[#0045cc] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                    <Store className="w-4 h-4 text-[#0045cc] shrink-0" />
                    <span className="font-semibold text-sm text-[#0b1c30] truncate min-w-0">
                      {group.shopName}
                    </span>
                    {group.isShopPaused && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        Shop tạm ngưng
                      </span>
                    )}
                  </div>

                  {/* Shop Items */}
                  <div className="divide-y divide-[#eff4ff]">
                    {group.items.map((item) => {
                      const isShopPaused = group.isShopPaused;
                      const isUnavailable = Boolean(
                        item.isOutOfStock || item.isAvailable === false
                      );
                      const isOverStock =
                        !isUnavailable &&
                        item.stockQuantity !== undefined &&
                        item.quantity > item.stockQuantity;
                      const isChecked = selectedIds.includes(item.id);
                      const isMaxStock =
                        item.stockQuantity !== undefined &&
                        item.quantity >= item.stockQuantity;
                      const previewItem = isChecked
                        ? previewItemMap.get(item.id)
                        : undefined;
                      const unitPrice = previewItem?.discountedUnitPrice ?? item.price;
                      const lineSubtotal =
                        previewItem?.finalItemSubtotal ?? item.price * item.quantity;
                      const hasItemDiscount =
                        Boolean(previewItem) && (previewItem?.itemDiscountAmount ?? 0) > 0;

                      return (
                        <div
                          key={item.id}
                          className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 ${
                            isUnavailable || isShopPaused ? "bg-slate-50/70 opacity-75" : ""
                          }`}
                        >
                          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isUnavailable || isShopPaused || isOverStock}
                              onChange={() => toggleSelectItem(item.id)}
                              aria-label={`Chọn ${item.title}`}
                              className="mt-1 sm:mt-0 w-4 h-4 rounded border-[#c5c7d3] text-[#0045cc] focus:ring-[#0045cc] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            />

                            {item.productSlug ? (
                              <Link
                                href={`/products/${item.productSlug}`}
                                className="shrink-0"
                              >
                                <ProductThumbnail
                                  src={item.imageUrl}
                                  alt={item.title}
                                  className="w-20 h-20 rounded-xl border border-[#eff4ff]"
                                />
                              </Link>
                            ) : (
                              <ProductThumbnail
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-20 h-20 rounded-xl border border-[#eff4ff] shrink-0"
                              />
                            )}

                            <div className="flex-1 min-w-0">
                              {item.productSlug ? (
                                <Link
                                  href={`/products/${item.productSlug}`}
                                  className="text-sm font-semibold text-[#0b1c30] hover:text-[#0045cc] line-clamp-2 transition-colors"
                                >
                                  {item.title}
                                </Link>
                              ) : (
                                <span className="text-sm font-semibold text-[#0b1c30] line-clamp-2">
                                  {item.title}
                                </span>
                              )}
                              {item.specs && (
                                <p className="text-xs text-[#737688] mt-1 line-clamp-1">
                                  {item.specs}
                                </p>
                              )}
                              {isUnavailable && (
                                <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-600">
                                  <AlertTriangle className="w-3 h-3" />
                                  Hết hàng / Ngừng kinh doanh
                                </span>
                              )}
                              {isOverStock && (
                                <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3" />
                                  Vượt quá tồn kho (còn {item.stockQuantity})
                                </span>
                              )}
                              <div className="mt-2 flex flex-wrap items-baseline gap-2 sm:hidden">
                                <span className="font-mono text-sm font-bold text-[#0045cc]">
                                  {formatCurrency(unitPrice)}
                                </span>
                                {hasItemDiscount && previewItem && (
                                  <span className="font-mono text-xs line-through text-[#737688]">
                                    {formatCurrency(previewItem.originalPrice)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Price, quantity, and remove action */}
                          <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 pl-7 sm:pl-0">
                            <div className="hidden sm:block text-right">
                              <div className="flex items-baseline justify-end gap-1.5">
                                {hasItemDiscount && previewItem && (
                                  <span className="font-mono text-xs line-through text-[#737688]">
                                    {formatCurrency(previewItem.originalPrice)}
                                  </span>
                                )}
                                <span
                                  className={`font-mono text-sm font-bold ${
                                    hasItemDiscount ? "text-[#0045cc]" : "text-[#0b1c30]"
                                  }`}
                                >
                                  {formatCurrency(unitPrice)}
                                </span>
                              </div>
                              {item.quantity > 1 && (
                                <div className="font-mono text-xs text-[#737688]">
                                  Tổng: {formatCurrency(lineSubtotal)}
                                </div>
                              )}
                            </div>

                            {/* Quantity stepper */}
                            <div className="inline-flex items-center border border-[#dce1ff] rounded-lg bg-white">
                              <button
                                type="button"
                                disabled={isLoading || isUnavailable || isShopPaused || item.quantity <= 1}
                                onClick={() => updateQuantity(item.id, -1)}
                                aria-label="Giảm số lượng"
                                className="w-8 h-8 flex items-center justify-center text-[#434656] hover:bg-[#eff4ff] rounded-l-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-9 text-center text-xs font-semibold font-mono text-[#0b1c30]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={isLoading || isUnavailable || isShopPaused || isMaxStock}
                                onClick={() => updateQuantity(item.id, 1)}
                                aria-label="Tăng số lượng"
                                className="w-8 h-8 flex items-center justify-center text-[#434656] hover:bg-[#eff4ff] rounded-r-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => removeItem(item.id)}
                              aria-label={`Xóa ${item.title}`}
                              className="p-2 text-[#737688] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right column: Vouchers and order summary */}
          <aside className="flex flex-col gap-4 lg:col-span-4 lg:sticky lg:top-[132px]">
            {selectedIds.length > 0 && (
              <UnifiedVoucherSection
                platformVouchers={platformVouchers}
                shopGroups={shopVoucherGroups}
                selectedPlatformVouchers={selectedPlatformVouchers}
                selectedShopVouchers={selectedShopVouchers}
                totalProductAmount={selectedProductSubtotal}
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
            )}
            <div className="bg-white rounded-xl border border-[#c3c5d9]/30 p-4 sm:p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-[#0b1c30] font-[family-name:var(--font-heading)] border-b border-[#c3c5d9]/20 pb-3">
                Tóm tắt giỏ hàng
              </h2>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-[#434656]">
                  <span>Tạm tính ({displaySelectedCount} sản phẩm)</span>
                  <span className="font-semibold text-[#0b1c30] font-mono">
                    {formatCurrency(displaySubtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#434656]">
                  <span>
                    Phí vận chuyển{displayShopCount > 0 ? ` (${displayShopCount} kiện)` : ""}
                  </span>
                  <span className="font-semibold text-[#0b1c30] font-mono">
                    {selectedIds.length === 0 || displayRawShipping === 0
                      ? formatCurrency(0)
                      : formatCurrency(displayRawShipping)}
                  </span>
                </div>
                {displayShippingDiscount > 0 && (
                  <div className="flex items-center justify-between text-[#006b5b]">
                    <span>Giảm giá vận chuyển</span>
                    <span className="font-semibold font-mono">
                      -{formatCurrency(displayShippingDiscount)}
                    </span>
                  </div>
                )}
                {displayProductDiscount > 0 && (
                  <div className="flex items-center justify-between text-[#006b5b]">
                    <span>Giảm giá sản phẩm</span>
                    <span className="font-semibold font-mono">
                      -{formatCurrency(displayProductDiscount)}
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
                    {previewMutation.isPending && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#0045cc]" />
                    )}
                    <span>{formatCurrency(displayTotal)}</span>
                  </div>
                </div>
                {displayDiscount > 0 && (
                  <div className="flex items-center justify-between text-xs text-[#006b5b] font-medium mt-1.5">
                    <span>Tổng tiết kiệm</span>
                    <span className="font-mono font-bold">
                      {formatCurrency(displayDiscount)}
                    </span>
                  </div>
                )}
              </div>

              {previewData?.warnings && previewData.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                  {previewData.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="hidden lg:block pt-2 border-t border-[#c3c5d9]/20 space-y-3">
                <button
                  type="button"
                  disabled={isBuyerSuspended || selectedIds.length === 0 || hasInvalidSelectedItem}
                  onClick={handleProceedToCheckout}
                  title={isBuyerSuspended ? "Tài khoản đang tạm ngưng quyền mua sắm" : undefined}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#0045cc] hover:bg-[#0d5bff] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold rounded-xl shadow-md transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>
                    {isBuyerSuspended
                      ? "Tài khoản tạm ngưng mua hàng"
                      : `Tiến hành thanh toán (${selectedIds.length})`}
                  </span>
                  {!isBuyerSuspended && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Sticky Bottom Bar */}
      {items.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#dce1ff] px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[#737688] truncate">
              Tổng cộng ({displaySelectedCount} sản phẩm)
            </div>
            <div className="text-base font-bold text-[#0045cc] font-mono">
              {formatCurrency(displayTotal)}
            </div>
            {displayDiscount > 0 && (
              <div className="text-xs text-[#006b5b] font-medium">
                Tiết kiệm {formatCurrency(displayDiscount)}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={isBuyerSuspended || selectedIds.length === 0 || hasInvalidSelectedItem}
            onClick={handleProceedToCheckout}
            className="shrink-0 inline-flex items-center gap-1.5 px-5 py-3 bg-[#0045cc] hover:bg-[#0d5bff] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span>
              {isBuyerSuspended ? "Tạm ngưng" : `Thanh toán (${selectedIds.length})`}
            </span>
            {!isBuyerSuspended && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  );
}
