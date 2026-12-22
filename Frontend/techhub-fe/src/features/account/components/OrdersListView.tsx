"use client";

import React, { useState, useMemo } from "react";
import { toast } from "@/lib/toast";
import { isSafeExternalRedirectUrl } from "@/lib/security";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ProductThumbnail, ScrollableTabsWrapper } from "@/components/shared";
import { Pagination } from "@/components/shared/Pagination";
import {
  Search,
  Store,
  Eye,
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  CreditCard,
  Truck,
  Check,
  Loader2,
  AlertCircle,
} from "lucide-react";
import {
  useBuyerOrdersQuery,
  useCompleteOrderMutation,
  useReturnRequestStatusesQuery,
  useReorderMutation,
  useRetryOrderPaymentMutation,
} from "@/features/orders/hooks/useOrderQueries";
import type { OrderStatus } from "@/types/enums";
import type { BuyerOrderResponse, BuyerOrderItemResponse } from "@/types/order";
import { CancelOrderModal } from "./CancelOrderModal";
import { ReturnRefundModal } from "./ReturnRefundModal";
import { AccountPageHeader } from "./AccountPageHeader";

const TABS: { label: string; status: OrderStatus | "ALL" }[] = [
  { label: "Tất cả đơn", status: "ALL" },
  { label: "Chờ thanh toán", status: "PENDING_PAYMENT" },
  { label: "Chờ xác nhận", status: "PENDING_CONFIRMATION" },
  { label: "Đang xử lý", status: "CONFIRMED" },
  { label: "Đang giao", status: "SHIPPING" },
  { label: "Đã giao", status: "DELIVERED" },
  { label: "Hoàn thành", status: "COMPLETED" },
  { label: "Đã hủy", status: "CANCELLED" },
];

