"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { formatCurrencyVND, parseCurrencyVND } from "@/lib/utils";

interface PriceRangeFilterProps {
  minPrice: string;
  maxPrice: string;
  onApply: (minPrice: string, maxPrice: string) => void;
  sliderMin?: number;
  sliderMax?: number;
  step?: number;
  submitLabel?: string;
}

export function PriceRangeFilter({
  minPrice,
  maxPrice,
  onApply,
  sliderMin = 0,
  sliderMax = 60000000,
  step = 500000,
  submitLabel = "Áp dụng khoảng giá",
}: PriceRangeFilterProps) {
  const [minInput, setMinInput] = useState(minPrice || String(sliderMin));
  const [maxInput, setMaxInput] = useState(maxPrice || String(sliderMax));

  useEffect(() => {
    setMinInput(minPrice || String(sliderMin));
    setMaxInput(maxPrice || String(sliderMax));
  }, [minPrice, maxPrice, sliderMin, sliderMax]);

  const minVal = Math.max(
    sliderMin,
    Math.min(Number(minInput) || sliderMin, sliderMax)
  );
  const maxVal = Math.min(
    sliderMax,
    Math.max(Number(maxInput) || sliderMax, minVal)
  );

  const minPercent = ((minVal - sliderMin) / (sliderMax - sliderMin)) * 100;
  const maxPercent = ((maxVal - sliderMin) / (sliderMax - sliderMin)) * 100;

  const handleSliderMin = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Math.min(Number(e.target.value), maxVal - step);
    setMinInput(String(Math.max(sliderMin, val)));
  };

  const handleSliderMax = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Math.max(Number(e.target.value), minVal + step);
    setMaxInput(String(Math.min(sliderMax, val)));
  };

  const handleApply = () => {
    const min = Number(minInput);
    const max = Number(maxInput);
    if (min < 0 || max < 0) {
      toast.error("Giá không được âm");
      return;
    }
    if (min > max) {
      toast.error("Giá tối thiểu không được lớn hơn giá tối đa");
      return;
    }

    onApply(
      minInput === String(sliderMin) ? "" : minInput,
      maxInput === String(sliderMax) ? "" : maxInput
    );
  };

  return (
    <div className="space-y-3">
      <h3 className="font-bold text-xs text-[#0b1c30] uppercase tracking-wider">
        Khoảng giá (VNĐ)
      </h3>

      {/* Interactive Dual Slider */}
      <div className="relative h-6 flex items-center px-1 my-1">
        <div className="relative w-full h-1.5 rounded-full bg-[#dce9ff]">
          <div
            className="absolute top-0 bottom-0 rounded-full bg-[#0045cc]"
            style={{
              left: `${minPercent}%`,
              width: `${Math.max(0, maxPercent - minPercent)}%`,
            }}
          />
        </div>

        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={step}
          value={minVal}
          onChange={handleSliderMin}
          className="range-slider-thumb absolute inset-x-0 w-full opacity-100 bg-transparent pointer-events-none appearance-none z-20 cursor-pointer"
          aria-label="Giá tối thiểu"
        />
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={step}
          value={maxVal}
          onChange={handleSliderMax}
          className="range-slider-thumb absolute inset-x-0 w-full opacity-100 bg-transparent pointer-events-none appearance-none z-20 cursor-pointer"
          aria-label="Giá tối đa"
        />
      </div>

      {/* Min/Max Input Boxes */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            inputMode="numeric"
            value={formatCurrencyVND(minInput, true)}
            onChange={(e) => {
              const num = parseCurrencyVND(e.target.value);
              setMinInput(num.toString());
            }}
            placeholder="Từ"
            className="w-full px-2.5 py-1.5 bg-[#eff4ff] rounded-lg text-xs font-semibold text-[#0b1c30] border border-[#dce9ff] focus:outline-none focus:border-[#0045cc]"
          />
        </div>
        <span className="text-[#737688] text-xs">-</span>
        <div className="relative flex-1">
          <input
            type="text"
            inputMode="numeric"
            value={formatCurrencyVND(maxInput, true)}
            onChange={(e) => {
              const num = parseCurrencyVND(e.target.value);
              setMaxInput(num.toString());
            }}
            placeholder="Đến"
            className="w-full px-2.5 py-1.5 bg-[#eff4ff] rounded-lg text-xs font-semibold text-[#0b1c30] border border-[#dce9ff] focus:outline-none focus:border-[#0045cc]"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleApply}
        className="w-full py-2 bg-[#0045cc] hover:bg-[#0d5bff] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm"
      >
        {submitLabel}
      </button>
    </div>
  );
}
