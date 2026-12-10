import type { OrderStatus } from "@/types/enums";
import type { VoucherStatus } from "@/types/sellerVoucher";

export interface StatusMeta {
  label: string;
  dotClass: string;
}

const ORDER_STATUS_DOT_CLASSES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-500",
  PENDING_CONFIRMATION: "bg-amber-500",
  CONFIRMED: "bg-[#0045cc]",
  PREPARING: "bg-[#0045cc]",
  WAITING_FOR_PICKUP: "bg-[#0045cc]",
  SHIPPING: "bg-[#0045cc]",
  SHIPPED: "bg-[#0045cc]",
  DELIVERED: "bg-emerald-500",
  COMPLETED: "bg-emerald-500",
  RETURN_REQUESTED: "bg-amber-500",
  RETURNED: "bg-rose-500",
  REFUNDED: "bg-rose-500",
  CANCELLED: "bg-rose-500",
};

const DASHBOARD_ORDER_LABELS: Record<string, string> = {
  COMPLETED: "Hoàn thành",
  DELIVERED: "Hoàn thành",
  CONFIRMED: "Đã xác nhận",
  SHIPPING: "Đang xử lý",
  WAITING_FOR_PICKUP: "Đang xử lý",
  PREPARING: "Đang xử lý",
  PENDING_CONFIRMATION: "Chờ xác nhận",
  PENDING_PAYMENT: "Chờ thanh toán",
  RETURN_REQUESTED: "Yêu cầu trả hàng",
  CANCELLED: "Đã hủy",
  REFUNDED: "Đã hủy",
};

export function getSellerOrderDotClass(status: OrderStatus | string): string {
  return ORDER_STATUS_DOT_CLASSES[status] ?? "bg-slate-400";
}

export function getDashboardOrderStatusMeta(status: string): StatusMeta {
  return {
    label: DASHBOARD_ORDER_LABELS[status] ?? status,
    dotClass: getSellerOrderDotClass(status),
  };
}

export function getVoucherStatusMeta(status: VoucherStatus): StatusMeta {
  switch (status) {
    case "ONGOING":
      return { label: "Đang diễn ra", dotClass: "bg-emerald-500" };
    case "UPCOMING":
      return { label: "Sắp diễn ra", dotClass: "bg-[#0045cc]" };
    case "EXPIRED":
      return { label: "Đã kết thúc", dotClass: "bg-slate-400" };
    case "DISABLED":
      return { label: "Đã tạm dừng", dotClass: "bg-amber-500" };
    default:
      return { label: status, dotClass: "bg-slate-400" };
  }
}

export function getRequestStatusMeta(status: string): StatusMeta {
  switch (status) {
    case "APPROVED":
      return { label: "Đã duyệt", dotClass: "bg-emerald-500" };
    case "COMPLETED":
      return { label: "Hoàn thành", dotClass: "bg-emerald-500" };
    case "REJECTED":
      return { label: "Từ chối", dotClass: "bg-rose-500" };
    case "CANCELLED":
      return { label: "Đã hủy", dotClass: "bg-rose-500" };
    case "PENDING":
      return { label: "Chờ duyệt", dotClass: "bg-amber-500" };
    default:
      return { label: status, dotClass: "bg-amber-500" };
  }
}

export function getSellerVerificationMeta(status?: string | null): StatusMeta {
  switch (status) {
    case "APPROVED":
      return { label: "Đã duyệt", dotClass: "bg-emerald-500" };
    case "PENDING":
      return { label: "Chờ duyệt", dotClass: "bg-amber-500" };
    case "REJECTED":
      return { label: "Từ chối", dotClass: "bg-rose-500" };
    default:
      return { label: "Chưa xác minh", dotClass: "bg-rose-500" };
  }
}
