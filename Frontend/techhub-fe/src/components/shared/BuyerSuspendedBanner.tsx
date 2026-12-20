"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";

export function BuyerSuspendedBanner() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || user?.status !== "SUSPENDED") {
    return null;
  }

  return (
    <div
      role="status"
      className="w-full bg-amber-50 border-b border-amber-200 px-4 py-2.5"
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-900">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <AlertTriangle
            className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0"
            aria-hidden="true"
          />
          <p className="leading-snug">
            Tài khoản đang tạm ngưng quyền mua sắm. Đơn hàng cũ và kênh bán hàng (nếu có) vẫn hoạt động bình thường.
          </p>
        </div>
        <Link
          href="/account/orders"
          className="font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950 shrink-0"
        >
          Xem đơn hàng
        </Link>
      </div>
    </div>
  );
}
