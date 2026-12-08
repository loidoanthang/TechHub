"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  PackageX,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ProductCard } from "@/components/shared";
import { PriceRangeFilter } from "@/components/shared/PriceRangeFilter";
import {
  useCategoriesQuery,
  useCategoryAttributesQuery,
  useCategoryProductsQuery,
} from "@/features/products/hooks/useProductQueries";
import type { CategoryProductsParams } from "@/types/category";
import type { AxiosError } from "axios";

interface CategoryDiscoveryViewProps {
  slug: string;
}

const SORT_TABS: Array<{
  key: NonNullable<CategoryProductsParams["sortBy"]>;
  label: string;
}> = [
  { key: "newest", label: "Mới nhất" },
  { key: "best_selling", label: "Bán chạy" },
  { key: "price_asc", label: "Giá thấp" },
  { key: "price_desc", label: "Giá cao" },
];

export function CategoryDiscoveryView({ slug }: CategoryDiscoveryViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const brandName = searchParams.get("brandName") ?? "";
  const minPriceParam = searchParams.get("minPrice") ?? "";
  const maxPriceParam = searchParams.get("maxPrice") ?? "";
  const specs = searchParams.getAll("specs");
  const sortByParam = searchParams.get("sortBy");
  const sortBy: NonNullable<CategoryProductsParams["sortBy"]> =
    sortByParam === "price_asc" ||
    sortByParam === "price_desc" ||
    sortByParam === "best_selling"
      ? sortByParam
      : "newest";
  const page = Math.max(0, Number(searchParams.get("page") ?? "0") || 0);

  const parsedMinPrice =
    minPriceParam !== "" && !Number.isNaN(Number(minPriceParam))
      ? Number(minPriceParam)
      : undefined;
  const parsedMaxPrice =
    maxPriceParam !== "" && !Number.isNaN(Number(maxPriceParam))
      ? Number(maxPriceParam)
      : undefined;

  const queryParams: CategoryProductsParams = useMemo(
    () => ({
      brandName: brandName || undefined,
      minPrice: parsedMinPrice,
      maxPrice: parsedMaxPrice,
      specs: specs.length > 0 ? specs : undefined,
      sortBy,
      page,
      size: 20,
    }),
    [brandName, parsedMinPrice, parsedMaxPrice, specs, sortBy, page]
  );

  const {
    data: productsPage,
    isLoading,
    isError,
    error,
  } = useCategoryProductsQuery(slug, queryParams);

  const { data: categories = [] } = useCategoriesQuery({ page: 0, size: 10 });
  const matchedCategory = useMemo(
    () =>
      Array.isArray(categories)
        ? categories.find((c) => c.slug === slug)
        : undefined,
    [categories, slug]
  );
  const categoryId =
    matchedCategory?.id ?? productsPage?.content?.[0]?.categoryId ?? "";

  const { data: filterableAttributes = [] } = useCategoryAttributesQuery(
    categoryId,
    true
  );

  const updateUrlParams = (
    updater: (next: URLSearchParams) => void,
    resetPage = true
  ) => {
    const next = new URLSearchParams(searchParams.toString());
    updater(next);
    if (resetPage) {
      next.delete("page");
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleToggleSpec = (attrName: string, value: string) => {
    const token = `${attrName}:${value}`;
    updateUrlParams((next) => {
      const current = next.getAll("specs");
      next.delete("specs");
      if (current.includes(token)) {
        current
          .filter((item) => item !== token)
          .forEach((item) => next.append("specs", item));
      } else {
        [...current, token].forEach((item) => next.append("specs", item));
      }
    });
  };

  const handleResetFilters = () => {
    router.replace(pathname, { scroll: false });
  };

  const axiosError = error as AxiosError<{ message?: string }> | null;
  const statusCode = axiosError?.response?.status;
  const errorMessage = axiosError?.response?.data?.message ?? "";
  const isNotFound = isError && statusCode === 404;
  const isInactive =
    isError &&
    statusCode === 400 &&
    errorMessage.toLowerCase().includes("inactive");

  const products = productsPage?.content ?? [];
  const totalPages = productsPage?.totalPages ?? 1;
  const totalElements = productsPage?.totalElements ?? 0;
  const categoryTitle =
    matchedCategory?.name ??
    products[0]?.categoryName ??
    slug.replace(/-/g, " ");

  if (isNotFound || isInactive) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {isNotFound
              ? "Không tìm thấy danh mục"
              : "Danh mục hiện đang tạm ngưng hoạt động"}
          </h1>
          <p className="text-sm text-slate-500 mt-2">
            {isNotFound
              ? "Danh mục bạn đang tìm kiếm không tồn tại hoặc đã bị xóa."
              : "Danh mục này hiện tạm ngưng hiển thị. Vui lòng khám phá các danh mục khác."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="px-4 py-2 rounded-lg bg-[#0045cc] text-white text-sm font-medium hover:bg-[#0039a8] transition-colors"
            >
              Về trang chủ
            </Link>
            <Link
              href="/search"
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              Tìm kiếm sản phẩm
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const filterSidebarContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#0045cc]" />
          <span>Bộ lọc sản phẩm</span>
        </h2>
        <button
          type="button"
          onClick={handleResetFilters}
          className="text-xs text-[#0045cc] hover:underline flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Đặt lại
        </button>
      </div>
    {filterableAttributes.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-5">
          {filterableAttributes.map((attr) => {
            const options = attr.options ?? [];

            if (options.length === 0) return null;

            return (
              <div key={attr.id}>
                <h3 className="text-xs font-semibold text-slate-800 mb-2">
                  {attr.name}
                </h3>
                <div className="space-y-1.5">
                  {options.map((option) => {
                    const token = `${attr.name}:${option}`;
                    const checked = specs.includes(token);
                    return (
                      <label
                        key={option}
                        className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer hover:text-slate-900"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleSpec(attr.name, option)}
                          className="rounded border-slate-300 text-[#0045cc] focus:ring-[#0045cc]"
                        />
                        <span>{option}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div>
        <PriceRangeFilter
          minPrice={minPriceParam}
          maxPrice={maxPriceParam}
          submitLabel="Lọc"
          onApply={(min, max) => {
            updateUrlParams((next) => {
              if (min) next.set("minPrice", min);
              else next.delete("minPrice");
              if (max) next.set("maxPrice", max);
              else next.delete("maxPrice");
            });
            setMobileFilterOpen(false);
          }}
        />
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full py-6 space-y-6">
      <div className="space-y-4">
        <nav className="flex items-center gap-1.5 text-xs text-[#737688]">
          <Link href="/" className="hover:text-[#0045cc] transition-colors">
            Trang chủ
          </Link>
          <span className="text-[#c3c5d9]">/</span>
          <span className="text-[#0b1c30] font-semibold">{categoryTitle}</span>
        </nav>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-[#dce9ff]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
              {categoryTitle}
            </h1>
            <p className="text-xs text-[#434656] mt-1">
              Tìm thấy{" "}
              <strong className="text-[#0b1c30]">{totalElements}</strong> sản
              phẩm chính hãng
            </p>
            {matchedCategory?.description && (
              <p className="text-xs text-[#737688] mt-0.5">
                {matchedCategory.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#dce9ff] text-xs font-medium text-[#0b1c30]"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Bộ lọc</span>
            </button>

            <div className="flex flex-wrap sm:inline-flex p-1 bg-white rounded-xl text-xs font-medium border border-[#dce9ff] shadow-2xs">
              {SORT_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() =>
                    updateUrlParams((next) => next.set("sortBy", tab.key))
                  }
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    sortBy === tab.key
                      ? "bg-[#0045cc] text-white"
                      : "text-[#434656] hover:text-[#0b1c30]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="bg-white rounded-2xl border border-[#dce9ff] p-5 sticky top-[132px]">
            {filterSidebarContent}
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0">

          {/* Active Filter Chips */}
          {(brandName || minPriceParam || maxPriceParam || specs.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {brandName && (
                <button
                  type="button"
                  onClick={() =>
                    updateUrlParams((next) => next.delete("brandName"))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eff4ff] text-[#0045cc] text-xs font-medium hover:bg-[#dce9ff] transition-colors cursor-pointer"
                >
                  <span>Hãng: {brandName}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {(minPriceParam || maxPriceParam) && (
                <button
                  type="button"
                  onClick={() =>
                    updateUrlParams((next) => {
                      next.delete("minPrice");
                      next.delete("maxPrice");
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eff4ff] text-[#0045cc] text-xs font-medium hover:bg-[#dce9ff] transition-colors cursor-pointer"
                >
                  <span>
                    Giá:{" "}
                    {minPriceParam
                      ? `${Number(minPriceParam).toLocaleString("vi-VN")}đ`
                      : "0đ"}{" "}
                    –{" "}
                    {maxPriceParam
                      ? `${Number(maxPriceParam).toLocaleString("vi-VN")}đ`
                      : "∞"}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {specs.map((token) => {
                const [attrName, ...rest] = token.split(":");
                const val = rest.join(":");
                return (
                  <button
                    key={token}
                    type="button"
                    onClick={() => handleToggleSpec(attrName, val)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eff4ff] text-[#0045cc] text-xs font-medium hover:bg-[#dce9ff] transition-colors cursor-pointer"
                  >
                    <span>{token}</span>
                    <X className="w-3 h-3" />
                  </button>
                );
              })}
            </div>
          )}

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#0045cc]" />
              <span>Đang tải sản phẩm...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 px-6 text-center">
              <PackageX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-800">
                Không có sản phẩm phù hợp
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Thử thay đổi bộ lọc hoặc đặt lại để xem tất cả sản phẩm trong
                danh mục.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={{
                      ...product,
                      title: product.name,
                      imageUrl: product.coverImageUrl ?? "",
                      vendorName: product.shopName,
                      rating: 0,
                      reviewsCount: 0,
                    }}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() =>
                      updateUrlParams(
                        (next) => next.set("page", String(page - 1)),
                        false
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-slate-600 px-3">
                    Trang {page + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() =>
                      updateUrlParams(
                        (next) => next.set("page", String(page + 1)),
                        false
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative ml-auto w-80 max-w-full bg-white h-full p-5 overflow-y-auto shadow-xl">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
            {filterSidebarContent}
          </div>
        </div>
      )}
    </div>
  );
}
