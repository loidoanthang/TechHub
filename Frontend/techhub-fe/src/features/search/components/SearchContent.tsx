"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
  SlidersHorizontal,
  Loader2,
  PackageSearch,
  Search,
  AlertCircle,
} from "lucide-react";
import { ProductCard } from "@/components/shared";
import { SearchFilterSidebar, type FilterState } from "./SearchFilterSidebar";
import {
  useProductsQuery,
  useCategoriesQuery,
} from "@/features/products/hooks/useProductQueries";
import { mapProductSummaryToProduct } from "@/features/products/utils/productMapper";
import { isValidUuid as isUuid } from "@/lib/utils";

export function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const queryParam = searchParams.get("q") || searchParams.get("keyword") || "";
  const categoryParam =
    searchParams.get("categoryId") || searchParams.get("category") || "";

  const [filters, setFilters] = useState<FilterState>({
    categoryId: categoryParam,
    subcategoryId: "",
    minPrice: searchParams.get("minPrice") || "",
    maxPrice: searchParams.get("maxPrice") || "",
    selectedBrands: [],
    attributes: {},
  });

  const [keyword, setKeyword] = useState(queryParam);
  const [searchInput, setSearchInput] = useState(queryParam);
  const initialSortParam = searchParams.get("sortBy");
  const [sortBy, setSortBy] = useState(() =>
    initialSortParam === "best_selling" ||
    initialSortParam === "price-asc" ||
    initialSortParam === "price-desc"
      ? initialSortParam
      : "newest"
  );
  const [currentPage, setCurrentPage] = useState(0);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Fetch categories to resolve category names/slugs to UUID
  const { data: serverCategories = [] } = useCategoriesQuery();

  // Sync keyword & searchInput when queryParam changes
  useEffect(() => {
    setKeyword(queryParam);
    setSearchInput(queryParam);
    setCurrentPage(0);
  }, [queryParam]);

  // Sync categoryId when categoryParam changes
  useEffect(() => {
    if (categoryParam) {
      setFilters((prev) => ({ ...prev, categoryId: categoryParam }));
      setCurrentPage(0);
    }
  }, [categoryParam]);

  // Resolve category UUID safely
  const resolvedCategoryId = useMemo(() => {
    if (!filters.categoryId) return undefined;
    if (isUuid(filters.categoryId)) return filters.categoryId;

    const matched = serverCategories.find(
      (c) =>
        c.id === filters.categoryId ||
        c.name.toLowerCase() === filters.categoryId.toLowerCase() ||
        (c as unknown as { slug?: string }).slug === filters.categoryId
    );
    return matched ? matched.id : undefined;
  }, [filters.categoryId, serverCategories]);

  // Map frontend sort to Backend whitelisted sortBy
  const backendSortBy = useMemo(() => {
    switch (sortBy) {
      case "best_selling":
        return "best_selling";
      case "price-asc":
        return "price_asc";
      case "price-desc":
        return "price_desc";
      case "newest":
      default:
        return "newest";
    }
  }, [sortBy]);

  // TanStack Query calling Backend GET /api/products
  const {
    data: serverPage,
    isLoading,
    isError,
    refetch,
  } = useProductsQuery({
    keyword: keyword.trim() || undefined,
    categoryId: resolvedCategoryId,
    brandName: filters.selectedBrands[0] || undefined,
    minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
    maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
    sortBy: backendSortBy,
    page: currentPage,
    size: 12,
  });

  const serverProducts =
    serverPage?.content?.map(mapProductSummaryToProduct) || [];
  const totalElements = serverPage?.totalElements ?? 0;
  const totalPages = serverPage?.totalPages ?? 1;

  // Selected Category Name for Badge
  const selectedCategoryName = useMemo(() => {
    if (!filters.categoryId) return null;
    const cat = serverCategories.find(
      (c) => c.id === filters.categoryId || c.id === resolvedCategoryId
    );
    return cat ? cat.name : "Danh mục đã chọn";
  }, [filters.categoryId, resolvedCategoryId, serverCategories]);

  // Handle in-page search submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    setKeyword(trimmed);
    setCurrentPage(0);
    if (trimmed) {
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  };

  const handleClearKeyword = () => {
    setSearchInput("");
    setKeyword("");
    setCurrentPage(0);
    router.push("/search");
  };

  const handleResetFilters = () => {
    setFilters({
      categoryId: "",
      subcategoryId: "",
      minPrice: "",
      maxPrice: "",
      selectedBrands: [],
      attributes: {},
    });
    setKeyword("");
    setSearchInput("");
    setSortBy("newest");
    setCurrentPage(0);
    router.push("/search");
  };

  const removeBrand = (brandName: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedBrands: prev.selectedBrands.filter((b) => b !== brandName),
    }));
    setCurrentPage(0);
  };

  const removeCategory = () => {
    setFilters((prev) => ({ ...prev, categoryId: "" }));
    setCurrentPage(0);
  };

  const removePrice = () => {
    setFilters((prev) => ({ ...prev, minPrice: "", maxPrice: "" }));
    setCurrentPage(0);
  };

  const hasActiveFilters = Boolean(
    keyword ||
      filters.categoryId ||
      filters.selectedBrands.length > 0 ||
      filters.minPrice ||
      filters.maxPrice
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full py-6 space-y-6">
      {/* 1. Header Overview & Clean Breadcrumb */}
      <div className="space-y-4">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-xs text-[#737688]">
          <Link href="/" className="hover:text-[#0045cc] transition-colors">
            Trang chủ
          </Link>
          <span className="text-[#c3c5d9]">/</span>
          <span className="text-[#0b1c30] font-semibold">Tìm kiếm</span>
        </nav>

        {/* Title & Filter Bar Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-[#dce9ff]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
              {keyword ? (
                <>
                  Kết quả cho <span className="text-[#0045cc]">&quot;{keyword}&quot;</span>
                </>
              ) : selectedCategoryName ? (
                <>
                  Danh mục <span className="text-[#0045cc]">{selectedCategoryName}</span>
                </>
              ) : (
                "Tất cả sản phẩm công nghệ"
              )}
            </h1>
            <p className="text-xs text-[#434656] mt-1">
              {isLoading ? (
                "Đang tải sản phẩm..."
              ) : (
                <>
                  Tìm thấy <strong className="text-[#0b1c30]">{totalElements}</strong> sản phẩm chính hãng
                </>
              )}
            </p>
          </div>

          {/* Quick Sort Tabs & Mobile Filter Trigger */}
          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {/* Mobile Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
              className="lg:hidden flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#434656] border border-[#dce9ff] rounded-xl text-xs font-semibold cursor-pointer shadow-2xs hover:bg-[#eff4ff]"
              aria-label="Mở bộ lọc"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0045cc]" />
              <span>Bộ lọc</span>
            </button>

            {/* Sort Tab Pills */}
            <div className="flex flex-wrap sm:inline-flex p-1 bg-white rounded-xl text-xs font-medium border border-[#dce9ff] shadow-2xs max-w-full">
              {[
                { key: "newest", label: "Mới nhất" },
                { key: "best_selling", label: "Bán chạy" },
                { key: "price-asc", label: "Giá thấp" },
                { key: "price-desc", label: "Giá cao" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setSortBy(tab.key);
                    setCurrentPage(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    sortBy === tab.key
                      ? "bg-[#0045cc] text-white font-bold shadow-xs"
                      : "text-[#434656] hover:text-[#0045cc] hover:bg-[#eff4ff]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* LEFT SIDEBAR: Comprehensive Filters (w-72) */}
        <div
          className={`w-full lg:w-72 shrink-0 ${
            mobileFilterOpen ? "block" : "hidden lg:block"
          }`}
        >
          <SearchFilterSidebar
            filters={filters}
            onFilterChange={(next) => {
              setFilters(next);
              setCurrentPage(0);
            }}
            onReset={handleResetFilters}
          />
        </div>

        {/* RIGHT SIDE: Product Grid */}
        <div className="flex-1 w-full space-y-6">
          {isLoading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-[#0045cc]" />
              <span className="text-xs font-medium">
                Đang tìm kiếm sản phẩm từ hệ thống...
              </span>
            </div>
          ) : isError ? (
            <div className="bg-white rounded-2xl border border-red-100 p-12 text-center flex flex-col items-center justify-center gap-3 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-base text-[#0b1c30]">
                Không thể tải sản phẩm lúc này
              </h3>
              <p className="text-xs text-[#737688] max-w-sm">
                Đã xảy ra lỗi khi kết nối với máy chủ. Vui lòng thử lại.
              </p>
              <button
                onClick={() => refetch()}
                className="mt-2 px-4 py-2 bg-[#0045cc] text-white text-xs font-bold rounded-lg hover:bg-[#0d5bff] transition-colors cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : serverProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-16 text-center flex flex-col items-center justify-center gap-3 shadow-sm">
              <div className="w-14 h-14 rounded-full bg-[#eff4ff] text-[#0045cc] flex items-center justify-center">
                <PackageSearch className="w-7 h-7" />
              </div>
              <h3 className="font-bold text-base text-[#0b1c30]">
                Không tìm thấy sản phẩm phù hợp
              </h3>
              <p className="text-xs text-[#737688] max-w-sm">
                {keyword
                  ? `Không có sản phẩm nào khớp với từ khóa "${keyword}". Hãy thử tìm với từ khóa khác.`
                  : "Không có sản phẩm nào trong tiêu chí lọc này. Hãy thử nới lỏng bộ lọc."}
              </p>
              <button
                onClick={handleResetFilters}
                className="mt-2 px-5 py-2.5 bg-[#0045cc] text-white text-xs font-bold rounded-xl hover:bg-[#0d5bff] transition-colors shadow-sm cursor-pointer"
              >
                Xem tất cả sản phẩm
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {serverProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pt-8 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <button
                disabled={currentPage === 0}
                onClick={() => {
                  setCurrentPage((p) => Math.max(0, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                aria-label="Trang trước"
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center transition-colors shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i)
                .filter(
                  (pageIdx) =>
                    pageIdx === 0 ||
                    pageIdx === totalPages - 1 ||
                    Math.abs(pageIdx - currentPage) <= 1
                )
                .reduce<(number | "ellipsis")[]>((acc, pageIdx, idx, arr) => {
                  if (idx > 0 && pageIdx - arr[idx - 1] > 1) {
                    acc.push("ellipsis");
                  }
                  acc.push(pageIdx);
                  return acc;
                }, [])
                .map((item, idx) =>
                  item === "ellipsis" ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="w-7 h-9 flex items-center justify-center text-xs text-slate-400 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      onClick={() => {
                        setCurrentPage(item);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={`w-9 h-9 rounded-lg text-xs font-bold shadow-sm flex items-center justify-center cursor-pointer transition-colors ${
                        currentPage === item
                          ? "bg-[#0045cc] text-white"
                          : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {item + 1}
                    </button>
                  )
                )}
              <button
                disabled={currentPage >= totalPages - 1}
                onClick={() => {
                  setCurrentPage((p) => Math.min(totalPages - 1, p + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                aria-label="Trang sau"
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center transition-colors shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
