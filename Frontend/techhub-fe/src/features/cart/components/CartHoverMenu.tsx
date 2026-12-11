"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Loader2, ShoppingBag } from "lucide-react";
import { ProductThumbnail } from "@/components/shared/ProductThumbnail";
import { ROUTES } from "@/lib/constants";
import { formatCurrencyVND } from "@/lib/utils";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useCart } from "../context/CartContext";
import { useRecentCartQuery } from "../hooks/useCartQueries";

export function CartHoverMenu() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { totalCount } = useCart();
  const { data, isLoading } = useRecentCartQuery();

  const [isOpen, setIsOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const openMenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(true);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setIsOpen(false), 150);
  };

  const handleNavigateToCart = () => {
    setIsOpen(false);
    router.push(ROUTES.CART);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
    }
  };

  const hasItems = (data?.totalItemTypes ?? 0) > 0;

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
      onFocus={openMenu}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        onClick={handleNavigateToCart}
        className="relative p-2 rounded-lg hover:bg-[#dce9ff] transition-colors text-[#434656] hover:text-[#0b1c30] min-w-[36px] min-h-[36px] flex items-center justify-center"
        aria-label="Giỏ hàng"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <ShoppingBag className="w-5 h-5" />
        {totalCount > 0 && (
          <span className="absolute top-0.5 right-0.5 bg-[#0045cc] text-white text-[9px] font-bold rounded-full h-3.5 min-w-[14px] px-0.5 flex items-center justify-center shadow-xs">
            {totalCount > 99 ? "99+" : totalCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full pt-2 z-50">
          <div
            role="menu"
            aria-label="Sản phẩm mới thêm vào giỏ"
            className="w-[330px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-[#eff4ff] shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#eff4ff] flex items-center justify-between">
              <span className="text-sm font-bold text-[#0b1c30] font-[family-name:var(--font-heading)]">
                Sản phẩm mới thêm
              </span>
              <span className="text-[11px] font-semibold text-[#737688]">
                {data?.totalItemTypes ?? totalCount} sản phẩm
              </span>
            </div>

            {isLoading ? (
              <div className="h-32 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-[#0045cc] animate-spin" />
              </div>
            ) : !isAuthenticated ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs text-[#737688]">
                  Đăng nhập để xem sản phẩm mới thêm trong giỏ hàng.
                </p>
                <Link
                  href={ROUTES.LOGIN}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0045cc] hover:underline"
                >
                  Đăng nhập
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ) : !hasItems ? (
              <div className="px-4 py-8 text-center flex flex-col items-center gap-2">
                <ShoppingBag className="w-8 h-8 text-[#737688] stroke-1" />
                <p className="text-xs text-[#737688]">Giỏ hàng của bạn đang trống.</p>
              </div>
            ) : (
              <div className="max-h-[320px] overflow-y-auto divide-y divide-[#f1f4ff]">
                {data?.items.map((item) => (
                  <Link
                    key={item.id}
                    href={`${ROUTES.PRODUCTS}/${item.productSlug || item.productId}`}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-[#f8faff] transition-colors"
                  >
                    <ProductThumbnail
                      src={item.imageUrl}
                      alt={item.productName}
                      sizeClassName="w-12 h-12"
                      imageClassName="object-contain p-1"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-[#0b1c30] line-clamp-2 leading-snug">
                        {item.productName}
                      </p>
                      {item.variantName && (
                        <p className="text-[11px] text-[#737688] mt-0.5 line-clamp-1">
                          {item.variantName}
                        </p>
                      )}
                      <div className="flex items-center justify-between mt-1 gap-2">
                        <span className="text-xs font-bold text-[#0045cc] font-mono">
                          {formatCurrencyVND(item.price)}
                        </span>
                        <span className="text-[11px] text-[#737688]">
                          x{item.quantity}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {isAuthenticated && (
              <div className="border-t border-[#eff4ff] p-3 flex items-center justify-between gap-2">
                {(data?.remainingCount ?? 0) > 0 ? (
                  <span className="text-[11px] font-medium text-[#737688] truncate">
                    {data?.remainingCount} Thêm Hàng Vào Giỏ
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={handleNavigateToCart}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  <span>Xem Giỏ Hàng</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
