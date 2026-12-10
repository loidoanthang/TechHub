"use client";

import Link from "next/link";
import { ProductCard } from "@/components/shared";
import { useProductsQuery } from "@/features/products/hooks/useProductQueries";
import { mapProductSummaryToProduct } from "@/features/products/utils/productMapper";
import { ArrowRight, AlertCircle, RotateCw } from "lucide-react";

export function RecommendedProducts() {
  const { data: serverPage, isLoading, isError, refetch } = useProductsQuery({
    size: 8,
    sortBy: "newest",
  });

  const serverProducts = serverPage?.content?.map(mapProductSummaryToProduct) || [];
  const hasServerProducts = serverProducts.length > 0;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full pb-14 sm:pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between my-6 sm:mb-8 gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
            Gợi ý dành cho bạn
          </h2>
        </div>
        <Link
          href="/search"
          className="text-xs font-bold text-[#0045cc] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
        >
          Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {isLoading && !hasServerProducts ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-white border border-slate-100 p-2.5 sm:p-4 animate-pulse flex flex-col gap-3"
            >
              <div className="aspect-square rounded-lg bg-[#eff4ff]" />
              <div className="h-3 w-1/3 rounded bg-[#eff4ff]" />
              <div className="h-4 w-4/5 rounded bg-[#eff4ff]" />
              <div className="h-4 w-1/2 rounded bg-[#eff4ff] mt-auto" />
            </div>
          ))}
        </div>
      ) : isError && !hasServerProducts ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-[#434656]">
            <AlertCircle className="w-5 h-5 text-[#ba1a1a] shrink-0" />
            <span>Không thể tải danh sách sản phẩm gợi ý lúc này.</span>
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
      ) : !hasServerProducts ? (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center flex flex-col items-center gap-3">
          <p className="text-sm text-[#434656]">Hiện chưa có sản phẩm gợi ý nào.</p>
          <Link
            href="/products"
            className="text-xs font-bold text-[#0045cc] hover:underline inline-flex items-center gap-1"
          >
            Khám phá tất cả sản phẩm <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {serverProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Load More Button */}
      <div className="mt-12 flex justify-center">
        <Link
          href="/search"
          className="px-8 py-3 rounded-lg bg-[#eff4ff] hover:bg-[#dce9ff] text-[#0045cc] font-bold text-sm transition-colors shadow-sm inline-flex items-center gap-2"
        >
          <span>Khám phá thêm sản phẩm</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}