export function OrdersListView() {
  const [activeTab, setActiveTab] = useState<OrderStatus | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const { data: pageData, isLoading, error, refetch } = useBuyerOrdersQuery({
    status: activeTab,
    keyword: debouncedKeyword || undefined,
    page,
    size: pageSize,
  });

  // Probe return outcomes for completed cards
  const completedOrderIds = useMemo(
    () => (pageData?.content ?? []).filter((o) => o.status === "COMPLETED").map((o) => o.orderId),
    [pageData]
  );
  const { data: returnStatuses } = useReturnRequestStatusesQuery(completedOrderIds);

  const completeOrderMutation = useCompleteOrderMutation();
  const retryOrderPaymentMutation = useRetryOrderPaymentMutation();
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const reorderMutation = useReorderMutation();
  const router = useRouter();

  // Modals state
  const [cancelTargetOrder, setCancelTargetOrder] = useState<BuyerOrderResponse | null>(null);
  const [returnTargetOrder, setReturnTargetOrder] = useState<BuyerOrderResponse | null>(null);
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);

  const handleReorder = async (orderId: string) => {
    try {
      setReorderingOrderId(orderId);
      const res = await reorderMutation.mutateAsync(orderId);
      const data = res.data;
      if (data) {
        if (data.itemsAddedSuccessfully > 0) {
          toast.success(
            `Đã thêm ${data.itemsAddedSuccessfully} sản phẩm vào giỏ hàng.${
              data.unavailableItems.length > 0
                ? ` (${data.unavailableItems.length} sản phẩm đã hết hàng)`
                : ""
            }`
          );
          router.push("/cart");
        } else {
          toast.warning("Các sản phẩm trong đơn hàng hiện đã hết hàng.");
        }
      }
    } catch {
      toast.error("Không thể mua lại đơn hàng. Vui lòng thử lại sau.");
    } finally {
      setReorderingOrderId(null);
    }
  };

  const formatPrice = (val?: number | string | null) => {
    if (val === undefined || val === null) return "0₫";
    const num = typeof val === "string" ? parseFloat(val) : val;
    if (isNaN(num)) return "0₫";
    return new Intl.NumberFormat("vi-VN").format(num) + "₫";
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedKeyword(searchQuery.trim());
    setPage(0);
  };

  const handleConfirmReceipt = async (orderId: string) => {
    try {
      await completeOrderMutation.mutateAsync(orderId);
      toast.success("Đã xác nhận nhận hàng thành công!");
      refetch();
    } catch {
      toast.error("Không thể xác nhận nhận hàng. Vui lòng thử lại.");
    }
  };

  const handleRetryPayment = async (orderId: string) => {
    try {
      setRetryingOrderId(orderId);
      const res = await retryOrderPaymentMutation.mutateAsync({ orderId });
      if (res.data?.paymentUrl && isSafeExternalRedirectUrl(res.data.paymentUrl)) {
        window.location.href = res.data.paymentUrl;
      } else {
        toast.error("Không tìm thấy đường dẫn thanh toán hợp lệ. Vui lòng thử lại.");
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errObj?.response?.data?.message || errObj?.message || "Không thể tạo liên kết thanh toán lại.");
    } finally {
      setRetryingOrderId(null);
    }
  };

  const orders = pageData?.content || [];

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Top Controls: Title & Search Bar */}
      <AccountPageHeader
        title="Đơn mua của tôi"
        subtitle="Theo dõi trạng thái và lịch sử đơn hàng của bạn"
        action={
          <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80 lg:w-96">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã đơn, tên Shop hoặc sản phẩm..."
              aria-label="Tìm kiếm đơn hàng"
              className="w-full h-11 pl-10 pr-24 rounded-2xl bg-white border border-[#c3c5d9]/30 text-xs text-[#0b1c30] placeholder:text-[#737688] focus:outline-none focus:ring-2 focus:ring-[#0045cc]/20 focus:border-[#0045cc] transition-all shadow-sm"
            />
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#737688]" />
            {(searchQuery || debouncedKeyword) && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setSearchQuery("");
                  setDebouncedKeyword("");
                  setPage(0);
                }}
                className="absolute right-20 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#737688] hover:text-[#0b1c30] hover:bg-[#eff4ff] cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-xl bg-[#0045cc] text-white text-xs font-semibold hover:bg-[#0d5bff] transition-colors cursor-pointer"
            >
              Tìm
            </button>
          </form>
        }
      />

      {/* Order Status Tabs */}
      <ScrollableTabsWrapper
        className="pb-1 border-b border-[#eff4ff]"
        containerClassName="border-b border-[#eff4ff]"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.status;
          return (
            <button
              key={tab.label}
              onClick={() => {
                setActiveTab(tab.status);
                setPage(0);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? "bg-[#0045cc] text-white shadow-sm"
                  : "bg-white text-[#434656] hover:bg-[#eff4ff] hover:text-[#0b1c30] border border-[#c3c5d9]/20"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </ScrollableTabsWrapper>

      {error && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Không thể tải danh sách đơn hàng từ máy chủ.</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Orders List Container */}
      <div className="flex flex-col gap-5">
        {isLoading ? (
          <div className="w-full h-64 flex items-center justify-center bg-white rounded-2xl border border-[#c3c5d9]/25">
            <Loader2 className="w-8 h-8 animate-spin text-[#0045cc]" />
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-[#c3c5d9]/25 flex flex-col items-center justify-center gap-3">
            <div className="w-16 h-16 rounded-full bg-[#eff4ff] flex items-center justify-center text-[#737688]">
              <Search className="w-7 h-7" />
            </div>
            <h3 className="font-heading font-bold text-base text-[#0b1c30]">
              Chưa có đơn hàng nào
            </h3>
            <p className="text-xs text-[#737688] max-w-sm">
              Không tìm thấy đơn hàng nào phù hợp trong mục này.
            </p>
            <Link
              href="/products"
              className="mt-2 px-5 py-2.5 rounded-xl bg-[#0045cc] text-white text-xs font-bold hover:bg-[#0d5bff] transition-colors"
            >
              Khám phá sản phẩm
            </Link>
          </div>
        ) : (
          orders.map((order: BuyerOrderResponse) => {
            const isDelivered = order.status === "DELIVERED";
            const isCompleted = order.status === "COMPLETED";
            const isPendingPayment = order.status === "PENDING_PAYMENT";
            const canCancelOrRequest =
              order.status === "PENDING_PAYMENT" ||
              order.status === "PENDING_CONFIRMATION" ||
              order.status === "CONFIRMED" ||
              order.status === "PREPARING";

            return (
              <div
                key={order.orderId}
                className="bg-white rounded-2xl border border-[#c3c5d9]/25 shadow-sm overflow-hidden flex flex-col transition-all hover:border-[#0045cc]/30"
              >
                {/* Order Header */}
                <div className="bg-[#eff4ff]/60 px-4 sm:px-5 py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5 border-b border-[#eff4ff]">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 min-w-0">
                    {order.shopSlug ? (
                      <Link
                        href={`/shops/${encodeURIComponent(order.shopSlug)}`}
                        className="flex items-center gap-1.5 text-xs font-bold text-[#0b1c30] hover:text-[#0045cc] transition-colors cursor-pointer group truncate"
                      >
                        <Store className="w-4 h-4 text-[#0045cc] shrink-0" />
                        <span className="group-hover:underline truncate">{order.shopName}</span>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1c30] truncate">
                        <Store className="w-4 h-4 text-[#0045cc] shrink-0" />
                        <span className="truncate">{order.shopName}</span>
                      </div>
                    )}
                    <span className="hidden sm:inline text-[#c3c5d9]">•</span>
                    <span className="text-xs text-[#737688] font-mono break-all sm:break-normal">
                      #{order.orderNumber}
                    </span>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-1 sm:pt-0 border-t sm:border-t-0 border-[#c3c5d9]/15">
                    <span className="text-[11px] text-[#737688]">
                      {new Date(order.createdAt).toLocaleDateString("vi-VN")}
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full uppercase tracking-wider ${
                        order.status === "COMPLETED"
                          ? "bg-[#006b5b]/10 text-[#006b5b]"
                          : order.status === "SHIPPING" || order.status === "DELIVERED"
                          ? "bg-[#0045cc]/10 text-[#0045cc]"
                          : order.status === "CANCELLED"
                          ? "bg-[#ba1a1a]/10 text-[#ba1a1a]"
                          : order.status === "RETURN_REQUESTED"
                          ? "bg-[#7c2d12]/10 text-[#7c2d12]"
                          : order.status === "REFUNDED"
                          ? "bg-[#6d28d9]/10 text-[#6d28d9]"
                          : "bg-[#f59e0b]/10 text-[#b45309]"
                      }`}
                    >
                      {order.statusDescription || order.status}
                    </span>
                  </div>
                </div>

                {/* Flag completed orders with rejected returns */}
                {order.status === "COMPLETED" &&
                  returnStatuses?.[order.orderId] === "REJECTED" && (
                    <div className="px-5 py-2 bg-rose-50 border-y border-rose-100 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                      <span className="text-[11px] font-semibold text-rose-800 break-words">
                        Yêu cầu trả hàng / hoàn tiền đã bị từ chối — xem chi tiết
                      </span>
                    </div>
                  )}

                {/* Items List */}
                <div className="divide-y divide-[#eff4ff]">
                  {order.items.map((item: BuyerOrderItemResponse) => {
                    const unitPrice =
                      item.discountedUnitPrice ??
                      item.originalPrice ??
                      item.price ??
                      0;
                    const subtotal =
                      item.finalSubtotal ??
                      item.subtotal ??
                      unitPrice * item.quantity;
                    const hasDiscount =
                      item.originalPrice !== undefined &&
                      item.discountedUnitPrice !== undefined &&
                      item.discountedUnitPrice < item.originalPrice;

                    const productTarget = item.productSlug || item.productId;
                    const productHref = productTarget
                      ? `/products/${encodeURIComponent(productTarget)}`
                      : null;

                    return (
                      <div
                        key={item.orderItemId}
                        className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 flex-1 min-w-0">
                          {productHref ? (
                            <Link href={productHref} className="shrink-0">
                              <ProductThumbnail
                                src={item.imageUrl}
                                alt={item.productName}
                                sizeClassName="w-20 h-20"
                              />
                            </Link>
                          ) : (
                            <ProductThumbnail
                              src={item.imageUrl}
                              alt={item.productName}
                              sizeClassName="w-20 h-20"
                            />
                          )}

                          <div className="flex flex-col min-w-0">
                            {productHref ? (
                              <Link
                                href={productHref}
                                className="text-sm font-bold text-[#0b1c30] hover:text-[#0045cc] hover:underline transition-colors line-clamp-2 leading-snug"
                              >
                                {item.productName}
                              </Link>
                            ) : (
                              <h3 className="text-sm font-bold text-[#0b1c30] line-clamp-2 leading-snug">
                                {item.productName}
                              </h3>
                            )}
                            <div className="flex items-center gap-2 mt-1 text-xs text-[#737688]">
                              <span className="bg-[#eff4ff] px-2 py-0.5 rounded text-[11px] font-medium text-[#434656]">
                                {item.variantName}
                              </span>
                              <span>
                                <strong className="text-[#0b1c30]">x{item.quantity}</strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Item Pricing */}
                        <div className="flex flex-col items-end self-end md:self-auto shrink-0 w-full md:w-auto">
                          {hasDiscount ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs text-[#737688] line-through">
                                {formatPrice(item.originalPrice)}
                              </span>
                              <span className="text-sm font-bold text-[#0b1c30]">
                                {formatPrice(unitPrice)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm font-bold text-[#0b1c30]">
                              {formatPrice(unitPrice)}
                            </span>
                          )}
                          <span className="text-[11px] text-[#737688]">
                            Tạm tính: {formatPrice(subtotal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Order Footer & Actions */}
                <div className="bg-[#eff4ff]/20 p-5 border-t border-[#eff4ff] flex flex-col md:flex-row items-end md:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center justify-end w-full md:w-auto gap-2 sm:gap-3 text-xs text-[#737688]">
                    <span>Thanh toán: <strong className="text-[#0b1c30] font-semibold">{order.paymentMethod}</strong></span>
                    <span>•</span>
                    <span>Trạng thái: <strong className="text-[#0b1c30] font-semibold">{order.paymentStatus}</strong></span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 w-full md:w-auto justify-end">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xs text-[#737688]">Tổng tiền:</span>
                      <span className="text-base font-bold text-[#0045cc]">
                        {formatPrice(order.totalAmount)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 justify-end">
                      <Link
                        href={`/account/orders/${order.orderId}`}
                        className="px-4 py-2 rounded-xl border border-[#c3c5d9]/40 hover:bg-[#eff4ff] text-[#0b1c30] text-xs font-semibold transition-colors flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#737688]" />
                        <span>Chi tiết</span>
                      </Link>

                      {/* Pending payment: pay now */}
                      {isPendingPayment && (
                        <button
                          type="button"
                          onClick={() => handleRetryPayment(order.orderId)}
                          disabled={retryingOrderId === order.orderId}
                          className="px-4 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {retryingOrderId === order.orderId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CreditCard className="w-3.5 h-3.5" />
                          )}
                          <span>{retryingOrderId === order.orderId ? "Đang kết nối..." : "Thanh toán ngay"}</span>
                        </button>
                      )}

                      {/* Delivered: Confirm Receipt */}
                      {isDelivered && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleConfirmReceipt(order.orderId)}
                            disabled={completeOrderMutation.isPending}
                            className="px-4 py-2 rounded-xl bg-[#006b5b] hover:bg-[#008b77] text-white text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Đã nhận được hàng</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReturnTargetOrder(order)}
                            className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Trả hàng / Hoàn tiền</span>
                          </button>
                        </>
                      )}

                      {/* Reorder: For Completed or Cancelled orders */}
                      {(isCompleted || order.status === "CANCELLED") && (
                        <button
                          type="button"
                          onClick={() => handleReorder(order.orderId)}
                          disabled={reorderingOrderId === order.orderId}
                          className="px-4 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {reorderingOrderId === order.orderId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Mua lại</span>
                        </button>
                      )}

                      {/* Cancel or Request Cancellation */}
                      {canCancelOrRequest && (
                        <button
                          type="button"
                          onClick={() => setCancelTargetOrder(order)}
                          className="px-4 py-2 rounded-xl border border-[#ba1a1a]/30 text-[#ba1a1a] hover:bg-[#ba1a1a]/10 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5 inline mr-1" />
                          {isPendingPayment ? "Hủy đơn" : "Yêu cầu hủy"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {pageData && pageData.totalElements > 0 && (
        <div className="bg-white rounded-2xl border border-[#c3c5d9]/25 shadow-sm overflow-hidden">
          <Pagination
            page={page}
            size={pageSize}
            totalElements={pageData.totalElements}
            totalPages={pageData.totalPages}
            onPageChange={setPage}
            onSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(0);
            }}
            sizeOptions={[5, 10, 20, 50]}
            isLoading={isLoading}
          />
        </div>
      )}

      {/* Cancel Order Modal */}
      {cancelTargetOrder && (
        <CancelOrderModal
          orderId={cancelTargetOrder.orderId}
          orderNumber={cancelTargetOrder.orderNumber}
          shopName={cancelTargetOrder.shopName}
          status={cancelTargetOrder.status}
          isOpen={Boolean(cancelTargetOrder)}
          onClose={() => setCancelTargetOrder(null)}
          onSuccess={(isDirect) => {
            toast.success(
              isDirect
                ? "Đơn hàng đã được hủy."
                : "Đã gửi yêu cầu hủy đơn tới cửa hàng."
            );
            refetch();
          }}
        />
      )}

      {/* Return & Refund Modal */}
      {returnTargetOrder && (
        <ReturnRefundModal
          orderId={returnTargetOrder.orderId}
          orderNumber={returnTargetOrder.orderNumber}
          shopName={returnTargetOrder.shopName}
          totalAmount={returnTargetOrder.totalAmount}
          paymentMethod={returnTargetOrder.paymentMethod}
          isOpen={Boolean(returnTargetOrder)}
          onClose={() => setReturnTargetOrder(null)}
          onSuccess={() => {
            toast.success("Return & Refund request submitted successfully.");
            refetch();
          }}
        />
      )}

    </div >
  );
}
