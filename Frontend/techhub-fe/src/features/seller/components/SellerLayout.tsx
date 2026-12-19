"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  PackageCheck,
  Boxes,
  PlusCircle,
  TicketPercent,
  Settings,
  ExternalLink,
  Store,
  Menu,
  X,
  ChevronDown,
  LogOut,
  ArrowLeft,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  FileX,
  RotateCcw,
  MessageSquareQuote,
  MessageCircle,
  Wallet,
  Bell,
  Lock,
} from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useSellerShopQuery, useUpdateShopStatusMutation } from "../hooks/useSellerQueries";
import { useUnreadNotificationCount } from "@/features/notifications/api/notificationQueries";
import { useChatUnreadCount } from "@/features/chat/hooks/useChatWebSocket";
import { NotificationBell } from "@/features/notifications/components";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api/error";
import { ROUTES } from "@/lib/constants";
import { UserAvatar } from "@/components/shared";
import type { ShopStatus } from "@/types/enums";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  disabledWhenShopSuspended?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

function SellerNavigationLink({
  item,
  isActive,
  isSuspended,
  onClick,
  mobile,
}: {
  item: NavItem;
  isActive: boolean;
  isSuspended: boolean;
  onClick?: () => void;
  mobile?: boolean;
}) {
  const Icon = item.icon;
  const isItemDisabled = Boolean(item.disabledWhenShopSuspended && isSuspended);

  if (isItemDisabled) {
    return (
      <div
        title="Tính năng bị khóa do gian hàng đang bị đình chỉ"
        className={`flex items-center justify-between ${
          mobile ? "px-3 py-2.5" : "px-2.5 py-2"
        } rounded-xl text-xs font-semibold text-slate-400 bg-slate-50/60 cursor-not-allowed select-none opacity-60`}
      >
        <div className={`flex items-center ${mobile ? "gap-2.5" : "gap-2"}`}>
          <Icon className="w-4 h-4 shrink-0 text-slate-400" />
          <span className="truncate">{item.label}</span>
        </div>
        <span className="flex items-center gap-1 text-[10px] text-rose-500 font-bold bg-rose-50 px-1.5 py-0.5 rounded-md">
          <Lock className="w-2.5 h-2.5" />
          Khóa
        </span>
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={`flex items-center justify-between ${
        mobile ? "px-3 py-2.5" : "px-2.5 py-2"
      } rounded-xl text-xs font-semibold transition-all ${
        isActive
          ? "bg-[#0045cc] text-white shadow-xs font-bold"
          : "text-[#434656] hover:bg-[#eff4ff] hover:text-[#0045cc]"
      }`}
    >
      <div className={`flex items-center ${mobile ? "gap-2.5" : "gap-2"}`}>
        <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-[#737688]"}`} />
        <span className="truncate">{item.label}</span>
      </div>
      {item.badge !== undefined && (
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
            isActive ? "bg-white text-primary" : "bg-red-500 text-white"
          }`}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

export function SellerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isLoading: isAuthLoading, isAuthenticated, logout, refreshProfile } = useAuth();
  const {
    data: shop,
    isLoading: isShopLoading,
    isError: isShopError,
    error: shopError,
    refetch: refetchShop,
  } = useSellerShopQuery();
  const { badgeText: notifBadge, hasUnread: hasUnreadNotif } =
    useUnreadNotificationCount({ enabled: isAuthenticated });
  const chatUnread = useChatUnreadCount(isAuthenticated, null, user?.id ?? null);
  const updateStatusMutation = useUpdateShopStatusMutation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);

  // Auto-sync profile if authenticated buyer might have just been approved as SELLER
  const hasRefreshedRef = React.useRef(false);
  React.useEffect(() => {
    if (isAuthenticated && user && !user.roles?.includes("SELLER") && !hasRefreshedRef.current) {
      hasRefreshedRef.current = true;
      refreshProfile();
    }
  }, [isAuthenticated, user, refreshProfile]);

  // If on seller registration page, do not wrap in sidebar layout
  if (pathname === "/seller/register" || pathname.startsWith("/seller/register/")) {
    return <>{children}</>;
  }

  // Loading state
  if (isAuthLoading || (isAuthenticated && isShopLoading)) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-[#0045cc] animate-spin" />
        <span className="text-xs font-semibold text-[#737688]">
          Đang tải Kênh Người Bán TechHub...
        </span>
      </div>
    );
  }

  // Unauthenticated Guard
  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-[#c3c5d9]/30 shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0045cc]/10 text-[#0045cc] flex items-center justify-center">
            <Store className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-lg font-bold text-[#0b1c30]">
            Yêu cầu Đăng nhập Kênh Người Bán
          </h2>
          <p className="text-xs text-[#737688] leading-relaxed">
            Vui lòng đăng nhập với tài khoản đối tác bán hàng TechHub để truy cập trang quản trị.
          </p>
          <Link
            href={`${ROUTES.LOGIN}?returnUrl=/seller/dashboard`}
            className="w-full py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all text-center"
          >
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    );
  }

  // Not a Seller Guard
  const isSeller = user.roles?.includes("SELLER");
  if (!isSeller) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-[#c3c5d9]/30 shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0045cc]/10 text-[#0045cc] flex items-center justify-center">
            <Store className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-lg font-bold text-[#0b1c30]">
            Chưa Đăng Ký Kênh Người Bán
          </h2>
          <p className="text-xs text-[#737688] leading-relaxed">
            Tài khoản hiện tại của bạn chưa mở gian hàng trên TechHub. Hãy hoàn tất hồ sơ đăng ký đối tác để bắt đầu kinh doanh.
          </p>
          <Link
            href={ROUTES.SELLER.REGISTER}
            className="w-full py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all text-center"
          >
            Đăng ký bán hàng ngay
          </Link>
          <Link
            href={ROUTES.HOME}
            className="text-xs font-semibold text-[#737688] hover:text-[#0045cc]"
          >
            Quay lại sàn mua hàng
          </Link>
        </div>
      </div>
    );
  }

  const shopErrorCode = getApiErrorCode(shopError);
  const isBannedOrInactiveError =
    isShopError &&
    (shopErrorCode === "SHOP_NOT_ACTIVE" ||
      shopErrorCode === "SHOP_BANNED" ||
      shopErrorCode === "BANNED");

  // Hard lockout for BANNED shops or SHOP_NOT_ACTIVE / BANNED responses
  if (shop?.status === "BANNED" || isBannedOrInactiveError) {
    const lockoutReason = isShopError
      ? getApiErrorMessage(
          shopError,
          "Gian hàng của bạn đã bị khóa vĩnh viễn hoặc ngừng hoạt động."
        )
      : "Gian hàng của bạn đã bị khóa vĩnh viễn do vi phạm chính sách của TechHub.";

    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-red-200 shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-lg font-bold text-[#0b1c30]">
            Gian Hàng Đã Bị Khóa Vĩnh Viễn
          </h2>
          <p className="text-xs text-[#737688] leading-relaxed">
            {lockoutReason} Mọi quyền truy cập Kênh Người Bán đã bị vô hiệu hóa.
          </p>
          <div className="flex flex-col gap-2 w-full pt-2">
            <Link
              href={ROUTES.HOME}
              className="w-full py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all text-center"
            >
              Về sàn mua hàng
            </Link>
            <button
              type="button"
              onClick={logout}
              className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Generic shop fetch failure guard: never silently default to ACTIVE
  if (isShopError && !shop) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-rose-200 shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-lg font-bold text-[#0b1c30]">
            Không thể xác minh trạng thái gian hàng
          </h2>
          <p className="text-xs text-[#737688] leading-relaxed">
            {getApiErrorMessage(shopError, "Đã xảy ra lỗi khi tải thông tin gian hàng. Vui lòng thử lại.")}
          </p>
          <div className="flex flex-col gap-2 w-full pt-2">
            <button
              type="button"
              onClick={() => refetchShop()}
              className="w-full py-2.5 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-bold transition-all"
            >
              Thử lại
            </button>
            <Link
              href={ROUTES.HOME}
              className="text-xs font-semibold text-[#737688] hover:text-[#0045cc] py-1"
            >
              Quay lại sàn mua hàng
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentStatus: ShopStatus = shop?.status ?? "SUSPENDED";

  const handleToggleStatus = (newStatus: ShopStatus) => {
    setStatusDropdownOpen(false);
    if (newStatus !== currentStatus) {
      updateStatusMutation.mutate(newStatus);
    }
  };

  const navSections: NavSection[] = [
    {
      title: "TỔNG QUAN",
      items: [
        {
          label: "Tổng quan & Chỉ số",
          href: ROUTES.SELLER.DASHBOARD,
          icon: LayoutDashboard,
        },
        {
          label: "Thông báo gian hàng",
          href: ROUTES.SELLER.NOTIFICATIONS,
          icon: Bell,
          badge: hasUnreadNotif ? notifBadge : undefined,
        },
        {
          label: "Tin nhắn khách hàng",
          href: ROUTES.SELLER.CHAT,
          icon: MessageCircle,
          badge:
            chatUnread > 0
              ? chatUnread > 99
                ? "99+"
                : String(chatUnread)
              : undefined,
        },
      ],
    },
    {
      title: "QUẢN LÝ ĐƠN HÀNG",
      items: [
        {
          label: "Tất cả đơn hàng",
          href: "/seller/orders",
          icon: PackageCheck,
        },
        {
          label: "Ví & Doanh thu",
          href: ROUTES.SELLER.WALLET,
          icon: Wallet,
        },
        // {
        //   label: "Yêu cầu hủy đơn",
        //   href: "/seller/orders?tab=cancellations",
        //   icon: FileX,
        // },
        // {
        //   label: "Yêu cầu trả hàng",
        //   href: "/seller/orders?tab=returns",
        //   icon: RotateCcw,
        // },
        {
          label: "Đánh giá & Phản hồi",
          href: "/seller/reviews",
          icon: MessageSquareQuote,
        },
      ],
    },
    {
      title: "QUẢN LÝ SẢN PHẨM",
      items: [
        {
          label: "Tất cả sản phẩm",
          href: "/seller/products",
          icon: Boxes,
        },
        {
          label: "Thêm sản phẩm mới",
          href: "/seller/products/new",
          icon: PlusCircle,
          disabledWhenShopSuspended: true,
        },
      ],
    },
    {
      title: "MARKETING & CÀI ĐẶT",
      items: [
        {
          label: "Mã giảm giá Shop",
          href: "/seller/vouchers",
          icon: TicketPercent,
          disabledWhenShopSuspended: true,
        },
        {
          label: "Kho hàng & Vận chuyển",
          href: "/seller/settings",
          icon: Settings,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9fc] flex flex-col overflow-x-hidden w-full max-w-full">
      {/* 1. TOP HEADER */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-[#e2e8f0] shadow-xs">
        <div className="px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 max-w-full">
          {/* Left: Mobile hamburger & Logo */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 sm:p-2 rounded-xl text-[#434656] hover:bg-[#eff4ff] transition-colors"
              aria-label="Mở hoặc đóng menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link href={ROUTES.SELLER.DASHBOARD} className="flex items-center gap-1.5 sm:gap-2 group">
              <span className="font-heading text-lg sm:text-xl font-extrabold tracking-tight text-[#0b1c30]">
                TECH<span className="text-[#0045cc]">HUB</span>
              </span>
              <span className="hidden sm:inline h-4 w-px bg-[#c3c5d9]"></span>
              <span className="hidden sm:inline text-[11px] font-extrabold text-[#0045cc] uppercase tracking-wider bg-[#eff4ff] px-2 py-0.5 rounded-md border border-[#0045cc]/20">
                Seller Centre
              </span>
            </Link>
          </div>

          {/* Center/Right: Shop Status, Public Shop Link & Profile */}
          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            {/* Shop Status Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  currentStatus === "ACTIVE"
                    ? "bg-[#006b5b]/10 text-[#006b5b] border-[#006b5b]/20 hover:bg-[#006b5b]/20"
                    : currentStatus === "PAUSED"
                    ? "bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100"
                    : "bg-red-50 text-red-700 border-red-300"
                }`}
                disabled={currentStatus === "SUSPENDED" || updateStatusMutation.isPending}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    currentStatus === "ACTIVE"
                      ? "bg-[#006b5b] animate-pulse"
                      : currentStatus === "PAUSED"
                      ? "bg-amber-500"
                      : "bg-red-500"
                  }`}
                />
                <span className="hidden sm:inline">
                  {currentStatus === "ACTIVE"
                    ? "Đang mở cửa"
                    : currentStatus === "PAUSED"
                    ? "Tạm nghỉ"
                    : "Bị đình chỉ"}
                </span>
                {currentStatus !== "SUSPENDED" && <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {statusDropdownOpen && currentStatus !== "SUSPENDED" && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-[#e2e8f0] p-1.5 z-50 animate-in fade-in zoom-in-95">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus("ACTIVE")}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-[#0b1c30] hover:bg-[#eff4ff] rounded-xl flex items-center gap-2 transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#006b5b]" />
                    <span>Mở cửa kinh doanh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus("PAUSED")}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 rounded-xl flex items-center gap-2 transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span>Tạm nghỉ bán hàng</span>
                  </button>
                </div>
              )}
            </div>

            {/* Link to Public Store */}
            {shop?.sellerName && (
              <Link
                href={ROUTES.SHOPS(shop.sellerName)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-[#434656] hover:text-[#0045cc] bg-white border border-[#e2e8f0] px-3 py-1.5 rounded-xl hover:border-[#0045cc]/30 transition-all shadow-2xs"
              >
                <span>Xem gian hàng</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}

            {/* Back to Marketplace */}
            <Link
              href={ROUTES.HOME}
              className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-[#737688] hover:text-[#0b1c30] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Về sàn mua hàng</span>
            </Link>

            {/* Notification Bell */}
            <NotificationBell portalContext="seller" />

            <div className="hidden sm:block h-4 w-px bg-[#c3c5d9]"></div>

            {/* User Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <UserAvatar
                src={shop?.avatarUrl || user.avatarUrl}
                alt={shop?.shopName || "Gian hàng"}
                size={32}
                className="rounded-xl ring-2 ring-[#eff4ff]"
              />
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-[#0b1c30] leading-tight line-clamp-1 max-w-[120px]">
                  {shop?.shopName || "Gian hàng của tôi"}
                </span>
                <span className="text-[10px] text-[#737688]">Kênh Người Bán</span>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                className="p-1 sm:p-1.5 rounded-xl text-[#737688] hover:text-[#ba1a1a] hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. BODY WITH SIDEBAR & CONTENT */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {/* DESKTOP SIDEBAR */}
        <aside className="hidden lg:block w-56 bg-white border-r border-[#e2e8f0] shrink-0 p-3">
          <div className="sticky top-20 flex flex-col gap-5">
            {/* Navigation Groups */}
            <nav className="flex flex-col gap-4">
              {navSections.map((section) => (
                <div key={section.title} className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-extrabold text-[#737688] tracking-wider px-2.5 mb-1">
                    {section.title}
                  </span>
                  {section.items.map((item) => (
                    <SellerNavigationLink
                      key={item.href}
                      item={item}
                      isActive={pathname === item.href}
                      isSuspended={currentStatus === "SUSPENDED"}
                    />
                  ))}
                </div>
              ))}
            </nav>
          </div>
        </aside>

        {/* MOBILE SIDEBAR DRAWER */}
        {mobileMenuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu Kênh Người Bán"
            tabIndex={-1}
            onKeyDown={(e) => {
              if (e.key === "Escape") setMobileMenuOpen(false);
            }}
            className="fixed inset-0 z-50 lg:hidden"
          >
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="fixed inset-y-0 left-0 w-72 bg-white p-5 flex flex-col gap-5 z-50 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-4">
                <span className="font-heading font-extrabold text-[#0b1c30]">
                  Kênh Người Bán
                </span>
                <button
                  type="button"
                  aria-label="Đóng menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded-lg text-[#737688] hover:bg-[#eff4ff]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex flex-col gap-5">
                {navSections.map((section) => (
                  <div key={section.title} className="flex flex-col gap-1">
                    <span className="text-[10px] font-extrabold text-[#737688] tracking-wider px-3 mb-1">
                      {section.title}
                    </span>
                    {section.items.map((item) => (
                      <SellerNavigationLink
                        key={item.href}
                        item={item}
                        isActive={pathname === item.href}
                        isSuspended={currentStatus === "SUSPENDED"}
                        onClick={() => setMobileMenuOpen(false)}
                        mobile
                      />
                    ))}
                  </div>
                ))}
              </nav>

              <div className="mt-auto border-t border-[#e2e8f0] pt-4 flex flex-col gap-2">
                <Link
                  href={ROUTES.HOME}
                  className="flex items-center gap-2 text-xs font-semibold text-[#737688] hover:text-[#0b1c30] px-3 py-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Về sàn mua sắm</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* 3. MAIN WORKSPACE */}
        <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6">
          {/* PAUSED SHOP BANNER */}
          {currentStatus === "PAUSED" && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <p className="text-xs font-medium text-amber-900">
                  <strong>Gian hàng đang Tạm Nghỉ Bán:</strong> Người mua không thể đặt đơn hàng mới. Bạn có thể mở bán lại bất kỳ lúc nào.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleStatus("ACTIVE")}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shrink-0 shadow-2xs"
              >
                Mở bán lại ngay
              </button>
            </div>
          )}

          {/* SUSPENDED SHOP BANNER */}
          {currentStatus === "SUSPENDED" && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 animate-in fade-in">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
              <p className="text-xs font-medium text-red-900">
                <strong>Gian hàng bị Đình Chỉ:</strong> Gian hàng đã bị tạm ngưng bởi Quản trị viên TechHub do vi phạm chính sách hoặc chờ đối soát tài chính. Mọi tính năng tạo đơn và đăng bán đều bị khóa.
              </p>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
