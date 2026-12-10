export interface AdminStatusMeta {
  label: string;
  dotClass: string;
}

export const ADMIN_ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PENDING_CONFIRMATION: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  PREPARING: "Đang chuẩn bị",
  WAITING_FOR_PICKUP: "Chờ lấy hàng",
  SHIPPING: "Đang giao",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn thành",
  RETURN_REQUESTED: "Khiếu nại/Trả hàng",
  REFUNDED: "Đã hoàn tiền",
  CANCELLED: "Đã hủy",
};

const ADMIN_ORDER_DOT_CLASSES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-500",
  PENDING_CONFIRMATION: "bg-amber-500",
  CONFIRMED: "bg-[#0045cc]",
  PREPARING: "bg-[#0045cc]",
  WAITING_FOR_PICKUP: "bg-[#0045cc]",
  SHIPPING: "bg-[#0045cc]",
  DELIVERED: "bg-emerald-500",
  COMPLETED: "bg-emerald-500",
  RETURN_REQUESTED: "bg-amber-500",
  REFUNDED: "bg-rose-500",
  CANCELLED: "bg-rose-500",
};

export function getAdminOrderStatusMeta(status: string): AdminStatusMeta {
  return {
    label: ADMIN_ORDER_STATUS_LABELS[status] || status,
    dotClass: ADMIN_ORDER_DOT_CLASSES[status] || "bg-[#0045cc]",
  };
}

export function getAdminProductApprovalMeta(
  status: string,
  isSuspended?: boolean
): AdminStatusMeta {
  if (isSuspended) {
    return { label: "Đình chỉ", dotClass: "bg-rose-500" };
  }
  switch (status) {
    case "APPROVED":
      return { label: "Đã duyệt", dotClass: "bg-emerald-500" };
    case "PENDING_APPROVAL":
      return { label: "Chờ duyệt", dotClass: "bg-amber-500" };
    case "REJECTED":
      return { label: "Từ chối", dotClass: "bg-rose-500" };
    case "DRAFT":
      return { label: "Nháp", dotClass: "bg-slate-400" };
    default:
      return { label: status, dotClass: "bg-blue-500" };
  }
}

export function getAdminSellerVerificationMeta(status: string): AdminStatusMeta {
  switch (status) {
    case "APPROVED":
      return { label: "Đã duyệt", dotClass: "bg-emerald-500" };
    case "PENDING":
      return { label: "Chờ duyệt", dotClass: "bg-amber-500" };
    case "REJECTED":
      return { label: "Từ chối", dotClass: "bg-rose-500" };
    default:
      return { label: status, dotClass: "bg-rose-500" };
  }
}

export function getAdminShopStatusMeta(status: string): AdminStatusMeta {
  switch (status) {
    case "ACTIVE":
      return { label: "Hoạt động", dotClass: "bg-emerald-500" };
    case "PAUSED":
      return { label: "Tạm nghỉ", dotClass: "bg-amber-500" };
    case "SUSPENDED":
      return { label: "Đình chỉ", dotClass: "bg-orange-500" };
    case "BANNED":
      return { label: "Đã cấm", dotClass: "bg-rose-500" };
    default:
      return { label: status, dotClass: "bg-rose-500" };
  }
}

export function getAdminUserStatusMeta(status: string): AdminStatusMeta {
  switch (status) {
    case "ACTIVE":
      return { label: "Hoạt động", dotClass: "bg-emerald-500" };
    case "SUSPENDED":
      return { label: "Tạm khóa", dotClass: "bg-amber-500" };
    default:
      return { label: "Đã cấm", dotClass: "bg-rose-500" };
  }
}

export function getAdminPayoutStatusMeta(status: string): AdminStatusMeta {
  switch (status) {
    case "COMPLETED":
      return { label: "Đã duyệt chi", dotClass: "bg-emerald-500" };
    case "PENDING":
      return { label: "Chờ duyệt", dotClass: "bg-amber-500" };
    case "REJECTED":
      return { label: "Từ chối", dotClass: "bg-rose-500" };
    default:
      return { label: status, dotClass: "bg-slate-400" };
  }
}

export function getAdminCategoryStatusMeta(status: string): AdminStatusMeta {
  if (status === "ACTIVE") {
    return { label: "Hoạt động", dotClass: "bg-emerald-500" };
  }
  return { label: "Ngừng hoạt động", dotClass: "bg-slate-400" };
}

export function getAdminVoucherStatusMeta(
  status: string,
  isActive: boolean
): AdminStatusMeta {
  switch (status) {
    case "ONGOING":
      return { label: "Đang diễn ra", dotClass: "bg-emerald-500" };
    case "UPCOMING":
      return { label: "Sắp diễn ra", dotClass: "bg-[#0045cc]" };
    case "EXPIRED":
      return { label: "Đã kết thúc", dotClass: "bg-slate-400" };
    case "DISABLED":
      return { label: "Đã tạm dừng", dotClass: "bg-amber-500" };
    case "ACTIVE":
      return { label: "Hoạt động", dotClass: "bg-emerald-500" };
    case "INACTIVE":
      return { label: "Tạm dừng", dotClass: "bg-slate-400" };
    default:
      return {
        label: status,
        dotClass: isActive ? "bg-emerald-500" : "bg-slate-400",
      };
  }
}

export function getAdminVoucherTypeLabel(type: string): string {
  switch (type) {
    case "PLATFORM":
      return "Toàn sàn";
    case "SHOP":
      return "Gian hàng";
    default:
      return type;
  }
}
