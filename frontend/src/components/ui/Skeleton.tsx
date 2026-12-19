"use client";

import React from "react";
import clsx from "clsx";

export interface SkeletonProps {
  className?: string;
  rounded?: "sm" | "md" | "lg" | "xl" | "2xl" | "full";
}

const ROUNDED_CLASSES: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-2xl",
  full: "rounded-full",
};

export function Skeleton({ className, rounded = "xl" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "skeleton-shimmer",
        ROUNDED_CLASSES[rounded],
        className
      )}
    />
  );
}

export function ProductCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-tile",
        className
      )}
    >
      <div className="aspect-square w-full border-b border-line/60 bg-tile p-3 sm:p-5">
        <Skeleton className="h-full w-full" rounded="xl" />
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <Skeleton className="mb-1.5 h-3 w-16 sm:w-20" rounded="full" />
        <Skeleton className="mb-1.5 h-4 w-full" rounded="md" />
        <Skeleton className="mb-3 h-4 w-2/3" rounded="md" />
        <div className="mt-auto space-y-2.5 pt-1.5 sm:space-y-3 sm:pt-2">
          <Skeleton className="h-5 w-20 sm:w-24" rounded="md" />
          <Skeleton className="h-10 w-full" rounded="xl" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  compact = false,
  className,
}: {
  rows?: number;
  columns?: number;
  compact?: boolean;
  className?: string;
}) {
  const cellPad = compact ? "px-3.5 py-2.5" : "px-4 py-3.5";

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "w-full max-w-full overflow-hidden rounded-2xl border border-line bg-tile",
        className
      )}
    >
      <div className="border-b border-line bg-paper px-4 py-3">
        <div
          className="grid gap-2 sm:gap-4"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className="h-3.5 w-3/4" rounded="full" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: rows }, (_, r) => (
          <div
            key={r}
            className={clsx("grid items-center gap-2 sm:gap-4", cellPad)}
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, c) => (
              <Skeleton
                key={c}
                className={clsx("h-4", c === 0 ? "w-5/6" : "w-2/3")}
                rounded="md"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default Skeleton;
