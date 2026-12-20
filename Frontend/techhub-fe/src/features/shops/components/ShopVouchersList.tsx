"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Ticket, Copy, Check, Clock, Truck, Tag } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { toast } from "@/lib/toast";
import type { CartShopVoucherResponse } from "../types/shop";
import type { VoucherAppliesTo } from "@/types/enums";

interface ShopVouchersListProps {
  vouchers: CartShopVoucherResponse[];
  shopName: string;
}

const VOUCHER_THEME: Record<
  VoucherAppliesTo,
  {
    label: string;
    Icon: typeof Tag;
    accentText: string;
    badge: string;
    cardHoverBorder: string;
    codePillHover: string;
    actionButton: string;
    focusRing: string;
  }
> = {
  PRODUCT: {
    label: "Sản phẩm",
    Icon: Tag,
    accentText: "text-[#0045cc]",
    badge: "bg-[#eff4ff] text-[#0045cc]",
    cardHoverBorder: "hover:border-[#0045cc]/40",
    codePillHover: "hover:border-[#0045cc]",
    actionButton: "bg-[#0045cc] hover:bg-[#0d5bff] text-white",
    focusRing: "focus-visible:ring-[#0045cc]/40",
  },
  SHIPPING_FEE: {
    label: "Vận chuyển",
    Icon: Truck,
    accentText: "text-[#006b5b]",
    badge: "bg-[#006b5b]/10 text-[#006b5b]",
    cardHoverBorder: "hover:border-[#006b5b]/45",
    codePillHover: "hover:border-[#006b5b]",
    actionButton: "bg-[#006b5b] hover:opacity-90 text-white",
    focusRing: "focus-visible:ring-[#006b5b]/40",
  },
};

function formatExpiryDate(endDate?: string | null): string | null {
  if (!endDate) return null;
  const parsed = new Date(endDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("vi-VN");
}

function getGridClassName(count: number): string {
  if (count === 1) return "grid-cols-1 max-w-xl";
  return "grid-cols-1 lg:grid-cols-2";
}

export function ShopVouchersList({ vouchers, shopName }: ShopVouchersListProps) {
  const headingId = useId();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  if (!vouchers || vouchers.length === 0) {
    return null;
  }

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setLiveMessage(`Đã sao chép mã ${code}`);
      toast.success(`Đã sao chép mã ${code}`);
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = setTimeout(() => {
        setCopiedCode(null);
        setLiveMessage("");
      }, 2500);
    } catch {
      toast.error("Không thể sao chép mã. Vui lòng sao chép thủ công.");
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="w-full flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#eff4ff] text-[#0045cc] flex items-center justify-center shrink-0">
            <Ticket className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-base font-bold text-[#0b1c30] font-heading break-words leading-snug"
            >
              Voucher Ưu Đãi Độc Quyền từ {shopName}
            </h2>
            <p className="text-xs text-[#434656] mt-0.5">
              Sao chép mã và dán tại bước Thanh toán
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-[#434656] bg-[#eff4ff] px-2.5 py-1 rounded-full shrink-0 tabular-nums">
          {vouchers.length} mã khả dụng
        </span>
      </div>

      {/* Screen reader status announcement for copy actions */}
      <span className="sr-only" aria-live="polite">
        {liveMessage}
      </span>

      {/* Keep ticket grid spacious across desktop and tablet viewports */}
      <div className={`grid ${getGridClassName(vouchers.length)} gap-4`}>
        {vouchers.map((voucher) => {
          const isCopied = copiedCode === voucher.code;
          const theme =
            VOUCHER_THEME[voucher.appliesTo] ?? VOUCHER_THEME.PRODUCT;
          const TypeIcon = theme.Icon;
          const discountLabel =
            voucher.discountType === "PERCENTAGE"
              ? `Giảm ${voucher.discountValue}%`
              : `Giảm ${formatPrice(voucher.discountValue)}`;
          const expiryText = formatExpiryDate(voucher.endDate);
          const actionButtonClass = isCopied
            ? "bg-[#006b5b] text-white"
            : theme.actionButton;
          const actionAriaLabel = isCopied
            ? `Đã sao chép mã ${voucher.code}`
            : `Sao chép mã ${voucher.code} (${discountLabel})`;

          return (
            <article
              key={voucher.id}
              className={`relative bg-white rounded-xl border border-slate-200 ${theme.cardHoverBorder} transition-colors flex flex-col sm:flex-row sm:items-stretch overflow-hidden`}
            >
              {/* Main offer details */}
              <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${theme.badge}`}
                  >
                    <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    {theme.label}
                  </span>
                  {voucher.maxDiscountAmount && voucher.discountType === "PERCENTAGE" && (
                    <span className="text-xs text-[#434656] tabular-nums">
                      Tối đa {formatPrice(voucher.maxDiscountAmount)}
                    </span>
                  )}
                </div>

                <div>
                  <p className={`text-lg font-extrabold tracking-tight tabular-nums leading-tight ${theme.accentText}`}>
                    {discountLabel}
                  </p>
                  <p className="text-sm font-medium text-[#0b1c30] mt-0.5 line-clamp-2 break-words">
                    {voucher.name || `Mã giảm giá ${voucher.code}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#434656] mt-auto pt-1">
                  <span className="tabular-nums">
                    Đơn tối thiểu:{" "}
                    <strong className="font-semibold text-[#0b1c30]">
                      {formatPrice(voucher.minOrderAmount)}
                    </strong>
                  </span>
                  {expiryText && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      HSD: {expiryText}
                    </span>
                  )}
                </div>
              </div>

              {/* Ticket divider with subtle cutouts matching storefront canvas */}
              <div className="relative flex sm:flex-col items-center shrink-0">
                <div className="hidden sm:block absolute -top-2 -left-2 w-4 h-4 rounded-full bg-[#f8f9ff] border border-slate-200 z-10 pointer-events-none" />
                <div className="w-full sm:w-px h-px sm:h-full border-t sm:border-t-0 sm:border-l border-dashed border-slate-200" />
                <div className="hidden sm:block absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-[#f8f9ff] border border-slate-200 z-10 pointer-events-none" />
              </div>

              {/* Ticket stub: clickable code pill and copy action */}
              <div className="sm:w-[172px] shrink-0 p-3 sm:p-4 bg-[#f8f9ff]/60 flex sm:flex-col items-center justify-between sm:justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopyCode(voucher.code)}
                  title={`Nhấn để sao chép mã ${voucher.code}`}
                  aria-label={actionAriaLabel}
                  className={`min-w-0 max-w-full min-h-[44px] sm:min-h-[34px] px-2.5 py-2 sm:py-1.5 rounded-lg bg-white border border-dashed border-slate-300 font-mono text-xs font-bold tracking-wide truncate cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 ${theme.codePillHover} ${theme.focusRing} ${theme.accentText}`}
                >
                  {voucher.code}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyCode(voucher.code)}
                  aria-label={actionAriaLabel}
                  className={`sm:w-full min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 ${theme.focusRing} ${actionButtonClass}`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
