"use client";

import React, { useState, useCallback, useMemo } from "react";
import type {
  SellerProductSummaryResponse,
  SellerProductQueryParams,
  SellerProductTab,
  SellerProductSortBy,
  SortDirection,
} from "@/types/sellerProduct";
import {
  useSellerProductsQuery,
  useSellerCategoriesQuery,
  useUpdateProductVisibilityMutation,
  useSubmitProductApprovalMutation,
  useDeleteProductMutation,
} from "../../hooks/useSellerProducts";
import { useSellerShopQuery } from "../../hooks/useSellerQueries";
import { SellerProductsHeader } from "./SellerProductsHeader";
import { SellerProductsTabs } from "./SellerProductsTabs";
import { SellerProductsTable } from "./SellerProductsTable";
import { SubmitApprovalModal, DeleteProductModal } from "./SellerProductActionModals";
import { AlertCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api/error";

export function SellerProductsView() {
  const { data: shop } = useSellerShopQuery();
  const isSuspended = shop?.status === "SUSPENDED";
  // 1. Filter States
  const [keyword, setKeyword] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<SellerProductTab>("ALL");
  const [sortBy, setSortBy] = useState<SellerProductSortBy>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(20);

  // 2. Modals state
  const [submitApprovalTarget, setSubmitApprovalTarget] = useState<SellerProductSummaryResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SellerProductSummaryResponse | null>(null);
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null);

  // 3. Compute API query params based on activeTab
  const queryParams = useMemo<SellerProductQueryParams>(() => {
    const params: SellerProductQueryParams = {
      page,
      size,
      sortBy,
      sortDir,
    };

    if (keyword) params.keyword = keyword;
    if (selectedCategoryId) params.categoryId = selectedCategoryId;

    switch (activeTab) {
      case "PUBLISHED":
        params.visibilityStatus = "PUBLISHED";
        params.approvalStatus = "APPROVED";
        break;
      case "PENDING_APPROVAL":
        params.approvalStatus = "PENDING_APPROVAL";
        break;
      case "DRAFT_REJECTED":
        params.approvalStatus = "DRAFT";
        break;
      case "UNPUBLISHED":
        params.visibilityStatus = "UNPUBLISHED";
        break;
      case "SUSPENDED":
        params.isSuspended = true;
        break;
      case "ALL":
      default:
        break;
    }

    return params;
  }, [keyword, selectedCategoryId, activeTab, sortBy, sortDir, page, size]);

  // 4. Data Fetching
  const { data: pageData, isLoading, error, refetch } = useSellerProductsQuery(queryParams);
  const { data: categories = [] } = useSellerCategoriesQuery();

  // 5. Mutations
  const updateVisibilityMutation = useUpdateProductVisibilityMutation();
  const submitApprovalMutation = useSubmitProductApprovalMutation();
  const deleteProductMutation = useDeleteProductMutation();

  // Handlers
  const handleKeywordChange = useCallback((newKw: string) => {
    setKeyword(newKw);
    setPage(0);
  }, []);

  const handleCategoryChange = useCallback((newCatId: string | undefined) => {
    setSelectedCategoryId(newCatId);
    setPage(0);
  }, []);

  const handleTabChange = useCallback((newTab: SellerProductTab) => {
    setActiveTab(newTab);
    setPage(0);
  }, []);

  const handleSortChange = useCallback((newSortBy: SellerProductSortBy, newSortDir: SortDirection) => {
    setSortBy(newSortBy);
    setSortDir(newSortDir);
    setPage(0);
  }, []);

  const handleResetFilters = useCallback(() => {
    setKeyword("");
    setSelectedCategoryId(undefined);
    setActiveTab("ALL");
    setSortBy("createdAt");
    setSortDir("desc");
    setPage(0);
  }, []);

  // Action: Toggle Visibility (PUBLISHED <-> UNPUBLISHED)
  const handleToggleVisibility = useCallback(
    async (productId: string, currentStatus: "PUBLISHED" | "UNPUBLISHED") => {
      if (isSuspended) return;
      const nextStatus = currentStatus === "PUBLISHED" ? "UNPUBLISHED" : "PUBLISHED";
      setUpdatingProductId(productId);

      try {
        await updateVisibilityMutation.mutateAsync({
          productId,
          data: { visibilityStatus: nextStatus },
        });
        toast.success(
          nextStatus === "PUBLISHED"
            ? "Đã mở bán sản phẩm thành công trên sàn."
            : "Đã tạm ẩn sản phẩm khỏi sàn."
        );
      } catch (err: unknown) {
        toast.error(
          getApiErrorMessage(err, "Không thể cập nhật trạng thái hiển thị của sản phẩm.")
        );
      } finally {
        setUpdatingProductId(null);
      }
    },
    [isSuspended, updateVisibilityMutation]
  );

  // Action: Submit for approval
  const handleConfirmSubmitApproval = useCallback(async () => {
    if (!submitApprovalTarget) return;

    try {
      await submitApprovalMutation.mutateAsync(submitApprovalTarget.id);
      toast.success(
        `Đã gửi duyệt sản phẩm "${submitApprovalTarget.name}" thành công. Ban Quản Trị sẽ kiểm tra trong 24h.`
      );
      setSubmitApprovalTarget(null);
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, "Không thể gửi duyệt sản phẩm. Vui lòng kiểm tra lại.")
      );
    }
  }, [submitApprovalTarget, submitApprovalMutation]);

  // Action: Delete product
  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    try {
      await deleteProductMutation.mutateAsync(deleteTarget.id);
      toast.success(`Đã xóa sản phẩm "${deleteTarget.name}" thành công.`);
      setDeleteTarget(null);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Không thể xóa sản phẩm."));
    }
  }, [deleteTarget, deleteProductMutation]);

  const products = pageData?.content || [];
  const totalElements = pageData?.totalElements || 0;
  const totalPages = pageData?.totalPages || 0;

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full">
      {/* Suspended Read-Only Banner */}
      {isSuspended && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Gian hàng đang bị đình chỉ. Bạn chỉ có thể xem danh sách sản phẩm; mọi thao tác tạo, sửa, xóa, gửi duyệt và bật/tắt mở bán đã bị khóa.</span>
        </div>
      )}

      {/* API Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải danh sách sản phẩm từ máy chủ.</span>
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

      {/* Header with Title and Search/Filters Toolbar */}
      <SellerProductsHeader
        keyword={keyword}
        onKeywordChange={handleKeywordChange}
        selectedCategoryId={selectedCategoryId}
        onCategoryChange={handleCategoryChange}
        categories={categories}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        onResetFilters={handleResetFilters}
        totalElements={totalElements}
        isReadOnly={isSuspended}
      />

      {/* Tabs matching SellerOrdersTabs standard */}
      <SellerProductsTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />

      {/* Table Container */}
      <SellerProductsTable
        products={products}
        isLoading={isLoading}
        page={page}
        totalPages={totalPages}
        totalElements={totalElements}
        size={size}
        onPageChange={setPage}
        onPageSizeChange={(newSize) => {
          setSize(newSize);
          setPage(0);
        }}
        onToggleVisibility={handleToggleVisibility}
        onSubmitApproval={(p) => {
          if (!isSuspended) setSubmitApprovalTarget(p);
        }}
        onDeleteProduct={(p) => {
          if (!isSuspended) setDeleteTarget(p);
        }}
        updatingProductId={updatingProductId}
        isReadOnly={isSuspended}
      />

      {/* Modals */}
      <SubmitApprovalModal
        isOpen={!!submitApprovalTarget}
        onClose={() => setSubmitApprovalTarget(null)}
        onConfirm={handleConfirmSubmitApproval}
        productName={submitApprovalTarget?.name || ""}
        isLoading={submitApprovalMutation.isPending}
      />

      <DeleteProductModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        productName={deleteTarget?.name || ""}
        isLoading={deleteProductMutation.isPending}
      />
    </div>
  );
}
