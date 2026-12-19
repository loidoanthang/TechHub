"use client";

import React from "react";
import { Line, LineChart, XAxis, YAxis, CartesianGrid } from "recharts";
import { BarChart3 } from "lucide-react";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { DashboardPeriod } from "@/types/sellerDashboard";

export interface SalesDataPoint {
  timeLabel: string;
  revenue: number;
  order: number;
}

interface DashboardSalesOvertimeChartProps {
  timeline?: SalesDataPoint[];
  totalRevenue?: number;
  totalOrders?: number;
  period?: DashboardPeriod;
  isLoading?: boolean;
}

const chartConfig = {
  revenue: {
    label: "Doanh thu (₫)",
    color: "#0045cc", // TechHub Primary Blue
  },
  order: {
    label: "Số đơn hàng",
    color: "#06b6d4", // Cyan Accent for clear distinction
  },
} satisfies ChartConfig;

export function DashboardSalesOvertimeChart({
  timeline,
  isLoading,
}: DashboardSalesOvertimeChartProps) {
  const data = React.useMemo(() => {
    if (!Array.isArray(timeline) || timeline.length === 0) {
      return [];
    }
    return timeline;
  }, [timeline]);

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#e2e8f0] shadow-2xs flex flex-col justify-between h-full">
      {/* Chart Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div>
          <h3 className="font-heading text-base font-bold text-[#0b1c30]">
            Biểu Đồ Doanh Thu &amp; Đơn Hàng
          </h3>
        </div>

        {/* Legend pills & options */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0045cc]" />
              Doanh thu
            </span>
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-[#06b6d4]" />
              Đơn hàng
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="my-4 w-full h-[250px]">
        {isLoading ? (
          <div className="w-full h-full flex items-center justify-center bg-slate-50/50 rounded-2xl animate-pulse">
            <span className="text-xs text-slate-400 font-medium">Đang vẽ biểu đồ...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 px-4 text-center">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Chưa có dữ liệu chuỗi thời gian
            </p>
            <p className="text-[11px] text-slate-400 max-w-xs">
              Dữ liệu doanh thu và đơn hàng chi tiết theo từng mốc thời gian hiện chưa khả dụng cho kỳ đã chọn.
            </p>
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="h-full w-full">
            <LineChart
              data={data}
              margin={{ top: 20, right: 16, left: -16, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#f1f5f9"
              />
              <XAxis
                dataKey="timeLabel"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                fontSize={11}
                stroke="#94a3b8"
              />
              <YAxis
                yAxisId="left"
                tickLine={false}
                axisLine={false}
                fontSize={10}
                stroke="#94a3b8"
                domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax * 1.15))]}
                tickFormatter={(val: number) =>
                  val >= 1000000 ? `${(val / 1000000).toFixed(0)}M` : `${val}`
                }
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax * 1.15))]}
                hide
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(val: unknown) => `${val}`}
                  />
                }
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="revenue"
                stroke="var(--color-revenue)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "#0045cc" }}
                activeDot={{ r: 6, fill: "#0045cc" }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="order"
                stroke="var(--color-order)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "#06b6d4" }}
                activeDot={{ r: 6, fill: "#06b6d4" }}
              />
            </LineChart>
          </ChartContainer>
        )}
      </div>

      {/* Footer summary info */}
      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#737688]">
        <span>Chỉ số tính trên các đơn thanh toán thành công</span>
        <span className="text-[#434656] font-medium">Phân bổ theo kỳ đang chọn</span>
      </div>
    </div>
  );
}
