"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { X, Tag, Check, AlertCircle, Loader2, Clock, HelpCircle, Truck } from "lucide-react";
import type { DiscountType, VoucherAppliesTo, VoucherType } from "@/types/enums";
import { formatPrice } from "@/lib/utils";
import {
  voucherCodeSchema,
  type VoucherCodeFormValues,
} from "@/features/checkout/schemas/voucherCodeSchema";

function getVoucherSlotKey(voucher: VoucherSelectOption): string {
  const scope =
    voucher.type === "PLATFORM"
      ? "PLATFORM"
      : `SHOP:${voucher.shopId ?? ""}`;
  return `${scope}:${voucher.appliesTo}`;
}

function getVoucherScopeKey(voucher: VoucherSelectOption): string {
  return voucher.type === "PLATFORM"
    ? "PLATFORM"
    : `SHOP:${voucher.shopId ?? voucher.scopeLabel ?? ""}`;
}

// Shared shape for both platform and shop voucher responses.
export interface VoucherSelectOption {
  id: string;
  code: string;
  name: string;
  type: VoucherType;
  appliesTo: VoucherAppliesTo;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  startDate: string;
  endDate: string;
  isEligible?: boolean;
  estimatedDiscount?: number;
  // Optional scope hints used when platform and shop vouchers share one list.
  shopId?: string;
  scopeLabel?: string;
  applyOrderAmount?: number;
}

function formatBadgeValue(voucher: VoucherSelectOption): string {
  if (voucher.discountType === "PERCENTAGE") {
    return `${voucher.discountValue}%`;
  }
  const value = voucher.discountValue;
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}tr`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(0)}K`;
  }
  return formatPrice(value);
}

function getRemainingMinOrderAmount(minOrderAmount: number, orderAmount: number): number {
  return Math.max(0, minOrderAmount - orderAmount);
}

interface VoucherSelectModalProps<T extends VoucherSelectOption> {
  isOpen: boolean;
  onClose: () => void;
  vouchers: T[];
  isLoading?: boolean;
  selectedVouchers: T[];
  onApplyVouchers: (vouchers: T[]) => void;
  orderAmount: number;
  title?: string;
  subtitle?: string;
  emptyTitle?: string;
  emptyHint?: string;
}

