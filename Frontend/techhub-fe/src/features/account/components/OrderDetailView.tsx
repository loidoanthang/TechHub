"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { isSafeExternalRedirectUrl } from "@/lib/security";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ProductThumbnail } from "@/components/shared";
import {
  ArrowLeft,
  Store,
  Phone,
  MapPin,
  Clock,
  ShieldCheck,
  Truck,
  CreditCard,
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  Loader2,
  AlertCircle,
  Star,
} from "lucide-react";
import {
  useBuyerOrderDetailQuery,
  useCompleteOrderMutation,
  useReturnRequestQuery,
  useCancelReturnRequestMutation,
  useReorderMutation,
  useRetryOrderPaymentMutation,
} from "@/features/orders/hooks/useOrderQueries";
import type { OrderStatus } from "@/types/enums";
import type { BuyerOrderItemResponse } from "@/types/order";
import { CancelOrderModal } from "./CancelOrderModal";
import { ReturnRefundModal } from "./ReturnRefundModal";
import { ReviewProductModal } from "./ReviewProductModal";
import { TimelineStepNode } from "./TimelineStepNode";
import { TimelineStepInfo } from "./TimelineStepInfo";
import { buildNormalizedTimeline } from "@/features/orders/utils/orderTimelineMapper";

interface OrderDetailViewProps {
  orderId: string;
}

