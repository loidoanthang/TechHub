"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SellerOrderStatusBreakdownDto } from "@/types/sellerDashboard";

interface DashboardTodoListProps {
  breakdown?: SellerOrderStatusBreakdownDto;
  isLoading?: boolean;
}

export function DashboardTodoList({
  breakdown,
  isLoading,
}: DashboardTodoListProps) {
  const pendingConfirmation = breakdown?.pendingConfirmation ?? 0;
  const preparing = (breakdown?.confirmed ?? 0) + (breakdown?.preparing ?? 0);
  const waitingPickup = breakdown?.waitingForPickup ?? 0;
  const returnRequested = breakdown?.returnRequested ?? 0;

  const totalUrgent = pendingConfirmation + preparing + returnRequested;

  if (isLoading) {
    return (
      <div className="h-12 w-full bg-slate-100 rounded-2xl animate-pulse" />
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:px-4 sm:py-2.5 rounded-2xl border border-[#e2e8f0] shadow-2xs">
      <div className="flex items-center justify-between sm:justify-start gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
          <span className="text-xs font-bold text-[#0b1c30]">
            Cần xử lý hôm nay ({totalUrgent}):
          </span>
        </div>

        <Link
          href="/seller/orders"
          className="sm:hidden text-[11px] font-bold text-[#0045cc] hover:underline flex items-center gap-0.5"
        >
          <span>Xem tất cả</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Grid 2 cols on mobile, flex row on tablet/desktop */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
        {/* Chờ xác nhận */}
        <Link
          href="/seller/orders?status=PENDING_CONFIRMATION"
          className="flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:border-[#0045cc]/40 hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            <span className="text-[11px] sm:text-xs">Chờ duyệt:</span>
          </div>
          <strong className="font-bold text-[#0b1c30] tabular-nums">{pendingConfirmation}</strong>
        </Link>

        {/* Chờ đóng gói */}
        <Link
          href="/seller/orders?status=PREPARING"
          className="flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:border-[#0045cc]/40 hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0045cc] shrink-0" />
            <span className="text-[11px] sm:text-xs">Chờ đóng gói:</span>
          </div>
          <strong className="font-bold text-[#0b1c30] tabular-nums">{preparing}</strong>
        </Link>

        {/* Chờ giao hàng */}
        <Link
          href="/seller/orders?status=WAITING_FOR_PICKUP"
          className="flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:border-[#0045cc]/40 hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            <span className="text-[11px] sm:text-xs">Chờ lấy:</span>
          </div>
          <strong className="font-bold text-[#0b1c30] tabular-nums">{waitingPickup}</strong>
        </Link>

        {/* Khiếu nại / Trả hàng */}
        {returnRequested > 0 && (
          <Link
            href="/seller/orders?status=RETURN_REQUESTED"
            className="flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:border-rose-300 hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              <span className="text-[11px] sm:text-xs">Đổi trả:</span>
            </div>
            <strong className="font-bold text-rose-600 tabular-nums">{returnRequested}</strong>
          </Link>
        )}
      </div>

      <Link
        href="/seller/orders"
        className="hidden sm:flex text-[11px] font-bold text-[#0045cc] hover:underline items-center gap-1"
      >
        <span>Xem tất cả đơn</span>
        <ArrowRight className="w-3 h-3" />
      </Link>
    </div>
  );
}
