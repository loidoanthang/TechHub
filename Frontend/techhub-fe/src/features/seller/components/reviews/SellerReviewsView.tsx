"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Star,
  Search,
  MessageSquare,
  MessageSquareQuote,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ImageIcon,
  X,
  Send,
  Eye,
  Play,
  Store,
  Calendar,
} from "lucide-react";
import { SelectDropdown } from "@/components/shared/SelectDropdown";
import { StatusChip } from "@/components/shared";
import { isVideoUrl } from "@/features/uploads/types";
import {
  useSellerReviewsQuery,
  useRespondToReviewMutation,
} from "@/features/seller/api/sellerReviewApi";
import { useSellerShopQuery } from "@/features/seller/hooks/useSellerQueries";
import { buyerReviewApi } from "@/features/account/api/buyerReviewApi";
import type { SellerReviewResponse } from "@/types/review";
import type { SellerResponseFormValues } from "@/features/seller/schemas/sellerReviewSchema";
import { sellerResponseSchema } from "@/features/seller/schemas/sellerReviewSchema";
import { Pagination } from "@/components/shared/Pagination";
import { ProductThumbnail } from "@/components/shared";
import { UserAvatar } from "@/components/shared";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api/error";

export function SellerReviewsView() {
  const { data: shop } = useSellerShopQuery();
  const isSuspended = shop?.status === "SUSPENDED";
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetReviewId = searchParams.get("reviewId") || undefined;
  const hasAutoOpenedModalRef = useRef(false);

  const [highlightedReview, setHighlightedReview] =
    useState<SellerReviewResponse | null>(null);
  const [ratingFilter, setRatingFilter] = useState<number | "">("");
  const [hasRespondedFilter, setHasRespondedFilter] = useState<"" | "true" | "false">("");
  const [hasMediaFilter, setHasMediaFilter] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);

  const [respondingReview, setRespondingReview] =
    useState<SellerReviewResponse | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Fetch individual review detail if reviewId param exists (so it can be pinned at top without filtering out the rest of the reviews)
  useEffect(() => {
    if (!targetReviewId) {
      setHighlightedReview(null);
      return;
    }

    let isCancelled = false;
    buyerReviewApi
      .getReviewById(targetReviewId)
      .then((res) => {
        if (!isCancelled && res?.data) {
          const detail = res.data;
          const mapped: SellerReviewResponse = {
            id: detail.id,
            orderItemId: detail.orderItemId || "",
            orderId: null,
            orderNumber: null,
            productId: detail.productId || null,
            productName: detail.productName || null,
            variantName: detail.variantName || null,
            sku: null,
            imageUrl: detail.imageUrl || null,
            rating: detail.rating,
            comment: detail.comment,
            mediaList: detail.mediaList || [],
            reviewerName: detail.reviewerName,
            reviewerAvatar: detail.reviewerAvatar,
            sellerResponse: detail.sellerResponse,
            sellerResponseAt: detail.sellerResponseAt,
            helpfulCount: detail.helpfulCount || 0,
            createdAt: detail.createdAt,
          };
          setHighlightedReview(mapped);
        }
      })
      .catch((err) => {
        console.warn("Could not load highlighted review detail:", err);
      });

    return () => {
      isCancelled = true;
    };
  }, [targetReviewId]);

  useEffect(() => {
    if (keyword === debouncedKeyword) return;
    const t = setTimeout(() => {
      setDebouncedKeyword(keyword);
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [keyword, debouncedKeyword]);

  // Main reviews list query: DO NOT filter out other reviews when targetReviewId is present
  const { data, isLoading, isFetching, error, refetch } = useSellerReviewsQuery({
    rating: ratingFilter === "" ? undefined : ratingFilter,
    hasResponded:
      hasRespondedFilter === ""
        ? undefined
        : hasRespondedFilter === "true",
    hasMedia: hasMediaFilter ? true : undefined,
    keyword: debouncedKeyword || undefined,
    page,
    size,
    sortBy: "createdAt",
    sortDirection: "DESC",
  });

  const respondMutation = useRespondToReviewMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SellerResponseFormValues>({
    resolver: zodResolver(sellerResponseSchema),
    defaultValues: { response: "" },
  });

  const handleOpenRespondModal = (rev: SellerReviewResponse) => {
    setRespondingReview(rev);
    reset({ response: "" });
  };

  // Auto-open respond modal when navigating from notification
  useEffect(() => {
    if (!targetReviewId || hasAutoOpenedModalRef.current) return;

    // Check in fetched highlighted review or in regular list
    const candidate =
      (highlightedReview?.id === targetReviewId ? highlightedReview : null) ||
      data?.data?.content?.find((r) => r.id === targetReviewId);

    if (candidate) {
      hasAutoOpenedModalRef.current = true;
      if (!candidate.sellerResponse) {
        handleOpenRespondModal(candidate);
      }
    }
  }, [targetReviewId, highlightedReview, data]);

  const handleRespondSubmit = async (values: SellerResponseFormValues) => {
    if (!respondingReview) return;

    try {
      await respondMutation.mutateAsync({
        reviewId: respondingReview.id,
        data: { response: values.response.trim() },
      });

      toast.success(`Đã gửi phản hồi thành công cho khách hàng "${respondingReview.reviewerName}".`);
      
      // Update local state if highlightedReview was the one responded to
      if (highlightedReview && highlightedReview.id === respondingReview.id) {
        setHighlightedReview({
          ...highlightedReview,
          sellerResponse: values.response.trim(),
          sellerResponseAt: new Date().toISOString(),
        });
      }

      setRespondingReview(null);
      reset();
      refetch();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Không thể gửi phản hồi. Vui lòng thử lại."));
    }
  };

  const clearTargetReviewId = () => {
    router.replace("/seller/reviews", { scroll: false });
    setHighlightedReview(null);
  };

  const baseReviews = data?.data?.content || [];
  const totalPages = data?.data?.totalPages || 1;
  const totalElements = data?.data?.totalElements || 0;

  // Build combined review list: If target review exists, pin it at the top and deduplicate from the rest
  const displayReviews = useMemo(() => {
    if (!targetReviewId) return baseReviews;

    // If highlightedReview is loaded, pin it
    if (highlightedReview) {
      const remaining = baseReviews.filter((r) => r.id !== targetReviewId);
      return [highlightedReview, ...remaining];
    }

    // Otherwise if it's already in the baseReviews list, move it to the top
    const matchedIndex = baseReviews.findIndex((r) => r.id === targetReviewId);
    if (matchedIndex > -1) {
      const matched = baseReviews[matchedIndex];
      const remaining = baseReviews.filter((r) => r.id !== targetReviewId);
      return [matched, ...remaining];
    }

    return baseReviews;
  }, [targetReviewId, highlightedReview, baseReviews]);

  return (
    <div className="flex-1 w-full flex flex-col gap-4 max-w-[1440px] mx-auto">
      {/* 1. Header */}
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight">
          Quản lý Đánh giá & Phản hồi Khách hàng
        </h1>
      </div>

      {isSuspended && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Gian hàng đang bị đình chỉ. Bạn chỉ có thể xem đánh giá ở chế độ chỉ đọc; tính năng phản hồi đã bị khóa.</span>
        </div>
      )}

      {/* 2. Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3 sm:p-4 shadow-2xs flex flex-col gap-3">
        {/* Rating Tabs & Top Mini Pagination */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2 border-b border-slate-100">
          <div
            role="tablist"
            aria-label="Lọc theo số sao đánh giá"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {[
              { label: "Tất cả sao", val: "" },
              { label: "5 Sao", val: 5 },
              { label: "4 Sao", val: 4 },
              { label: "3 Sao", val: 3 },
              { label: "2 Sao", val: 2 },
              { label: "1 Sao", val: 1 },
            ].map((tab) => {
              const isActive = ratingFilter === tab.val;
              return (
                <button
                  key={tab.label}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setRatingFilter(tab.val as number | "");
                    setPage(0);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isActive
                      ? "bg-primary text-white shadow-xs font-extrabold"
                      : "text-slate-600 hover:bg-primary/5 hover:text-primary"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <Pagination
            variant="top-mini"
            page={page}
            size={size}
            totalElements={totalElements}
            totalPages={totalPages}
            onPageChange={setPage}
            isLoading={isFetching}
            className="self-end sm:self-auto"
          />
        </div>

        {/* Secondary Filters */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo tên sản phẩm, phân loại SKU, mã đơn..."
              className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary"
            />
          </div>

          {/* Response Status Filter */}
          <SelectDropdown
            value={hasRespondedFilter}
            onChange={(val) => {
              setHasRespondedFilter(val as "" | "true" | "false");
              setPage(0);
            }}
            ariaLabel="Lọc theo trạng thái phản hồi"
            className="w-full sm:w-52 shrink-0"
            buttonClassName="h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-primary"
            options={[
              { value: "", label: "Tất cả trạng thái phản hồi" },
              { value: "false", label: "Chưa phản hồi (Cần xử lý)" },
              { value: "true", label: "Đã phản hồi" },
            ]}
          />

          {/* Has Media Toggle */}
          <button
            type="button"
            onClick={() => {
              setHasMediaFilter(!hasMediaFilter);
              setPage(0);
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              hasMediaFilter
                ? "bg-primary/10 border-primary text-primary"
                : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Có hình ảnh</span>
          </button>
        </div>
      </div>

      {/* 3. Review List Cards */}
      {targetReviewId && (
        <div className="flex items-center justify-between p-3 px-4 rounded-xl bg-primary/5 border border-primary/20 text-xs">
          <div className="flex items-center gap-2 text-primary font-medium">
            <span className="font-bold">Đánh giá từ thông báo</span>
          </div>
          <button
            type="button"
            onClick={clearTargetReviewId}
            className="text-xs font-semibold text-slate-600 hover:text-primary flex items-center gap-1 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Bỏ ghim / Xem toàn bộ</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="text-xs text-slate-500">Đang tải danh sách đánh giá...</span>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-12 text-center flex flex-col items-center justify-center gap-3">
          <AlertCircle className="w-10 h-10 text-rose-500" />
          <h3 className="text-sm font-bold text-slate-800">
            Không thể tải danh sách đánh giá
          </h3>
          <p className="text-xs text-slate-500 max-w-sm">
            Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-1 px-4 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : displayReviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center flex flex-col items-center justify-center gap-2">
          <MessageSquare className="w-10 h-10 text-slate-300 mb-1" />
          <h3 className="text-sm font-bold text-slate-800">
            Không tìm thấy đánh giá nào
          </h3>
          <p className="text-xs text-slate-400 max-w-sm">
            Hiện chưa có nhận xét nào phù hợp với bộ lọc đã chọn. Hãy thử nới lỏng bộ lọc để xem các đánh giá khác.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {displayReviews.map((rev) => {
            const isHighlighted = targetReviewId === rev.id;
            return (
            <div
              key={rev.id}
              className={`bg-white rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col gap-3 transition-all ${
                isHighlighted
                  ? "border-2 border-primary ring-4 ring-primary/10"
                  : "border border-slate-200/80 hover:border-slate-300"
              }`}
            >
              {/* Card Top: Customer Info & Order Details */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    src={rev.reviewerAvatar}
                    alt={rev.reviewerName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {rev.reviewerName}
                      </span>
                      <StatusChip
                        label="Người mua thực tế"
                        dotClassName="bg-emerald-500"
                        size="xs"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                      <span>Đơn hàng: #{rev.orderNumber || "N/A"}</span>
                      <span>•</span>
                      <span>{new Date(rev.createdAt).toLocaleDateString("vi-VN")}</span>
                    </div>
                  </div>
                </div>

                {/* Rating Stars & Response Badge */}
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < rev.rating ? "fill-current" : "text-slate-200"
                        }`}
                      />
                    ))}
                  </div>
                  {rev.sellerResponse ? (
                    <StatusChip
                      label="Đã phản hồi"
                      dotClassName="bg-emerald-500"
                      size="sm"
                    />
                  ) : (
                    <StatusChip
                      label="Chưa phản hồi"
                      dotClassName="bg-amber-500"
                      size="sm"
                      pulse
                    />
                  )}
                </div>
              </div>

              {/* Product Reference */}
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <ProductThumbnail
                  src={rev.imageUrl}
                  alt={rev.productName || "Sản phẩm"}
                  sizeClassName="w-10 h-10"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-bold text-slate-800 line-clamp-1">
                    {rev.productName || "Sản phẩm"}
                  </h4>
                  <p className="text-[11px] text-slate-500 truncate">
                    Phân loại SKU: <span className="text-slate-700 font-medium">{rev.variantName || rev.sku || "Mặc định"}</span>
                  </p>
                </div>
              </div>

              {/* Customer Comment */}
              {rev.comment && (
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {rev.comment}
                </p>
              )}

              {/* Customer Uploaded Media */}
              {rev.mediaList && rev.mediaList.length > 0 && (
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  {rev.mediaList.map((m) => {
                    const isVideo = m.mediaType === "VIDEO";
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPreviewImageUrl(m.mediaUrl)}
                        className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-white group cursor-pointer hover:ring-2 hover:ring-primary transition-all shrink-0"
                        aria-label={isVideo ? "Xem video khách gửi" : "Xem ảnh khách gửi"}
                      >
                        {isVideo ? (
                          <>
                            <video
                              src={m.mediaUrl}
                              muted
                              preload="metadata"
                              playsInline
                              className="w-full h-full object-cover bg-slate-900"
                            />
                            <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                              <span className="w-6 h-6 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow">
                                <Play className="w-3 h-3 fill-slate-900 ml-0.5" />
                              </span>
                            </span>
                          </>
                        ) : (
                          <Image
                            src={m.mediaUrl}
                            alt="Ảnh khách gửi"
                            fill
                            className="object-cover group-hover:scale-105 transition-transform"
                            unoptimized
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Existing Seller Response */}
              {rev.sellerResponse ? (
                <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs mt-1">
                  <div className="flex items-center gap-1.5 font-bold text-primary mb-1">
                    <Store className="w-3.5 h-3.5 shrink-0" />
                    <span>Phản hồi của Shop:</span>
                    {rev.sellerResponseAt && (
                      <span className="text-[10px] font-normal text-slate-400">
                        • {new Date(rev.sellerResponseAt).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-700 leading-relaxed pl-5">
                    {rev.sellerResponse}
                  </p>
                </div>
              ) : (
                /* Respond Button */
                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isSuspended}
                    onClick={() => {
                      if (!isSuspended) handleOpenRespondModal(rev);
                    }}
                    title={isSuspended ? "Gian hàng đang bị đình chỉ, không thể phản hồi đánh giá" : undefined}
                    className="px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <MessageSquareQuote className="w-3.5 h-3.5" />
                    <span>Phản hồi khách hàng</span>
                  </button>
                </div>
              )}
            </div>
            );
          })}

          {/* 4. Bottom Pagination */}
          <Pagination
            variant="bottom-full"
            page={page}
            size={size}
            totalElements={totalElements}
            totalPages={totalPages}
            onPageChange={setPage}
            onSizeChange={setSize}
            sizeOptions={[5, 10, 25, 50]}
            isLoading={isFetching}
          />
        </div>
      )}

      {/* 5. Response Modal (BR-20.25: 1 Response Only Invariant) */}
      {respondingReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="respond-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-in fade-in"
        >
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquareQuote className="w-5 h-5 text-primary" />
                <h3
                  id="respond-modal-title"
                  className="text-base font-bold text-slate-900 font-heading"
                >
                  Phản hồi Đánh giá của Khách
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRespondingReview(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit(handleRespondSubmit)}
              className="p-6 overflow-y-auto space-y-4 flex-1"
            >
              {/* Important Rule BR-20.25 Warning Banner */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>Quy định phản hồi:</strong>
                  <p className="mt-0.5 text-amber-800">
                    Mỗi đánh giá bạn <strong>chỉ được gửi phản hồi 1 lần duy nhất</strong> và không thể sửa đổi sau khi gửi. Hãy kiểm tra kỹ nội dung trước khi bấm Gửi.
                  </p>
                </div>
              </div>

              {/* Review Snippet */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="font-bold text-slate-700">Khách hàng: </span>
                <span className="text-slate-900">{respondingReview.reviewerName}</span>
                <div className="flex items-center gap-1 text-amber-400 my-1">
                  {[...Array(respondingReview.rating)].map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                {respondingReview.comment && (
                  <p className="text-slate-600 italic mt-1 line-clamp-2">
                    &ldquo;{respondingReview.comment}&rdquo;
                  </p>
                )}
              </div>

              {/* Response Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="seller-response"
                  className="text-xs font-semibold text-slate-700"
                >
                  Nội dung phản hồi của Shop:
                </label>
                <textarea
                  id="seller-response"
                  {...register("response")}
                  rows={4}
                  placeholder="Cảm ơn quý khách đã tin tưởng mua sắm tại Shop! Nếu cần hỗ trợ thêm thông số kỹ thuật hoặc bảo hành, vui lòng liên hệ Shop nhé..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {errors.response && (
                  <span className="text-rose-600 text-xs font-medium">
                    {errors.response.message}
                  </span>
                )}
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRespondingReview(null)}
                  disabled={isSubmitting || respondMutation.isPending}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || respondMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting || respondMutation.isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang gửi...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Gửi phản hồi</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-w-3xl w-full max-h-[85vh] bg-black rounded-2xl overflow-hidden flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/20 hover:bg-white/40 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="relative w-full h-[70vh] flex items-center justify-center">
              {isVideoUrl(previewImageUrl) ? (
                <video
                  src={previewImageUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[70vh] object-contain"
                />
              ) : (
                <Image
                  src={previewImageUrl}
                  alt="Ảnh khách hàng"
                  fill
                  className="object-contain"
                  unoptimized
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
