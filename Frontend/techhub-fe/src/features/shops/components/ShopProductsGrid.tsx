"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Search, PackageX, Loader2, AlertCircle, X } from "lucide-react";
import { ProductCard } from "@/components/shared";
import { Pagination } from "@/components/shared/Pagination";
import { useShopProductsQuery } from "../hooks/useShopQueries";
import { mapProductSummaryToProduct } from "@/features/products/utils/productMapper";
import {
  shopSearchSchema,
  type ShopSearchFormValues,
} from "../schemas/shopSearchSchema";

interface ShopProductsGridProps {
  shopId: string;
  shopName: string;
}

type ShopSortOption = "newest" | "best_selling" | "price_asc" | "price_desc";

const PAGE_SIZE = 24;

const SORT_OPTIONS: { value: ShopSortOption; label: string }[] = [
  { value: "newest", label: "Mới nhất" },
  { value: "best_selling", label: "Bán chạy" },
  { value: "price_asc", label: "Giá: Thấp đến Cao" },
  { value: "price_desc", label: "Giá: Cao đến Thấp" },
];

export function ShopProductsGrid({ shopId, shopName }: ShopProductsGridProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [submittedKeyword, setSubmittedKeyword] = useState("");
  const [sortBy, setSortBy] = useState<ShopSortOption>("newest");
  const [page, setPage] = useState(0);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ShopSearchFormValues>({
    resolver: zodResolver(shopSearchSchema),
    defaultValues: { keyword: "" },
  });

  const keywordValue = watch("keyword");

  const { data: pageData, isLoading, isFetching, error, refetch } =
    useShopProductsQuery(shopId, shopName, {
      keyword: submittedKeyword || undefined,
      sortBy,
      page,
      size: PAGE_SIZE,
    });

  const products = (pageData?.content || []).map(mapProductSummaryToProduct);

  const onSearchSubmit = (values: ShopSearchFormValues) => {
    setSubmittedKeyword(values.keyword);
    setPage(0);
  };

  const handleClearSearch = () => {
    reset({ keyword: "" });
    setSubmittedKeyword("");
    setPage(0);
  };

  const handleSortChange = (nextSort: ShopSortOption) => {
    setSortBy(nextSort);
    setPage(0);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section ref={sectionRef} className="w-full flex flex-col gap-6 pt-2 scroll-mt-28">
      {/* Controls Bar: Search & Sort Tabs */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#c3c5d9]/30 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-4">
        {/* Search inside shop */}
        <form
          onSubmit={handleSubmit(onSearchSubmit)}
          noValidate
          className="flex flex-col gap-1.5 flex-1 max-w-md"
        >
          <div className="relative">
            <input
              type="text"
              {...register("keyword")}
              placeholder={`Tìm sản phẩm trong ${shopName}...`}
              className="w-full h-11 pl-10 pr-28 rounded-xl bg-[#eff4ff]/60 border border-[#c3c5d9]/30 text-xs text-[#0b1c30] placeholder:text-[#737688] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0045cc]/20 transition-all"
            />
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#737688]" />
            {keywordValue && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Xóa từ khóa"
                className="absolute right-16 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#737688] hover:text-[#0b1c30] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-lg bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Tìm
            </button>
          </div>
          {errors.keyword?.message && (
            <p className="text-[11px] text-[#ba1a1a] pl-1">{errors.keyword.message}</p>
          )}
        </form>

        {/* Sort Tabs */}
        <div className="flex flex-wrap items-center gap-2 sm:pt-1">
          <span className="text-xs font-semibold text-[#737688] hidden md:inline">
            Sắp xếp theo:
          </span>

          {SORT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSortChange(option.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                sortBy === option.value
                  ? "bg-[#0045cc] text-white shadow-sm"
                  : "bg-[#eff4ff]/60 text-[#434656] hover:bg-[#eff4ff] hover:text-[#0b1c30]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Products Grid / State */}
      {isLoading ? (
        <div className="w-full h-80 flex flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-[#c3c5d9]/25">
          <Loader2 className="w-8 h-8 animate-spin text-[#0045cc]" />
          <span className="text-xs text-[#737688]">Đang tải danh sách sản phẩm của Shop...</span>
        </div>
      ) : error ? (
        <div className="w-full bg-white rounded-2xl p-6 sm:p-12 text-center border border-red-100 flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center text-[#ba1a1a]">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h3 className="font-heading font-bold text-base text-[#0b1c30]">
            Không thể tải danh sách sản phẩm
          </h3>
          <p className="text-xs text-[#737688] max-w-sm">
            Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại sau.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-2 px-4 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="w-full bg-white rounded-2xl p-6 sm:p-12 text-center border border-[#c3c5d9]/25 flex flex-col items-center justify-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-[#eff4ff] flex items-center justify-center text-[#737688]">
            <PackageX className="w-8 h-8 text-[#737688]" />
          </div>
          <h3 className="font-heading font-bold text-base text-[#0b1c30]">
            Không tìm thấy sản phẩm nào
          </h3>
          <p className="text-xs text-[#737688] max-w-sm">
            {submittedKeyword
              ? `Không có sản phẩm nào khớp với từ khóa "${submittedKeyword}" trong cửa hàng này.`
              : "Cửa hàng hiện chưa đăng tải sản phẩm nào."}
          </p>
          {submittedKeyword && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="mt-2 px-4 py-2 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Xem tất cả sản phẩm của Shop
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} hideVendor />
            ))}
          </div>

          {pageData && pageData.totalPages > 1 && (
            <div className="rounded-2xl overflow-hidden border border-[#c3c5d9]/30 shadow-sm">
              <Pagination
                page={page}
                size={PAGE_SIZE}
                totalElements={pageData.totalElements}
                totalPages={pageData.totalPages}
                onPageChange={handlePageChange}
                isLoading={isFetching}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
