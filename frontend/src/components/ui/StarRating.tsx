"use client";

import React from "react";
import clsx from "clsx";
import { Star } from "lucide-react";

export interface StarRatingProps {
  rating: number;
  count?: number;
  max?: number;
  interactive?: boolean;
  onChange?: (value: number) => void;
  size?: "sm" | "md";
  className?: string;
}

export default function StarRating({
  rating,
  count,
  max = 5,
  interactive = false,
  onChange,
  size = "sm",
  className,
}: StarRatingProps) {
  const iconClass = size === "md" ? "h-5 w-5" : "h-4 w-4";

  return (
    <div className={clsx("inline-flex items-center gap-1.5", className)}>
      <div
        className="inline-flex items-center gap-0.5"
        aria-label={
          interactive ? undefined : `Rated ${rating.toFixed(1)} out of ${max}`
        }
      >
        {Array.from({ length: max }, (_, idx) => {
          const starValue = idx + 1;
          const isFull = rating >= starValue;
          const isHalf = !interactive && !isFull && rating >= starValue - 0.5;

          const starVisual = (
            <span className="relative inline-flex items-center justify-center">
              <Star
                className={clsx(iconClass, "text-line fill-line/40")}
                aria-hidden="true"
              />
              {(isFull || isHalf) && (
                <span
                  className={clsx(
                    "absolute inset-y-0 left-0 overflow-hidden",
                    isHalf ? "w-1/2" : "w-full"
                  )}
                >
                  <Star
                    className={clsx(iconClass, "text-amber-500 fill-amber-500")}
                    aria-hidden="true"
                  />
                </span>
              )}
            </span>
          );

          if (!interactive) {
            return <span key={starValue}>{starVisual}</span>;
          }

          return (
            <button
              key={starValue}
              type="button"
              onClick={() => onChange?.(starValue)}
              aria-label={`Rate ${starValue} out of ${max}`}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1 motion-safe:transition-transform motion-safe:hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              {starVisual}
            </button>
          );
        })}
      </div>
      {count !== undefined && (
        <span className="text-xs tabular-nums text-ink-soft">({count})</span>
      )}
    </div>
  );
}
