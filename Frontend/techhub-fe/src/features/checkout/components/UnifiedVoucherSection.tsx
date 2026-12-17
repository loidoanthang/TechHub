"use client";

import { useState } from "react";
import { Tag, X } from "lucide-react";
import type { CartPlatformVoucherResponse } from "@/types/voucher";
import type { CartShopVoucherResponse } from "@/features/shops/types/shop";
import type { VoucherAppliesTo } from "@/types/enums";
import {
  VoucherSelectModal,
  type VoucherSelectOption,
} from "./VoucherSelectModal";

export interface ShopVoucherGroup {
  shopId: string;
  shopName: string;
  orderAmount: number;
  vouchers: CartShopVoucherResponse[];
}

interface UnifiedVoucherSectionProps {
  platformVouchers: CartPlatformVoucherResponse[];
  shopGroups: ShopVoucherGroup[];
  selectedPlatformVouchers: CartPlatformVoucherResponse[];
  selectedShopVouchers: Record<string, CartShopVoucherResponse[]>;
  totalProductAmount: number;
  onApplyPlatformVoucher: (
    appliesTo: VoucherAppliesTo,
    voucher: CartPlatformVoucherResponse | null
  ) => void;
  onApplyShopVoucher: (
    shopId: string,
    appliesTo: VoucherAppliesTo,
    voucher: CartShopVoucherResponse | null
  ) => void;
}

type UnifiedVoucherOption = VoucherSelectOption & {
  shopId?: string;
  scopeLabel: string;
  applyOrderAmount: number;
};

export function UnifiedVoucherSection({
  platformVouchers,
  shopGroups,
  selectedPlatformVouchers,
  selectedShopVouchers,
  totalProductAmount,
  onApplyPlatformVoucher,
  onApplyShopVoucher,
}: UnifiedVoucherSectionProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const estimatedShopProductDiscount = Object.values(selectedShopVouchers)
    .flat()
    .filter((voucher) => voucher.appliesTo === "PRODUCT")
    .reduce((sum, voucher) => sum + (voucher.estimatedDiscount ?? 0), 0);
  const platformBaseAmount = Math.max(0, totalProductAmount - estimatedShopProductDiscount);

  // Shop vouchers are evaluated and displayed first, followed by platform vouchers on remaining subtotal.
  const options: UnifiedVoucherOption[] = [
    ...shopGroups.flatMap((group) =>
      (Array.isArray(group.vouchers) ? group.vouchers : []).map((voucher) => ({
        ...voucher,
        type: "SHOP" as const,
        shopId: group.shopId,
        scopeLabel: group.shopName,
        applyOrderAmount: group.orderAmount,
      }))
    ),
    ...(Array.isArray(platformVouchers) ? platformVouchers : []).map((voucher) => ({
      ...voucher,
      type: voucher.type ?? ("PLATFORM" as const),
      scopeLabel: "Toàn sàn",
      applyOrderAmount: platformBaseAmount,
      isEligible:
        voucher.isEligible === false
          ? false
          : platformBaseAmount >= voucher.minOrderAmount,
    })),
  ];

  const selectedOptions: UnifiedVoucherOption[] = [
    ...Object.entries(selectedShopVouchers).flatMap(([shopId, vouchers]) => {
      const group = shopGroups.find((item) => item.shopId === shopId);
      const scopeLabel = group?.shopName ?? "Voucher Shop";
      const applyOrderAmount = group?.orderAmount ?? totalProductAmount;
      return vouchers.map((voucher) => ({
        ...voucher,
        shopId,
        scopeLabel,
        applyOrderAmount,
      }));
    }),
    ...selectedPlatformVouchers.map((voucher) => ({
      ...voucher,
      scopeLabel: "Toàn sàn",
      applyOrderAmount: platformBaseAmount,
    })),
  ];

  const syncSelectedVouchers = (nextSelected: UnifiedVoucherOption[]) => {
    const slots: VoucherAppliesTo[] = ["PRODUCT", "SHIPPING_FEE"];

    slots.forEach((slot) => {
      const matched = nextSelected.find(
        (item) => !item.shopId && item.appliesTo === slot
      );
      const voucher = matched
        ? platformVouchers.find((item) => item.id === matched.id) ?? null
        : null;
      onApplyPlatformVoucher(slot, voucher);
    });

    shopGroups.forEach((group) => {
      slots.forEach((slot) => {
        const matched = nextSelected.find(
          (item) => item.shopId === group.shopId && item.appliesTo === slot
        );
        const voucher = matched
          ? group.vouchers.find((item) => item.id === matched.id) ?? null
          : null;
        onApplyShopVoucher(group.shopId, slot, voucher);
      });
    });
  };

  const handleRemoveChip = (option: UnifiedVoucherOption) => {
    if (option.type === "PLATFORM") {
      onApplyPlatformVoucher(option.appliesTo, null);
      return;
    }
    if (option.shopId) {
      onApplyShopVoucher(option.shopId, option.appliesTo, null);
    }
  };

  const appliedCount = selectedOptions.length;

  return (
    <div className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-sm px-4 sm:px-5 py-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Tag className="w-4 h-4 text-[#0045cc] shrink-0" />
          <span className="text-sm font-bold text-[#0b1c30] truncate">
            TechHub Voucher
          </span>
          {/* {appliedCount > 0 && (
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
              {appliedCount} mã
            </span>
          )} */}
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="text-xs font-semibold text-[#0045cc] hover:underline cursor-pointer shrink-0"
        >
          Chọn hoặc nhập mã
        </button>
      </div>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedOptions.map((option) => (
            <span
              key={`${option.type}-${option.shopId ?? "platform"}-${option.id}`}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium max-w-full ${
                option.appliesTo === "SHIPPING_FEE"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-[#eff4ff] border-blue-200 text-[#0045cc]"
              }`}
            >
              <span className="font-mono font-bold shrink-0">{option.code}</span>
              <span className="text-[10px] opacity-80 truncate">
                · {option.scopeLabel}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveChip(option)}
                aria-label={`Bỏ chọn mã ${option.code}`}
                className="p-0.5 rounded hover:bg-black/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <VoucherSelectModal<UnifiedVoucherOption>
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        vouchers={options}
        selectedVouchers={selectedOptions}
        onApplyVouchers={syncSelectedVouchers}
        orderAmount={totalProductAmount}
        title="Chọn Voucher"
        subtitle=""
        emptyTitle="Chưa có mã giảm giá khả dụng"
        emptyHint="Hiện không có mã nào phù hợp cho đơn hàng này."
      />
    </div>
  );
}