export function VoucherSelectModal<T extends VoucherSelectOption>({
  isOpen,
  onClose,
  vouchers,
  isLoading,
  selectedVouchers,
  onApplyVouchers,
  orderAmount,
  title = "Chọn Voucher",
  subtitle = "Áp dụng mã giảm giá toàn sàn cho đơn hàng của bạn",
  emptyTitle = "Hiện tại chưa có mã giảm giá nào trên hệ thống",
  emptyHint = "Hãy theo dõi các chương trình ưu đãi sắp tới của TechHub!",
}: VoucherSelectModalProps<T>) {
  const [tempSelectedIds, setTempSelectedIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<VoucherCodeFormValues>({
    resolver: zodResolver(voucherCodeSchema),
    defaultValues: { code: "" },
  });

  const watchedCode = watch("code");

  // Sync currently applied vouchers into modal temporary selection.
  useEffect(() => {
    if (isOpen) {
      setTempSelectedIds(selectedVouchers.map((v) => v.id));
      reset({ code: "" });
      setErrorMessage(null);
    }
  }, [isOpen, selectedVouchers, reset]);

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !isMounted) return null;

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const selectOrToggleVoucher = (voucher: T, allowDeselect: boolean) => {
    const targetSlot = getVoucherSlotKey(voucher);
    setTempSelectedIds((prev) => {
      if (prev.includes(voucher.id)) {
        return allowDeselect ? prev.filter((id) => id !== voucher.id) : prev;
      }
      const withoutSameSlot = prev.filter((id) => {
        const existing = vouchers.find((item) => item.id === id);
        return existing ? getVoucherSlotKey(existing) !== targetSlot : true;
      });
      return [...withoutSameSlot, voucher.id];
    });
  };

  const liveShopProductDiscount = vouchers
    .filter(
      (v) =>
        tempSelectedIds.includes(v.id) &&
        v.type === "SHOP" &&
        v.appliesTo === "PRODUCT"
    )
    .reduce((sum, v) => sum + (v.estimatedDiscount ?? 0), 0);
  const livePlatformBaseAmount = Math.max(0, orderAmount - liveShopProductDiscount);

  const getEffectiveOrderAmount = (v: T) =>
    v.type === "PLATFORM" ? livePlatformBaseAmount : (v.applyOrderAmount ?? orderAmount);

  const isVoucherCurrentlyEligible = (v: T) => {
    const effectiveAmount = getEffectiveOrderAmount(v);
    if (effectiveAmount < v.minOrderAmount) return false;
    return v.isEligible !== false;
  };

  const handleManualApply = (values: VoucherCodeFormValues) => {
    setErrorMessage(null);
    const code = values.code.trim().toUpperCase();
    if (!code) return;

    const matched = vouchers.find(
      (v) => v.code.toUpperCase() === code
    );

    if (!matched) {
      setErrorMessage(
        `Mã giảm giá "${code}" không tồn tại, đã hết hạn hoặc không áp dụng cho đơn hàng này.`
      );
      return;
    }

    if (!isVoucherCurrentlyEligible(matched)) {
      const remaining = getRemainingMinOrderAmount(
        matched.minOrderAmount,
        getEffectiveOrderAmount(matched)
      );
      const reason =
        remaining > 0
          ? `Đơn hàng chưa đạt mức tối thiểu. Cần mua thêm ${formatPrice(remaining)}.`
          : "Đơn hàng của bạn chưa đủ điều kiện áp dụng mã này.";
      setErrorMessage(reason);
      return;
    }

    selectOrToggleVoucher(matched, false);
    reset({ code: "" });
  };

  const handleConfirm = () => {
    const selectedSet = new Set(tempSelectedIds);
    onApplyVouchers(
      vouchers.filter((v) => selectedSet.has(v.id) && isVoucherCurrentlyEligible(v))
    );
    onClose();
  };

  const eligibleVouchers = vouchers.filter((v) => isVoucherCurrentlyEligible(v));
  const ineligibleVouchers = vouchers.filter((v) => !isVoucherCurrentlyEligible(v));

  const eligibleGroups = eligibleVouchers.reduce<
    Array<{ key: string; label: string; items: T[] }>
  >((groups, voucher) => {
    const key = getVoucherScopeKey(voucher);
    const label =
      voucher.type === "PLATFORM"
        ? "TechHub Toàn sàn"
        : voucher.scopeLabel || "Voucher của Shop";
    const existing = groups.find((group) => group.key === key);
    if (existing) {
      existing.items.push(voucher);
    } else {
      groups.push({ key, label, items: [voucher] });
    }
    return groups;
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col gap-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 font-heading">
                {title}
              </h2>
              <p className="text-xs text-slate-500">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Redeem Code */}
        <form
          onSubmit={(e) => {
            e.stopPropagation();
            void handleSubmit(handleManualApply)(e);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              aria-label="Nhập mã voucher"
              aria-invalid={Boolean(errors.code || errorMessage)}
              {...register("code", {
                onChange: () => {
                  if (errorMessage) setErrorMessage(null);
                },
              })}
              placeholder="Nhập mã voucher (VD: TECHHUB50)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-[#0045cc] focus:ring-2 focus:ring-[#0045cc]/15 uppercase tracking-wide"
            />
          </div>
          <button
            type="submit"
            disabled={!watchedCode?.trim()}
            className="px-4 py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            Áp dụng
          </button>
        </form>

        {/* Error message */}
        {(errors.code?.message || errorMessage) && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errors.code?.message || errorMessage}</span>
          </div>
        )}

        {/* Voucher List Content */}
        <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-3 min-h-[220px] max-h-[50vh]">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#0045cc]" />
              <span className="text-xs">Đang tải mã giảm giá...</span>
            </div>
          ) : vouchers.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-center text-slate-400">
              <Tag className="w-8 h-8 text-slate-300" />
              <p className="text-xs font-medium text-slate-600">
                {emptyTitle}
              </p>
              <span className="text-xs text-slate-500">
                {emptyHint}
              </span>
            </div>
          ) : (
            <>
              {/* 1. Eligible Vouchers grouped by platform and shop */}
              {eligibleGroups.map((group) => (
                <div key={group.key} className="flex flex-col gap-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {group.label} ({group.items.length})
                  </span>
                  {group.items.map((v) => {
                    const isSelected = tempSelectedIds.includes(v.id);
                    const badgeValue = formatBadgeValue(v);

                    return (
                      <div
                        key={v.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        onClick={() => selectOrToggleVoucher(v, true)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectOrToggleVoucher(v, true);
                          }
                        }}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center gap-3 relative ${
                          isSelected
                            ? "border-[#0045cc] bg-[#eff4ff]/60 ring-2 ring-[#0045cc]/20 shadow-xs"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        {/* Left Badge */}
                        <div
                          className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center shrink-0 p-1 text-center border ${
                            v.appliesTo === "SHIPPING_FEE"
                              ? "bg-[#e6f4f1] text-[#006b5b] border-[#006b5b]/20"
                              : "bg-[#eff4ff] text-[#0045cc] border-[#0045cc]/20"
                          }`}
                        >
                          {v.appliesTo === "SHIPPING_FEE" ? (
                            <Truck className="w-3.5 h-3.5 mb-1 opacity-85" />
                          ) : (
                            <Tag className="w-3.5 h-3.5 mb-1 opacity-85" />
                          )}
                          <span className="text-xs font-bold leading-none">
                            -{badgeValue}
                          </span>
                        </div>

                        {/* Middle Info */}
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border shrink-0 text-[#0b1c30] bg-slate-100 border-slate-200">
                              {v.code}
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate min-w-0">
                              {v.name}
                            </span>
                          </div>
                          {v.scopeLabel && (
                            <span className="text-xs font-semibold text-slate-500">
                              {v.scopeLabel}
                            </span>
                          )}

                          <p className="text-xs text-slate-500 mt-0.5">
                            Đơn tối thiểu {formatPrice(v.minOrderAmount)}
                            {v.maxDiscountAmount
                              ? ` • Giảm tối đa ${formatPrice(v.maxDiscountAmount)}`
                              : ""}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>HSD: {formatDate(v.endDate)}</span>
                            </span>
                            {(v.estimatedDiscount ?? 0) > 0 && (
                              <span className="font-bold text-[#006b5b] text-xs">
                                Tiết kiệm {formatPrice(v.estimatedDiscount ?? 0)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Selection Indicator */}
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                            isSelected
                              ? "border-[#0045cc] bg-[#0045cc] text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* 2. Ineligible Vouchers */}
              {ineligibleVouchers.length > 0 && (
                <div className="flex flex-col gap-2.5 mt-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Chưa đủ điều kiện ({ineligibleVouchers.length})
                  </span>
                  {ineligibleVouchers.map((v) => {
                    const badgeValue = formatBadgeValue(v);
                    const effectiveAmount = getEffectiveOrderAmount(v);

                    return (
                      <div
                        key={v.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 opacity-80 flex items-center gap-3 relative cursor-not-allowed select-none"
                      >
                        {/* Left Badge Muted */}
                        <div className="w-14 h-14 rounded-xl bg-slate-300 text-slate-700 flex flex-col items-center justify-center shrink-0 p-1 text-center">
                          <Tag className="w-3.5 h-3.5 mb-0.5 text-slate-500" />
                          <span className="text-xs font-bold leading-none">
                            -{badgeValue}
                          </span>
                        </div>

                        {/* Middle Info */}
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded shrink-0">
                              {v.code}
                            </span>
                            <span className="text-xs font-semibold text-slate-700 truncate min-w-0">
                              {v.name}
                            </span>
                          </div>
                          {v.scopeLabel && (
                            <span className="text-xs font-medium text-slate-500">
                              {v.scopeLabel}
                            </span>
                          )}

                          <p className="text-xs text-slate-500 mt-0.5">
                            Đơn tối thiểu {formatPrice(v.minOrderAmount)}
                          </p>

                          {/* Upsell Alert */}
                          <div className="mt-1 text-xs font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded inline-flex items-center gap-1 self-start border border-amber-200/70">
                            <HelpCircle className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>
                              {v.minOrderAmount > effectiveAmount
                                ? `Mua thêm ${formatPrice(
                                    getRemainingMinOrderAmount(
                                      v.minOrderAmount,
                                      effectiveAmount
                                    )
                                  )} để áp dụng mã`
                                : "Chưa đạt điều kiện áp dụng"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setTempSelectedIds([])}
            disabled={tempSelectedIds.length === 0}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Bỏ chọn tất cả
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              {tempSelectedIds.length > 0
                ? `Xác nhận (${tempSelectedIds.length})`
                : "Xác nhận"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
