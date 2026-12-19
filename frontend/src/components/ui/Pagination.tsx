"use client";

import React from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  total?: number;
  limit?: number;
  className?: string;
}

type PageEntry = number | "ellipsis-left" | "ellipsis-right";

function buildPageNumbers(current: number, totalPages: number): PageEntry[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const entries: PageEntry[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) {
    entries.push(left === 3 ? 2 : "ellipsis-left");
  }

  for (let p = left; p <= right; p++) {
    entries.push(p);
  }

  if (right < totalPages - 1) {
    entries.push(right === totalPages - 2 ? totalPages - 1 : "ellipsis-right");
  }

  entries.push(totalPages);
  return entries;
}

export default function Pagination({
  page,
  totalPages,
  onPageChange,
  total,
  limit = 10,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const entries = buildPageNumbers(safePage, totalPages);

  const hasRangeSummary = typeof total === "number" && total > 0;
  const startItem = hasRangeSummary ? (safePage - 1) * limit + 1 : 0;
  const endItem = hasRangeSummary ? Math.min(safePage * limit, total) : 0;

  return (
    <div
      className={clsx(
        "mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row",
        className
      )}
    >
      <p className="text-sm tabular-nums text-ink-soft">
        {hasRangeSummary
          ? `Showing ${startItem}–${endItem} of ${total}`
          : `Page ${safePage} of ${totalPages}`}
      </p>

      <nav
        className="flex max-w-full flex-wrap items-center justify-center gap-1"
        aria-label="Pagination"
      >
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-line bg-tile px-2 sm:px-3 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1">
          {entries.map((entry) => {
            if (typeof entry !== "number") {
              return (
                <span
                  key={entry}
                  className="inline-flex h-10 w-6 sm:w-8 items-center justify-center text-sm text-ink-soft select-none"
                  aria-hidden="true"
                >
                  …
                </span>
              );
            }

            const isCurrent = entry === safePage;
            return (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-label={`Page ${entry}`}
                aria-current={isCurrent ? "page" : undefined}
                className={clsx(
                  "inline-flex min-h-[40px] min-w-[36px] sm:min-w-[40px] items-center justify-center rounded-xl px-2 sm:px-2.5 text-sm font-medium tabular-nums motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                  isCurrent
                    ? "bg-ink text-white"
                    : "border border-transparent text-ink-soft hover:border-line hover:bg-tile hover:text-ink"
                )}
              >
                {entry}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-line bg-tile px-2 sm:px-3 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
