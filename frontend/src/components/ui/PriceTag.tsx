"use client";

import React from "react";
import clsx from "clsx";
import { formatPrice } from "@/lib/money";

export interface PriceTagProps {
  price: number;
  compareAtPrice?: number | null;
  size?: "sm" | "md" | "lg";
  showDiscount?: boolean;
  className?: string;
}

const PRICE_SIZE_CLASSES: Record<NonNullable<PriceTagProps["size"]>, string> = {
  sm: "text-sm font-semibold",
  md: "text-sm sm:text-base font-bold",
  lg: "font-display text-2xl sm:text-3xl font-bold tracking-tight",
};

const COMPARE_SIZE_CLASSES: Record<NonNullable<PriceTagProps["size"]>, string> =
  {
    sm: "text-xs",
    md: "text-xs sm:text-sm",
    lg: "text-base",
  };

export default function PriceTag({
  price,
  compareAtPrice,
  size = "md",
  showDiscount = true,
  className,
}: PriceTagProps) {
  const hasCompareAt =
    compareAtPrice !== null &&
    compareAtPrice !== undefined &&
    Number.isFinite(compareAtPrice) &&
    compareAtPrice > price;

  const discountPct = hasCompareAt
    ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
    : 0;

  return (
    <div
      className={clsx(
        "inline-flex flex-wrap items-baseline gap-1.5 sm:gap-2 tabular-nums",
        className
      )}
    >
      <span className={clsx("text-ink", PRICE_SIZE_CLASSES[size])}>
        {formatPrice(price)}
      </span>

      {hasCompareAt && (
        <span
          className={clsx(
            "text-ink-soft line-through",
            COMPARE_SIZE_CLASSES[size]
          )}
        >
          {formatPrice(compareAtPrice)}
        </span>
      )}

      {showDiscount && hasCompareAt && discountPct > 0 && (
        <span className="rounded-full bg-deal/10 px-2 py-0.5 text-xs font-semibold text-deal">
          -{discountPct}%
        </span>
      )}
    </div>
  );
}
