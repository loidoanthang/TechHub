"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Zap, Heart, ShoppingCart } from "lucide-react";
import { MOCK_FLASH_DEALS } from "@/mocks";
import { toast } from "@/lib/toast";

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN").format(amount) + "₫";

export function FlashDeals() {
  const [secondsLeft, setSecondsLeft] = useState(4 * 3600 + 28 * 60 + 15);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 4 * 3600 + 28 * 60 + 15));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  const toggleWishlist = (id: string, title: string) => {
    setSavedIds((prev) => {
      const next = !prev[id];
      if (next) {
        toast.success(`Đã lưu "${title}" vào danh sách yêu thích`);
      } else {
        toast.info(`Đã bỏ lưu "${title}"`);
      }
      return { ...prev, [id]: next };
    });
  };

  const handleClaimDeal = (title: string) => {
    toast.info(`Flash Deal cho "${title}" sẽ khả dụng ngay khi mở bán đợt tiếp theo.`);
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 w-full py-12 sm:py-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 sm:mb-8 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#a90900]/10 text-[#a90900] flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 fill-current" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight font-[family-name:var(--font-heading)]">
              Flash Deals
            </h2>
            <p className="text-xs text-[#434656]">
              Ưu đãi phần cứng số lượng giới hạn, làm mới theo khung giờ
            </p>
          </div>
        </div>

        {/* Countdown Timer */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#434656] uppercase tracking-wider">
            Kết thúc sau
          </span>
          <div className="flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
            <span className="px-2 py-1 rounded bg-[#0b1c30] text-white">{hours}</span>
            <span className="text-[#0b1c30]">:</span>
            <span className="px-2 py-1 rounded bg-[#0b1c30] text-white">{minutes}</span>
            <span className="text-[#0b1c30]">:</span>
            <span className="px-2 py-1 rounded bg-[#0b1c30] text-white">{seconds}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {MOCK_FLASH_DEALS.map((deal) => {
          const progressPercent = Math.min(
            100,
            Math.round((deal.soldCount / deal.totalStock) * 100)
          );
          const remaining = Math.max(0, deal.totalStock - deal.soldCount);
          const isSaved = Boolean(savedIds[deal.id]);

          return (
            <div
              key={deal.id}
              className="bg-white rounded-xl shadow-xs p-4 flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-200 group relative border border-slate-100 hover:border-slate-200"
            >
              <button
                type="button"
                onClick={() => toggleWishlist(deal.id, deal.title)}
                aria-label={isSaved ? "Bỏ lưu khỏi yêu thích" : "Lưu vào yêu thích"}
                className={`absolute top-6 right-6 z-20 p-1.5 rounded-full bg-white/90 backdrop-blur-sm border border-slate-100 transition-colors cursor-pointer ${
                  isSaved
                    ? "text-[#a90900]"
                    : "text-[#434656] hover:text-[#a90900]"
                }`}
              >
                <Heart className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />
              </button>

              <div>
                <div className="relative w-full aspect-square rounded-lg bg-slate-50/70 border border-slate-100 overflow-hidden mb-3 p-3 flex items-center justify-center">
                  <Image
                    src={deal.imageUrl}
                    alt={deal.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                    unoptimized
                  />
                  <span className="absolute top-2 left-2 bg-[#a90900] text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full z-10 tabular-nums">
                    -{deal.discountPercentage}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-[#434656] mb-1">
                  <span className="font-semibold truncate">{deal.vendorName}</span>
                </div>

                <h3 className="text-sm font-semibold text-[#0b1c30] line-clamp-2 group-hover:text-[#0045cc] transition-colors mb-3 leading-snug">
                  {deal.title}
                </h3>

                <div className="flex flex-wrap items-baseline gap-2 font-mono mb-4 tabular-nums">
                  <span className="text-base sm:text-lg font-bold text-[#0b1c30]">
                    {formatVnd(deal.price)}
                  </span>
                  <span className="text-xs text-[#737688] line-through">
                    {formatVnd(deal.originalPrice)}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-[#dce9ff] h-2 rounded-full overflow-hidden mb-1.5">
                  <div
                    className="bg-[#0045cc] h-full rounded-full transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#434656] font-mono mb-4 tabular-nums">
                  <span>Đã bán: {deal.soldCount}</span>
                  <span>Còn lại: {remaining}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleClaimDeal(deal.title)}
                disabled={remaining === 0}
                className="w-full py-2.5 rounded-lg bg-[#eff4ff] hover:bg-[#0045cc] text-[#0045cc] hover:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{remaining === 0 ? "Đã hết suất" : "Săn Deal ngay"}</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