export function OrderDetailView({ orderId }: OrderDetailViewProps) {
  const { data: order, isLoading, error, refetch } = useBuyerOrderDetailQuery(orderId);
  const { data: returnRequest } = useReturnRequestQuery(orderId);
  const completeOrderMutation = useCompleteOrderMutation();
  const cancelReturnRequestMutation = useCancelReturnRequestMutation();
  const retryOrderPaymentMutation = useRetryOrderPaymentMutation();
  const [isRetryingPayment, setIsRetryingPayment] = useState(false);
  const reorderMutation = useReorderMutation();
  const router = useRouter();

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [selectedReviewItem, setSelectedReviewItem] =
    useState<BuyerOrderItemResponse | null>(null);

  const handleReorder = async () => {
    if (!order) return;
    try {
      setIsReordering(true);
      const res = await reorderMutation.mutateAsync(order.orderId);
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
      setIsReordering(false);
    }
  };

  const formatPrice = (val?: number | string | null) => {
    if (val === undefined || val === null) return "0₫";
    const num = typeof val === "string" ? parseFloat(val) : val;
    if (isNaN(num)) return "0₫";
    return new Intl.NumberFormat("vi-VN").format(num) + "₫";
  };

  const handleConfirmReceipt = async () => {
    if (!order) return;
    try {
      await completeOrderMutation.mutateAsync(order.orderId);
      toast.success("Đã xác nhận nhận hàng thành công!");
      refetch();
    } catch {
      toast.error("Không thể xác nhận nhận hàng.");
    }
  };

  const handleCancelReturnRequest = async () => {
    if (!returnRequest) return;
    try {
      await cancelReturnRequestMutation.mutateAsync(returnRequest.id);
      toast.success("Đã hủy yêu cầu trả hàng thành công.");
      refetch();
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errObj?.response?.data?.message || errObj?.message || "Không thể hủy yêu cầu trả hàng.");
    }
  };

  const handleRetryPayment = async () => {
    if (!order) return;
    try {
      setIsRetryingPayment(true);
      const res = await retryOrderPaymentMutation.mutateAsync({ orderId: order.orderId });
      if (res.data?.paymentUrl && isSafeExternalRedirectUrl(res.data.paymentUrl)) {
        window.location.href = res.data.paymentUrl;
      } else {
        toast.error("Không tìm thấy đường dẫn thanh toán hợp lệ. Vui lòng thử lại.");
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errObj?.response?.data?.message || errObj?.message || "Không thể tạo liên kết thanh toán lại.");
    } finally {
      setIsRetryingPayment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full h-96 flex items-center justify-center bg-white rounded-2xl border border-[#c3c5d9]/25">
        <Loader2 className="w-8 h-8 animate-spin text-[#0045cc]" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="w-full bg-white rounded-2xl p-8 border border-[#c3c5d9]/25 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-10 h-10 text-amber-500" />
        <h2 className="text-lg font-bold text-[#0b1c30]">Không tìm thấy đơn hàng</h2>
        <p className="text-xs text-[#737688]">
          Không thể tải thông tin cho đơn hàng #{orderId}. Đơn hàng có thể không tồn tại hoặc không thuộc tài khoản của bạn.
        </p>
        <Link
          href="/account/orders"
          className="px-5 py-2.5 rounded-xl bg-[#0045cc] text-white text-xs font-semibold"
        >
          Quay lại Đơn mua của tôi
        </Link>
      </div>
    );
  }

  const isDelivered = order.status === "DELIVERED";
  const isCompleted = order.status === "COMPLETED";
  const isPendingPayment = order.status === "PENDING_PAYMENT";
  const canCancelOrRequest =
    order.status === "PENDING_PAYMENT" ||
    order.status === "PENDING_CONFIRMATION" ||
    order.status === "CONFIRMED" ||
    order.status === "PREPARING";

  const RETURN_STATUS_UI: Record<
    string,
    {
      containerClass: string;
      iconClass: string;
      titleClass: string;
      badgeClass: string;
      badgeLabel: string;
      title: string;
    }
  > = {
    PENDING: {
      containerClass: "bg-amber-50 border-amber-200",
      iconClass: "text-amber-600",
      titleClass: "text-amber-900",
      badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
      badgeLabel: "Chờ phản hồi",
      title: "Yêu cầu trả hàng đang chờ shop phản hồi",
    },
    APPROVED: {
      containerClass: "bg-emerald-50 border-emerald-200",
      iconClass: "text-emerald-600",
      titleClass: "text-emerald-900",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      badgeLabel: "Đã chấp thuận",
      title: "Yêu cầu trả hàng đã được shop chấp thuận",
    },
    IN_PROGRESS: {
      containerClass: "bg-blue-50 border-blue-200",
      iconClass: "text-blue-600",
      titleClass: "text-blue-900",
      badgeClass: "bg-blue-100 text-blue-800 border-blue-300",
      badgeLabel: "Đang xử lý",
      title: "Yêu cầu trả hàng đang được xử lý & hoàn tiền",
    },
    COMPLETED: {
      containerClass: "bg-emerald-50 border-emerald-200",
      iconClass: "text-emerald-600",
      titleClass: "text-emerald-900",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      badgeLabel: "Hoàn tất",
      title: "Yêu cầu trả hàng / hoàn tiền đã hoàn tất",
    },
    REJECTED: {
      containerClass: "bg-rose-50 border-rose-200",
      iconClass: "text-rose-600",
      titleClass: "text-rose-900",
      badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
      badgeLabel: "Từ chối",
      title: "Yêu cầu trả hàng / hoàn tiền đã bị từ chối",
    },
    CANCELLED: {
      containerClass: "bg-slate-50 border-slate-200",
      iconClass: "text-slate-600",
      titleClass: "text-slate-800",
      badgeClass: "bg-slate-200 text-slate-700 border-slate-300",
      badgeLabel: "Đã hủy",
      title: "Yêu cầu trả hàng đã được hủy",
    },
  };

  const returnStatusKey = returnRequest ? String(returnRequest.status) : "";
  const returnUi =
    RETURN_STATUS_UI[returnStatusKey] ?? {
      containerClass: "bg-amber-50 border-amber-200",
      iconClass: "text-amber-600",
      titleClass: "text-amber-900",
      badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
      badgeLabel: returnRequest?.statusDescription || returnStatusKey,
      title: returnRequest?.statusDescription || "Trạng thái yêu cầu trả hàng",
    };

  const normalizedTimeline = buildNormalizedTimeline(order.timeline, order.status);

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Back Button & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#eff4ff]">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            href="/account/orders"
            aria-label="Quay lại danh sách đơn hàng"
            className="p-2 rounded-xl bg-white border border-[#c3c5d9]/30 text-[#434656] hover:bg-[#eff4ff] hover:text-[#0045cc] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight break-all">
                Chi tiết đơn #{order.orderNumber}
              </h1>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase shrink-0 ${
                  order.status === "COMPLETED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : order.status === "SHIPPING" || order.status === "DELIVERED"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : order.status === "CANCELLED"
                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                    : order.status === "RETURN_REQUESTED"
                    ? "bg-orange-100 text-orange-900 border border-orange-300"
                    : order.status === "REFUNDED"
                    ? "bg-violet-50 text-violet-700 border border-violet-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {order.statusDescription || order.status}
              </span>
            </div>
            <p className="text-xs text-[#737688] font-mono mt-0.5">
              Đặt lúc {new Date(order.createdAt).toLocaleString("vi-VN")}
            </p>
          </div>
        </div>

        {/* Shop Info */}
        {order.shopSlug ? (
          <Link
            href={`/shops/${encodeURIComponent(order.shopSlug)}`}
            className="flex items-center gap-2.5 px-3.5 py-2 bg-white hover:bg-[#eff4ff] rounded-xl border border-[#c3c5d9]/25 hover:border-[#0045cc]/30 transition-all group cursor-pointer shadow-2xs"
          >
            <Store className="w-4 h-4 text-[#0045cc]" />
            <span className="text-xs font-bold text-[#0b1c30] group-hover:text-[#0045cc] transition-colors">
              {order.shopName}
            </span>
            <span className="text-[11px] font-semibold text-[#0045cc] ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
              Xem Shop &rarr;
            </span>
          </Link>
        ) : (
          <div className="flex items-center gap-2.5 px-3.5 py-2 bg-white rounded-xl border border-[#c3c5d9]/25 shadow-2xs">
            <Store className="w-4 h-4 text-[#0045cc]" />
            <span className="text-xs font-bold text-[#0b1c30]">{order.shopName}</span>
          </div>
        )}
      </div>

      {/* Return / Refund request outcome banner */}
      {returnRequest && (
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${returnUi.containerClass}`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <RotateCcw className={`w-5 h-5 shrink-0 mt-0.5 ${returnUi.iconClass}`} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className={`text-sm font-bold ${returnUi.titleClass}`}>
                  {returnUi.title}
                </p>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${returnUi.badgeClass}`}
                >
                  {returnUi.badgeLabel}
                </span>
              </div>
              {returnRequest.reason && (
                <p className="text-xs text-[#434656] mt-1 break-words">
                  Lý do bạn gửi: {returnRequest.reason}
                </p>
              )}
              {returnRequest.sellerNote && (
                <p className="text-xs text-[#434656] mt-1 break-words">
                  <strong>Phản hồi từ shop:</strong> {returnRequest.sellerNote}
                </p>
              )}
              {returnRequest.respondedAt && (
                <p className="text-[11px] text-[#737688] mt-1">
                  Shop phản hồi lúc {new Date(returnRequest.respondedAt).toLocaleString("vi-VN")}
                </p>
              )}
            </div>
          </div>

          {returnStatusKey === "PENDING" && (
            <button
              type="button"
              onClick={handleCancelReturnRequest}
              disabled={cancelReturnRequestMutation.isPending}
              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 self-start"
            >
              {cancelReturnRequestMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              <span>Hủy yêu cầu trả hàng</span>
            </button>
          )}
        </div>
      )}

      {/* Tracking Timeline Bento */}
      {normalizedTimeline.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-[#c3c5d9]/25 shadow-sm">
          <h2 className="text-xs font-bold text-[#0b1c30] uppercase tracking-wider mb-6 flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#0045cc]" />
            Tiến trình đơn hàng &amp; Giao nhận
          </h2>

          {/* DESKTOP & TABLET VIEW: Connected Continuous Stepper */}
          <div className="hidden sm:flex items-start justify-between relative w-full">
            {normalizedTimeline.map((step, idx) => (
              <div
                key={idx}
                className="flex-1 flex flex-col items-center text-center relative px-1"
              >
                {/* Connecting Line to next step */}
                {!step.isLast && (
                  <div
                    aria-hidden="true"
                    className={`absolute top-[17px] left-1/2 w-full h-1 -z-0 transition-all duration-300 ${
                      step.isNextDone ? "bg-primary" : "bg-slate-200"
                    }`}
                  />
                )}

                <TimelineStepNode
                  stepNum={step.stepNum}
                  isCompleted={step.isCompleted}
                  isCurrent={step.isCurrent}
                />

                <TimelineStepInfo
                  title={step.title}
                  description={step.description}
                  timestamp={step.timestamp}
                  isCompleted={step.isCompleted}
                  isCurrent={step.isCurrent}
                  layout="horizontal"
                />
              </div>
            ))}
          </div>

          {/* MOBILE VIEW: Vertical Stepper */}
          <div className="flex sm:hidden flex-col gap-6 relative pl-1">
            {normalizedTimeline.map((step, idx) => (
              <div key={idx} className="flex items-start gap-3.5 relative">
                {/* Connecting Vertical Line */}
                {!step.isLast && (
                  <div
                    aria-hidden="true"
                    className={`absolute left-[17px] top-9 bottom-[-24px] w-0.5 -z-0 ${
                      step.isNextDone ? "bg-primary" : "bg-slate-200"
                    }`}
                  />
                )}

                <TimelineStepNode
                  stepNum={step.stepNum}
                  isCompleted={step.isCompleted}
                  isCurrent={step.isCurrent}
                />

                <TimelineStepInfo
                  title={step.title}
                  description={step.description}
                  timestamp={step.timestamp}
                  isCompleted={step.isCompleted}
                  isCurrent={step.isCurrent}
                  layout="vertical"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid: Delivery Destination & Payment Ledger */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Destination Card */}
        <div className="bg-white rounded-2xl p-6 border border-[#c3c5d9]/25 shadow-sm flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0b1c30] uppercase tracking-wider">
            <MapPin className="w-4 h-4 text-[#0045cc]" />
            Địa chỉ nhận hàng
          </div>
          <div className="flex flex-col gap-1 text-xs">
            <span className="font-bold text-[#0b1c30] text-sm">
              {order.deliveryAddress?.recipientName}
            </span>
            <span className="text-[#737688] flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#0045cc]" />
              {order.deliveryAddress?.phone}
            </span>
            <span className="text-[#0b1c30] mt-1 leading-relaxed">
              {order.deliveryAddress?.fullAddress ||
                `${order.deliveryAddress?.streetAddress}, ${order.deliveryAddress?.ward}, ${order.deliveryAddress?.district}, ${order.deliveryAddress?.province}`}
            </span>
          </div>
        </div>

        {/* Payment Summary */}
        <div className="bg-white rounded-2xl p-6 border border-[#c3c5d9]/25 shadow-sm flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0b1c30] uppercase tracking-wider">
            <CreditCard className="w-4 h-4 text-[#0045cc]" />
            Thông tin thanh toán
          </div>
          <div className="flex flex-col gap-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#737688]">Phương thức:</span>
              <strong className="text-[#0b1c30]">{order.paymentMethod}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#737688]">Trạng thái:</span>
              <strong
                className={
                  order.paymentStatus === "COMPLETED" || order.paymentStatus === "PAID"
                    ? "text-emerald-600"
                    : order.paymentStatus === "FAILED" ||
                      order.paymentStatus === "CANCELLED" ||
                      order.paymentStatus === "EXPIRED"
                    ? "text-rose-600"
                    : "text-amber-600"
                }
              >
                {({
                  COMPLETED: "Đã thanh toán",
                  PENDING: "Chờ thanh toán",
                  FAILED: "Thất bại",
                  EXPIRED: "Đã hết hạn",
                  REFUNDED: "Đã hoàn tiền",
                  PAID: "Đã thanh toán",
                  CANCELLED: "Đã hủy",
                } as Record<string, string>)[order.paymentStatus] || order.paymentStatus}
              </strong>
            </div>
            <div className="pt-2 border-t border-[#eff4ff] flex justify-between items-baseline gap-2">
              <span className="text-xs text-[#737688]">Tổng thanh toán:</span>
              <span className="text-base font-bold text-[#0045cc]">
                {formatPrice(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Items List */}
      <div className="bg-white rounded-2xl border border-[#c3c5d9]/25 shadow-sm overflow-hidden flex flex-col">
        <div className="p-4 bg-[#eff4ff]/60 border-b border-[#eff4ff] text-xs font-bold text-[#0b1c30]">
          Sản phẩm đã đặt ({order.items.length})
        </div>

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
            const skuText = item.sku || item.variantSku;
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
                className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  {productHref ? (
                    <Link href={productHref} className="shrink-0">
                      <ProductThumbnail
                        src={item.imageUrl}
                        alt={item.productName}
                        sizeClassName="w-16 h-16"
                      />
                    </Link>
                  ) : (
                    <ProductThumbnail
                      src={item.imageUrl}
                      alt={item.productName}
                      sizeClassName="w-16 h-16"
                    />
                  )}
                  <div className="flex flex-col min-w-0">
                    {productHref ? (
                      <Link
                        href={productHref}
                        className="text-xs font-bold text-[#0b1c30] hover:text-[#0045cc] hover:underline transition-colors line-clamp-1"
                      >
                        {item.productName}
                      </Link>
                    ) : (
                      <h3 className="text-xs font-bold text-[#0b1c30] line-clamp-1">
                        {item.productName}
                      </h3>
                    )}
                    <span className="text-[11px] text-[#737688] mt-0.5">
                      {skuText ? `SKU: ${skuText} • ` : ""}{item.variantName}
                    </span>
                    <div className="flex items-center gap-2 mt-1">
                      {hasDiscount ? (
                        <>
                          <span className="text-xs text-[#737688] line-through">
                            {formatPrice(item.originalPrice)}
                          </span>
                          <span className="text-xs font-semibold text-[#0b1c30]">
                            {formatPrice(unitPrice)}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-[#0b1c30]">
                          {formatPrice(unitPrice)}
                        </span>
                      )}
                      <span className="text-xs text-[#737688]">× {item.quantity}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  <div className="text-sm font-bold text-[#0b1c30] sm:text-right">
                    {formatPrice(subtotal)}
                  </div>
                  {order.status === "COMPLETED" && (
                    item.hasReviewed ? (
                      <span className="px-3 py-1.5 rounded-xl bg-[#eff4ff] text-[#006b5b] text-xs font-semibold inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Đã đánh giá</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedReviewItem(item)}
                        className="px-3 py-1.5 rounded-xl border border-[#0045cc]/30 text-[#0045cc] hover:bg-[#0045cc]/5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>Đánh giá sản phẩm</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pricing Breakdown */}
        <div className="p-5 bg-[#eff4ff]/20 border-t border-[#eff4ff] flex flex-col gap-2 text-xs">
          <div className="flex justify-between gap-2 text-[#737688]">
            <span>Tổng tiền hàng:</span>
            <span>{formatPrice(order.totalProductAmount)}</span>
          </div>
          <div className="flex justify-between gap-2 text-[#737688]">
            <span>Phí vận chuyển:</span>
            <span>{formatPrice(order.shippingFee)}</span>
          </div>
          {order.shopDiscountAmount > 0 && (
            <div className="flex justify-between gap-2 text-emerald-600">
              <span>Voucher của Shop:</span>
              <span>-{formatPrice(order.shopDiscountAmount)}</span>
            </div>
          )}
          {order.platformDiscountAmount > 0 && (
            <div className="flex justify-between gap-2 text-emerald-600">
              <span>Voucher TechHub:</span>
              <span>-{formatPrice(order.platformDiscountAmount)}</span>
            </div>
          )}
          <div className="pt-2 border-t border-[#eff4ff] flex justify-between items-baseline gap-2 text-sm font-bold text-[#0b1c30]">
            <span>Tổng thanh toán:</span>
            <span className="text-base text-[#0045cc]">
              {formatPrice(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Order Actions */}
        <div className="p-4 bg-white border-t border-[#eff4ff] flex items-center justify-end gap-3 flex-wrap">
          {isPendingPayment && (
            <button
              type="button"
              onClick={handleRetryPayment}
              disabled={isRetryingPayment}
              className="px-5 py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isRetryingPayment ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              <span>{isRetryingPayment ? "Đang kết nối..." : "Thanh toán ngay"}</span>
            </button>
          )}

          {isDelivered && (
            <>
              <button
                type="button"
                onClick={handleConfirmReceipt}
                disabled={completeOrderMutation.isPending}
                className="px-5 py-2.5 rounded-xl bg-[#006b5b] hover:bg-[#008b77] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã nhận được hàng</span>
              </button>
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(true)}
                className="px-5 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Trả hàng / Hoàn tiền</span>
              </button>
            </>
          )}

          {/* Reorder Button for Completed or Cancelled orders */}
          {(isCompleted || order.status === "CANCELLED") && (
            <button
              type="button"
              onClick={handleReorder}
              disabled={isReordering}
              className="px-5 py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isReordering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Mua lại đơn hàng</span>
            </button>
          )}

          {canCancelOrRequest && (
            <button
              type="button"
              onClick={() => setIsCancelModalOpen(true)}
              className="px-5 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
            >
              {isPendingPayment ? "Hủy đơn hàng" : "Yêu cầu hủy đơn"}
            </button>
          )}
        </div>
      </div>

      {/* Cancel Order Modal */}
      {isCancelModalOpen && (
        <CancelOrderModal
          orderId={order.orderId}
          orderNumber={order.orderNumber}
          shopName={order.shopName}
          status={order.status}
          isOpen={isCancelModalOpen}
          onClose={() => setIsCancelModalOpen(false)}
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
      {isReturnModalOpen && (
        <ReturnRefundModal
          orderId={order.orderId}
          orderNumber={order.orderNumber}
          shopName={order.shopName}
          totalAmount={order.totalAmount}
          paymentMethod={order.paymentMethod}
          isOpen={isReturnModalOpen}
          onClose={() => setIsReturnModalOpen(false)}
          onSuccess={() => {
            toast.success("Đã gửi yêu cầu trả hàng & hoàn tiền thành công.");
            refetch();
          }}
        />
      )}

      {/* Review Product Modal */}
      {selectedReviewItem && (
        <ReviewProductModal
          item={selectedReviewItem}
          isOpen={Boolean(selectedReviewItem)}
          onClose={() => setSelectedReviewItem(null)}
          onSuccess={(msg) => {
            toast.success(msg);
            refetch();
          }}
        />
      )}

    </div>
  );
}
