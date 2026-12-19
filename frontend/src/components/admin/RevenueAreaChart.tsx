"use client";

import React, { useId } from "react";
import { format, isValid, parseISO } from "date-fns";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipPayload } from "recharts/types/state/tooltipSlice";
import { formatPrice } from "@/lib/money";
import { RevenueByDay } from "@/types/admin";

export interface RevenueAreaChartProps {
  data: RevenueByDay[];
}

function formatAxisDate(raw: string): string {
  const parsed = parseISO(raw);
  if (!isValid(parsed)) return raw;
  return format(parsed, "MMM d");
}

function formatTooltipDate(raw: string): string {
  const parsed = parseISO(raw);
  if (!isValid(parsed)) return raw;
  return format(parsed, "MMM d, yyyy");
}

function formatCompactCurrency(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
}

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayload;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload as RevenueByDay | undefined;
  if (!point) {
    return null;
  }

  return (
    <div className="rounded-xl border border-line bg-tile px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-ink-soft">
        {formatTooltipDate(point.date)}
      </p>
      <p className="mt-1 font-display text-sm font-bold text-ink tabular-nums">
        {formatPrice(point.revenue)}
      </p>
      <p className="text-ink-soft tabular-nums">
        {point.orders} {point.orders === 1 ? "order" : "orders"}
      </p>
    </div>
  );
}

/**
 * 30-day revenue area chart built with Recharts using cobalt and cobalt-soft tokens.
 */
export default function RevenueAreaChart({ data }: RevenueAreaChartProps) {
  const rawId = useId();
  const gradientId = `revenue-fill-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div className="h-64 w-full min-w-0 overflow-hidden sm:h-72">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 300, height: 256 }}
      >
        <AreaChart
          data={data}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6EBFC" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#E6EBFC" stopOpacity={0.2} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={formatAxisDate}
            tickLine={false}
            axisLine={{ stroke: "#DDE2EA" }}
            tick={{ fill: "#4A5667", fontSize: 12 }}
            minTickGap={28}
          />
          <YAxis
            domain={[0, "auto"]}
            tickFormatter={formatCompactCurrency}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#4A5667", fontSize: 12 }}
            width={54}
          />
          <Tooltip
            cursor={{
              stroke: "#2447E0",
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={(props) => (
              <RevenueTooltip active={props.active} payload={props.payload} />
            )}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="#2447E0"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            fillOpacity={1}
            isAnimationActive={false}
            activeDot={{
              r: 5,
              fill: "#2447E0",
              stroke: "#FFFFFF",
              strokeWidth: 2,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
