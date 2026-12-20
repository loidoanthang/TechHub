"use client";

import Link from "next/link";
import { Loader2, Store, ArrowLeft } from "lucide-react";
import {
  useShopProfileQuery,
  useShopVouchersQuery,
} from "../hooks/useShopQueries";
import { ShopHeaderBanner } from "./ShopHeaderBanner";
import { ShopVouchersList } from "./ShopVouchersList";
import { ShopProductsGrid } from "./ShopProductsGrid";
import { ROUTES } from "@/lib/constants";

interface ShopProfileViewProps {
  sellerName: string;
}

export function ShopProfileView({ sellerName }: ShopProfileViewProps) {
  const {
    data: shop,
    isLoading: isShopLoading,
    error: shopError,
  } = useShopProfileQuery(sellerName);

  const { data: vouchers = [], isLoading: isVouchersLoading } = useShopVouchersQuery(
    sellerName
  );

  if (isShopLoading) {
    return (
      <div className="w-full min-h-[50vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-10 h-10 animate-spin text-[#0045cc]" />
        <p className="text-sm font-medium text-[#737688]">Đang tải thông tin cửa hàng...</p>
      </div>
    );
  }

  if (shopError || !shop) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center">
          <Store className="w-8 h-8" />
        </div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0b1c30] tracking-tight">
          Không tìm thấy Cửa hàng
        </h1>
        <p className="text-xs text-[#737688] max-w-md leading-relaxed">
          Cửa hàng với định danh &ldquo;<strong>{sellerName}</strong>&rdquo; không tồn tại hoặc đã tạm dừng hoạt động trên sàn TechHub Marketplace.
        </p>
        <Link
          href={ROUTES.HOME}
          className="mt-2 px-5 py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Trang chủ</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 flex flex-col gap-8 w-full">
      {/* 1. Header Banner & Identity */}
      <ShopHeaderBanner shop={shop} productCount={shop.productCount ?? 0} />

      {/* 2. Exclusive Vouchers */}
      {isVouchersLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-slate-200/60 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <ShopVouchersList vouchers={vouchers} shopName={shop.name} />
      )}

      {/* 3. Shop Products Grid & Filters */}
      <ShopProductsGrid shopId={shop.id} shopName={shop.name} />
    </div>
  );
}
