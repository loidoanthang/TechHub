"use client";

import React, { useState, useEffect, useMemo } from "react";
import { AlertCircle } from "lucide-react";
import { useSellerShopQuery } from "../../hooks/useSellerQueries";
import { toast } from "@/lib/toast";
import {
  useSellerVouchersQuery,
  useEndVoucherMutation,
  useDeleteVoucherMutation,
} from "@/features/seller/hooks/useSellerVouchers";
import type {
  ShopVoucherResponse,
  ShopVoucherDetailResponse,
  VoucherStatus,
  DiscountType,
  VoucherAppliesTo,
} from "@/types/sellerVoucher";
import { SellerVouchersHeader } from "./SellerVouchersHeader";
import { SellerVoucherTabs } from "./SellerVoucherTabs";
import { SellerVouchersTable } from "./SellerVouchersTable";
import { VoucherFormModal } from "./VoucherFormModal";
import { VoucherConfirmModal } from "./VoucherDeleteConfirmModal";

export function SellerVouchersView() {
  // Query Filters & State
  const [page, setPage] = useState(0);
  const size = 10;
  const [status, setStatus] = useState<VoucherStatus | undefined>(undefined);
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType | undefined>(undefined);
  const [appliesTo, setAppliesTo] = useState<VoucherAppliesTo | undefined>(undefined);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [keyword]);

  // Handle status tab change
  const handleStatusChange = (newStatus?: VoucherStatus) => {
    setStatus(newStatus);
    setPage(0);
  };

  // Queries
  const queryParams = useMemo(() => {
    return {
      keyword: debouncedKeyword || undefined,
      status: status || undefined,
      discountType: discountType || undefined,
      appliesTo: appliesTo || undefined,
      page,
      size,
      sortBy: "createdAt",
      sortDir: "desc" as const,
    };
  }, [debouncedKeyword, status, discountType, appliesTo, page]);

  const { data: pageData, isLoading, error, refetch } = useSellerVouchersQuery(queryParams);
  const { data: sellerShop } = useSellerShopQuery();
  const isSuspended = sellerShop?.status === "SUSPENDED";
  const vouchers = pageData?.content || [];
  const totalElements = pageData?.totalElements || 0;
  const totalPages = pageData?.totalPages || 0;

  // Query un-filtered list for tab counts & header KPIs
  const { data: allVouchersData } = useSellerVouchersQuery({
    page: 0,
    size: 100,
  });
  const allVouchers = allVouchersData?.content || [];

  // Compute status counts for tabs
  const statusCounts = useMemo(() => {
    return {
      all: allVouchers.length,
      ongoing: allVouchers.filter((v) => v.status === "ONGOING").length,
      upcoming: allVouchers.filter((v) => v.status === "UPCOMING").length,
      expired: allVouchers.filter((v) => v.status === "EXPIRED").length,
    };
  }, [allVouchers]);

  // Mutations
  const endVoucherMutation = useEndVoucherMutation();
  const deleteMutation = useDeleteVoucherMutation();

  // Modal States
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<ShopVoucherDetailResponse | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: "delete" | "end";
    voucher: ShopVoucherResponse;
  } | null>(null);

  // Handlers
  const handleOpenCreateModal = () => {
    if (isSuspended) return;
    setEditingVoucher(null);
    setIsFormModalOpen(true);
  };

  const handleEditVoucher = (voucher: ShopVoucherResponse) => {
    if (isSuspended) return;
    setEditingVoucher(voucher as ShopVoucherDetailResponse);
    setIsFormModalOpen(true);
  };

  const handleOpenEndModal = (voucher: ShopVoucherResponse) => {
    if (isSuspended) return;
    setConfirmAction({ type: "end", voucher });
  };

  const handleOpenDeleteModal = (voucher: ShopVoucherResponse) => {
    if (isSuspended) return;
    setConfirmAction({ type: "delete", voucher });
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const { type, voucher } = confirmAction;
    try {
      if (type === "end") {
        await endVoucherMutation.mutateAsync(voucher.id);
        toast.success("Đã kết thúc mã giảm giá.");
      } else {
        await deleteMutation.mutateAsync(voucher.id);
      }
      setConfirmAction(null);
    } catch (err) {
      console.error(`${type} voucher error:`, err);
      toast.error(
        type === "end"
          ? "Không thể kết thúc mã giảm giá. Vui lòng thử lại."
          : "Không thể xóa mã giảm giá. Vui lòng thử lại."
      );
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full pb-16">
      {isSuspended && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Gian hàng đang bị đình chỉ. Bạn chỉ có thể xem danh sách voucher; mọi thao tác tạo, sửa, kết thúc và xóa voucher đã bị khóa.</span>
        </div>
      )}

      {/* 1. Header & KPI Cards */}
      <SellerVouchersHeader
        vouchers={allVouchers}
        onOpenCreateModal={handleOpenCreateModal}
        isReadOnly={isSuspended}
      />

      {/* 2. Status Tabs & Filters */}
      <SellerVoucherTabs
        currentStatus={status}
        onStatusChange={handleStatusChange}
        keyword={keyword}
        onKeywordChange={setKeyword}
        discountType={discountType}
        onDiscountTypeChange={(dt) => {
          setDiscountType(dt);
          setPage(0);
        }}
        appliesTo={appliesTo}
        onAppliesToChange={(at) => {
          setAppliesTo(at);
          setPage(0);
        }}
        statusCounts={statusCounts}
      />

      {/* Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải danh sách voucher từ máy chủ.</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 3. Vouchers Data Table */}
      <SellerVouchersTable
        vouchers={vouchers}
        isLoading={isLoading}
        page={page}
        totalPages={totalPages}
        totalElements={totalElements}
        size={size}
        onPageChange={setPage}
        onEdit={handleEditVoucher}
        onDelete={handleOpenDeleteModal}
        onEndVoucher={handleOpenEndModal}
        onOpenCreateModal={handleOpenCreateModal}
        isReadOnly={isSuspended}
      />

      {/* 4. Voucher Form Modal (Create & Edit) */}
      <VoucherFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingVoucher(null);
        }}
        initialData={editingVoucher}
        shopName={sellerShop?.name || "Cửa hàng của bạn"}
      />

      {/* 5. Voucher Delete / End Confirmation Modal */}
      <VoucherConfirmModal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        voucherCode={confirmAction?.voucher.code}
        voucherName={confirmAction?.voucher.name}
        isLoading={deleteMutation.isPending || endVoucherMutation.isPending}
        mode={confirmAction?.type ?? "delete"}
      />
    </div>
  );
}
