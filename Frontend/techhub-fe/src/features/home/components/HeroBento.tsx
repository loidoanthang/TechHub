"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useTopSellingProductsQuery } from "@/features/products/hooks/useProductQueries";

interface HeroSpotlightItem {
  id: string;
  slug: string;
  name: string;
  coverImageUrl: string;
  price: number;
}

const formatVnd = (price: number) =>
  new Intl.NumberFormat("vi-VN").format(price) + "₫";

export function HeroBento() {
  const { data: topSelling, isLoading } = useTopSellingProductsQuery(8);

  const items: HeroSpotlightItem[] = (topSelling ?? [])
    .slice(0, 3)
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      coverImageUrl: p.coverImageUrl,
      price: p.price,
    }));

  const leadItem = items[0];
  const stackedItems = items.slice(1, 3);
  const hasNoItems = !isLoading && items.length === 0;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full pt-4 sm:pt-6 pb-8 sm:pb-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Main Brand Hero Card */}
        <div
          className={`${
            hasNoItems ? "lg:col-span-12" : "lg:col-span-6"
          } rounded-2xl relative overflow-hidden flex flex-col justify-between p-6 sm:p-8 lg:p-10 shadow-md min-h-[260px] sm:min-h-[360px] text-[#eaf1ff] bg-[#213145]`}
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(11,28,48,0.92) 0%, rgba(11,28,48,0.7) 50%, rgba(11,28,48,0.4) 100%), url('/images/hero-gear.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="max-w-md z-10 my-auto">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight leading-tight mb-2 sm:mb-3 font-[family-name:var(--font-heading)]">
              Nâng tầm góc máy
              <br className="hidden sm:inline" /> công nghệ
            </h1>
            <p className="text-xs sm:text-sm text-[#dce9ff] leading-relaxed max-w-sm mb-5 sm:mb-8">
              Trang bị phần cứng hiệu năng cao, linh kiện chính hãng và gear
              chuẩn kỹ thuật cho mọi nhu cầu.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#eff4ff] text-[#0b1c30] text-xs sm:text-sm font-bold px-5 sm:px-6 py-2.5 rounded-lg shadow-sm transition-colors"
              >
                <span>Khám phá ngay</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/search?sortBy=best_selling"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#dce9ff] hover:text-white px-2 py-2 transition-colors"
              >
                <span>Bán chạy nhất</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Center Tall Spotlight */}
        {isLoading ? (
          <div className="hidden sm:block lg:col-span-3 rounded-2xl bg-slate-200 animate-pulse min-h-[300px] sm:min-h-[360px]" />
        ) : leadItem ? (
          <Link
            href={`/products/${leadItem.slug || leadItem.id}`}
            className="hidden sm:flex lg:col-span-3 rounded-2xl relative overflow-hidden flex-col justify-between p-6 shadow-md group min-h-[300px] sm:min-h-[360px] bg-[#213145]"
          >
            {leadItem.coverImageUrl && (
              <Image
                src={leadItem.coverImageUrl}
                alt={leadItem.name}
                fill
                sizes="(max-width: 1024px) 50vw, 25vw"
                className="object-cover group-hover:scale-105 transition-transform duration-500"
                unoptimized
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b1c30]/95 via-[#0b1c30]/45 to-[#0b1c30]/30" />

            <div className="relative z-10 mt-auto">
              <h2 className="text-base lg:text-lg font-bold text-white tracking-tight line-clamp-2 mb-3 font-[family-name:var(--font-heading)]">
                {leadItem.name}
              </h2>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15">
                <span className="text-base font-bold text-white font-mono tabular-nums">
                  {formatVnd(leadItem.price)}
                </span>
                <span className="w-9 h-9 rounded-full bg-white/20 group-hover:bg-[#0045cc] text-white flex items-center justify-center transition-colors shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </Link>
        ) : null}

        {/* Right Stacked 2 Spotlights */}
        {isLoading ? (
          <div className="lg:col-span-3 flex flex-col gap-4 sm:gap-6">
            <div className="flex-1 rounded-2xl bg-slate-200 animate-pulse min-h-[170px]" />
            <div className="flex-1 rounded-2xl bg-slate-200 animate-pulse min-h-[170px]" />
          </div>
        ) : stackedItems.length > 0 ? (
          <div className="lg:col-span-3 flex flex-col gap-4 sm:gap-6">
            {stackedItems.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.slug || item.id}`}
                className="flex-1 rounded-2xl relative overflow-hidden flex flex-col justify-end p-5 shadow-md group min-h-[170px] bg-[#213145]"
              >
                {item.coverImageUrl && (
                  <Image
                    src={item.coverImageUrl}
                    alt={item.name}
                    fill
                    sizes="(max-width: 1024px) 100vw, 25vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                    unoptimized
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b1c30]/95 via-[#0b1c30]/50 to-transparent" />
                <div className="relative z-10">
                  <h3 className="text-sm font-bold text-white line-clamp-2 mb-1.5 font-[family-name:var(--font-heading)]">
                    {item.name}
                  </h3>
                  <div className="flex items-center justify-between text-xs text-[#dce9ff]">
                    <span className="font-mono font-bold tabular-nums">
                      {formatVnd(item.price)}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
