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
import { usePreviewCartMutation } from "@/features/cart/hooks/useCartQueries";
import {
  loadSelectedCartItemIds,
  saveSelectedCartItemIds,
} from "@/features/cart/utils/cartSelectionStorage";
import type { CartItem, CartPreviewResponse } from "@/types/cart";

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(amount);
}

export function CartView() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, isLoading } = useCart();
  const previewMutation = usePreviewCartMutation();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [previewData, setPreviewData] = useState<CartPreviewResponse | null>(null);

  // Initialize selection from sessionStorage or default to all available items
  useEffect(() => {
    if (hasInitialized || items.length === 0) return;
    const savedIds = loadSelectedCartItemIds();
    const availableIds = new Set(
      items
        .filter((item) => !item.isOutOfStock && item.isAvailable !== false)
        .map((item) => item.id)
    );
    const validSaved = savedIds.filter((id) => availableIds.has(id));
    setSelectedIds(validSaved.length > 0 ? validSaved : Array.from(availableIds));
    setHasInitialized(true);
  }, [items, hasInitialized]);

  // Sync selection when items are removed from cart
  useEffect(() => {
    if (!hasInitialized) return;
    const currentAvailableIds = new Set(
      items
        .filter((item) => !item.isOutOfStock && item.isAvailable !== false)
        .map((item) => item.id)
    );
    setSelectedIds((prev) => prev.filter((id) => currentAvailableIds.has(id)));
  }, [items, hasInitialized]);

  // Fetch cart preview whenever selection or quantities change
  useEffect(() => {
    if (selectedIds.length === 0) {
      setPreviewData(null);
      return;
    }
    const timer = setTimeout(() => {
      previewMutation.mutate(
        { selectedCartItemIds: selectedIds },
        {
          onSuccess: (res) => {
            if (res.data) {
              setPreviewData(res.data);
            }
          },
        }
      );
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, items]);

  const availableItems = useMemo(
    () => items.filter((item) => !item.isOutOfStock && item.isAvailable !== false),
    [items]
  );

  const isAllSelected =
    availableItems.length > 0 &&
    availableItems.every((item) => selectedIds.includes(item.id));

  // Group cart items by shop
  const shopGroups = useMemo(() => {
    const map = new Map<string, { shopId: string; shopName: string; items: CartItem[] }>();
    for (const item of items) {
      const shopId = item.storeId || "default-shop";
      const shopName = item.storeName || "TechHub Store";
      if (!map.has(shopId)) {
        map.set(shopId, { shopId, shopName, items: [] });
      }
      map.get(shopId)!.items.push(item);
    }
    return Array.from(map.values());
  }, [items]);

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(availableItems.map((i) => i.id));
    }
  };

  const toggleSelectShop = (shopItems: CartItem[]) => {
    const shopAvailableIds = shopItems
      .filter((i) => !i.isOutOfStock && i.isAvailable !== false)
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
    for (const id of selectedIds) {
      await removeItem(id);
    }
    setSelectedIds([]);
  };

  const handleProceedToCheckout = () => {
    if (selectedIds.length === 0) return;
    saveSelectedCartItemIds(selectedIds);
    router.push("/checkout");
  };

  const fallbackSubtotal = useMemo(
    () =>
      items
        .filter((i) => selectedIds.includes(i.id))
        .reduce((sum, i) => sum + i.price * i.quantity, 0),
    [items, selectedIds]
  );

  const displaySubtotal = previewData?.totalProductAmount ?? fallbackSubtotal;
  const displaySelectedCount = previewData?.totalSelectedItems ?? selectedIds.length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      {/* Stepper */}
      <nav aria-label="Tiến trình mua hàng" className="mb-6 sm:mb-8">
        <ol className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm font-medium">
          <li className="flex items-center gap-2 text-[#0045cc] font-semibold">
            <span className="w-6 h-6 rounded-full bg-[#0045cc] text-white flex items-center justify-center text-xs font-bold">
              1
            </span>
            <span>Giỏ hàng</span>
          </li>
          <span className="text-[#c5c7d3]">/</span>
          <li className="flex items-center gap-2 text-[#737688]">
            <span className="w-6 h-6 rounded-full bg-[#eff4ff] text-[#737688] flex items-center justify-center text-xs font-semibold">
              2
            </span>
            <span>Thanh toán</span>
          </li>
          <span className="text-[#c5c7d3]">/</span>
          <li className="flex items-center gap-2 text-[#737688]">
            <span className="w-6 h-6 rounded-full bg-[#eff4ff] text-[#737688] flex items-center justify-center text-xs font-semibold">
              3
            </span>
            <span>Hoàn tất</span>
          </li>
        </ol>
      </nav>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
          Giỏ hàng của bạn
        </h1>
        <span className="text-sm text-[#434656]">
          {items.length} sản phẩm trong giỏ
        </span>
      </div>

      {isLoading && items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#eff4ff] p-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 text-[#0045cc] animate-spin" />
          <p className="text-sm text-[#737688]">Đang tải giỏ hàng...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#eff4ff] p-12 sm:p-16 flex flex-col items-center justify-center text-center">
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
            <div className="bg-white rounded-2xl border border-[#eff4ff] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa đã chọn ({selectedIds.length})</span>
                </button>
              )}
            </div>

            {/* Shop groups */}
            {shopGroups.map((group) => {
              const shopAvailableIds = group.items
                .filter((i) => !i.isOutOfStock && i.isAvailable !== false)
                .map((i) => i.id);
              const isShopAllSelected =
                shopAvailableIds.length > 0 &&
                shopAvailableIds.every((id) => selectedIds.includes(id));

              return (
                <div
                  key={group.shopId}
                  className="bg-white rounded-2xl border border-[#eff4ff] overflow-hidden shadow-xs"
                >
                  {/* Shop Header */}
                  <div className="px-4 sm:px-5 py-3.5 bg-[#f8faff] border-b border-[#eff4ff] flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isShopAllSelected}
                      disabled={shopAvailableIds.length === 0}
                      onChange={() => toggleSelectShop(group.items)}
                      className="w-4 h-4 rounded border-[#c5c7d3] text-[#0045cc] focus:ring-[#0045cc] cursor-pointer disabled:opacity-40"
                    />
                    <Store className="w-4 h-4 text-[#0045cc] shrink-0" />
                    <span className="font-semibold text-sm text-[#0b1c30] truncate">
                      {group.shopName}
                    </span>
                  </div>

                  {/* Shop Items */}
                  <div className="divide-y divide-[#eff4ff]">
                    {group.items.map((item) => {
                      const isUnavailable = Boolean(
                        item.isOutOfStock || item.isAvailable === false
                      );
                      const isChecked = selectedIds.includes(item.id);
                      const isMaxStock =
                        item.stockQuantity !== undefined &&
                        item.quantity >= item.stockQuantity;

                      return (
                        <div
                          key={item.id}
                          className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 ${
                            isUnavailable ? "bg-slate-50/70 opacity-75" : ""
                          }`}
                        >
                          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isUnavailable}
                              onChange={() => toggleSelectItem(item.id)}
                              aria-label={`Chọn ${item.title}`}
                              className="mt-1 sm:mt-0 w-4 h-4 rounded border-[#c5c7d3] text-[#0045cc] focus:ring-[#0045cc] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            />

                            <ProductThumbnail
                              src={item.imageUrl}
                              alt={item.title}
                              className="w-20 h-20 rounded-xl border border-[#eff4ff] shrink-0"
                            />

                            <div className="flex-1 min-w-0">
                              <Link
                                href={`/products/${item.productId || item.id}`}
                                className="text-sm font-semibold text-[#0b1c30] hover:text-[#0045cc] line-clamp-2 transition-colors"
                              >
                                {item.title}
                              </Link>
                              {item.specs && (
                                <p className="text-xs text-[#737688] mt-1 line-clamp-1">
                                  {item.specs}
                                </p>
                              )}
                              {isUnavailable && (
                                <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-600">
                                  <AlertTriangle className="w-3 h-3" />
                                  Hết hàng / Ngừng kinh doanh
                                </span>
                              )}
                              <div className="mt-2 font-mono text-sm font-bold text-[#0045cc] sm:hidden">
                                {formatCurrency(item.price)}
                              </div>
                            </div>
                          </div>

                          {/* Giá, Số lượng, Xóa */}
                          <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 pl-7 sm:pl-0">
                            <div className="hidden sm:block text-right">
                              <div className="font-mono text-sm font-bold text-[#0b1c30]">
                                {formatCurrency(item.price)}
                              </div>
                              {item.quantity > 1 && (
                                <div className="font-mono text-xs text-[#737688]">
                                  Tổng: {formatCurrency(item.price * item.quantity)}
                                </div>
                              )}
                            </div>

                            {/* Quantity stepper */}
                            <div className="inline-flex items-center border border-[#dce1ff] rounded-lg bg-white">
                              <button
                                type="button"
                                disabled={isLoading || isUnavailable || item.quantity <= 1}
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
                                disabled={isLoading || isUnavailable || isMaxStock}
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

          {/* Right column: Desktop sticky summary */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-[132px]">
            <div className="bg-white rounded-2xl border border-[#eff4ff] p-6 shadow-xs space-y-5">
              <h2 className="text-lg font-bold text-[#0b1c30] font-[family-name:var(--font-heading)]">
                Tóm tắt giỏ hàng
              </h2>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-[#434656]">
                  <span>Sản phẩm đã chọn</span>
                  <span className="font-semibold text-[#0b1c30] font-mono">
                    {displaySelectedCount}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#434656]">
                  <span>Tạm tính tiền hàng</span>
                  <span className="font-bold text-lg text-[#0045cc] font-mono">
                    {formatCurrency(displaySubtotal)}
                  </span>
                </div>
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

              <div className="pt-2 border-t border-[#eff4ff] space-y-3">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleProceedToCheckout}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#0045cc] hover:bg-[#0d5bff] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl shadow-md transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Tiến hành thanh toán ({selectedIds.length})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="flex items-center justify-center gap-1.5 text-xs text-[#737688]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Chọn voucher & địa chỉ ở bước tiếp theo</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Sticky Bottom Bar */}
      {items.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#dce1ff] px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#737688]">
              Tạm tính ({displaySelectedCount} sản phẩm)
            </div>
            <div className="text-base font-bold text-[#0045cc] font-mono">
              {formatCurrency(displaySubtotal)}
            </div>
          </div>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleProceedToCheckout}
            className="inline-flex items-center gap-1.5 px-5 py-3 bg-[#0045cc] hover:bg-[#0d5bff] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Thanh toán ({selectedIds.length})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
