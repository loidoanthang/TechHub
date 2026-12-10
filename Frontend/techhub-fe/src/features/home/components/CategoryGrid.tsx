"use client";

import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Loader2,
  AlertCircle,
  RotateCw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCategoriesPageQuery } from "@/features/products/hooks/useProductQueries";
import type { CategorySummaryResponse } from "@/types/category";

export function CategoryGrid() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [loadedCategories, setLoadedCategories] = useState<
    CategorySummaryResponse[]
  >([]);
  const {
    data: categoriesPage,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useCategoriesPageQuery({
    page,
    size: 10,
  });
  const totalPages = categoriesPage?.totalPages ?? 1;

  useEffect(() => {
    const content = categoriesPage?.content;
    if (!content?.length) return;
    setLoadedCategories((prev) => {
      if (page === 0) return content;
      const existingIds = new Set(prev.map((c) => c.id));
      const nextItems = content.filter((c) => !existingIds.has(c.id));
      return nextItems.length > 0 ? [...prev, ...nextItems] : prev;
    });
  }, [categoriesPage, page]);

  const serverCategories = loadedCategories;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || isFetching || page + 1 >= totalPages) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 120) {
      setPage((p) => p + 1);
    }
  };

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  const hasServerData = serverCategories.length > 0;

  return (
    <section className="w-full bg-[#eff4ff] py-10 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-8 gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
              Danh mục sản phẩm
            </h2>
          </div>

          {/* Left / Right Carousel Controls */}
          <div className="hidden sm:flex items-center gap-2">
            <button
              onClick={() => scroll("left")}
              aria-label="Danh mục trước"
              className="w-10 h-10 rounded-lg bg-white text-[#0b1c30] hover:bg-[#dce9ff] transition-colors flex items-center justify-center shadow-sm cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => scroll("right")}
              aria-label="Danh mục tiếp theo"
              className="w-10 h-10 rounded-lg bg-white text-[#0b1c30] hover:bg-[#dce9ff] transition-colors flex items-center justify-center shadow-sm cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Carousel Row */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex gap-4 overflow-x-auto scroll-smooth pb-4 pt-1"
          style={{ scrollbarWidth: "none" }}
        >
          {isLoading && !hasServerData ? (
            <div className="w-full py-8 flex items-center justify-center gap-2 text-xs text-[#434656]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0045cc]" />
              <span>Đang tải danh mục...</span>
            </div>
          ) : isError && !hasServerData ? (
            <div className="w-full rounded-xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-xs text-[#434656]">
                <AlertCircle className="w-5 h-5 text-[#ba1a1a] shrink-0" />
                <span>Không thể tải danh mục sản phẩm lúc này.</span>
              </div>
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#eff4ff] text-[#0045cc] text-xs font-semibold hover:bg-[#dce9ff] transition-colors cursor-pointer shrink-0"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          ) : hasServerData ? (
            serverCategories.map((cat) => {
              return (
                <Link
                  key={cat.id}
                  href={cat.slug ? `/categories/${cat.slug}` : "/search"}
                  className="group relative flex-shrink-0 w-44 sm:w-48 bg-white rounded-2xl p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 border border-slate-200/80 hover:border-primary/40 flex flex-col justify-between overflow-hidden"
                >
                  {/* Subtle Brand Accent Bar - Only active on hover */}
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary to-blue-700 opacity-0 group-hover:opacity-100 group-hover:h-1 transition-all duration-200" />

                  {/* Main Category Info */}
                  <div className="pt-1">
                    <span className="text-[10px] font-mono font-semibold tracking-wider text-slate-400 group-hover:text-primary transition-colors uppercase">
                      Danh mục
                    </span>
                    <h3 className="font-bold text-sm text-[#0b1c30] group-hover:text-primary transition-colors line-clamp-2 mt-1 leading-snug">
                      {cat.name}
                    </h3>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="pt-3 mt-3 flex items-center justify-between border-t border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 group-hover:text-primary transition-colors">
                      Khám phá
                    </span>
                    <div className="w-6 h-6 rounded-full bg-slate-50 group-hover:bg-primary group-hover:text-white text-slate-400 flex items-center justify-center transition-colors">
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                  </div>
                </Link>
              );
            })
          ) : (
            <div className="w-full rounded-xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-4 text-xs text-[#434656]">
              <span>Hiện chưa có danh mục sản phẩm nào.</span>
              <Link
                href="/products"
                className="text-xs font-semibold text-[#0045cc] hover:underline shrink-0"
              >
                Xem tất cả sản phẩm
              </Link>
            </div>
          )}
          {isFetching && page > 0 && (
            <div className="flex-shrink-0 w-24 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#0045cc]" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
