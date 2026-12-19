"use client";

import React, { useEffect, useMemo, useState } from "react";
import { reviewService } from "@/services/review.service";
import { Skeleton, StarRating } from "@/components/ui";

export interface RatingHistogramProps {
  productId: string;
  ratingAvg: number;
  ratingCount: number;
  refreshTrigger?: number;
}

const STAR_LEVELS = [5, 4, 3, 2, 1] as const;

export default function RatingHistogram({
  productId,
  ratingAvg,
  ratingCount,
  refreshTrigger = 0,
}: RatingHistogramProps) {
  const [counts, setCounts] = useState<Record<number, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  });
  const [sampleTotal, setSampleTotal] = useState(0);
  const [isExact, setIsExact] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (ratingCount <= 0) {
      setCounts({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
      setSampleTotal(0);
      setIsExact(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const loadBreakdown = async () => {
      try {
        setLoading(true);
        const res = await reviewService.getProductReviews(productId, {
          page: 1,
          limit: 100,
        });
        if (cancelled) return;

        const nextCounts: Record<number, number> = {
          1: 0,
          2: 0,
          3: 0,
          4: 0,
          5: 0,
        };
        for (const review of res.data) {
          const rounded = Math.min(5, Math.max(1, Math.round(review.rating)));
          nextCounts[rounded] = (nextCounts[rounded] ?? 0) + 1;
        }
        setCounts(nextCounts);
        setSampleTotal(res.data.length);
        setIsExact(res.meta.pages <= 1);
      } catch {
        // Degrade quietly to zeroed bars if distribution fetch fails
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadBreakdown();
    return () => {
      cancelled = true;
    };
  }, [productId, ratingCount, refreshTrigger]);

  const bars = useMemo(() => {
    return STAR_LEVELS.map((stars) => {
      const count = counts[stars] ?? 0;
      const pct =
        sampleTotal > 0 ? Math.round((count / sampleTotal) * 100) : 0;
      return { stars, count, pct };
    });
  }, [counts, sampleTotal]);

  const reviewLabel = ratingCount === 1 ? "review" : "reviews";

  return (
    <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4 border-b border-line pb-5">
        <span className="font-display text-4xl font-bold tracking-[-0.02em] tabular-nums text-ink">
          {ratingCount > 0 ? ratingAvg.toFixed(1) : "0.0"}
        </span>
        <div className="space-y-1">
          <StarRating rating={ratingAvg} size="md" />
          <p className="text-sm tabular-nums text-ink-soft">
            {ratingCount > 0
              ? `Based on ${ratingCount} ${reviewLabel}`
              : "No reviews yet"}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-2.5" aria-label="Rating distribution">
        {loading
          ? STAR_LEVELS.map((stars) => (
              <div key={stars} className="flex items-center gap-3">
                <Skeleton className="h-4 w-14 shrink-0" rounded="full" />
                <Skeleton className="h-2.5 flex-1" rounded="full" />
                <Skeleton className="h-4 w-8 shrink-0" rounded="full" />
              </div>
            ))
          : bars.map((bar) => (
              <div key={bar.stars} className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-xs sm:text-sm tabular-nums text-ink-soft">
                  {bar.stars} {bar.stars === 1 ? "star" : "stars"}
                </span>
                <div
                  role="progressbar"
                  aria-label={`${bar.stars} star reviews`}
                  aria-valuenow={bar.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper"
                >
                  <div
                    className="h-full rounded-full bg-amber-500 motion-safe:transition-[width] motion-safe:duration-200"
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
                <span className="w-10 shrink-0 text-right text-xs tabular-nums text-ink-soft">
                  {isExact ? bar.count : `${bar.pct}%`}
                </span>
              </div>
            ))}
      </div>
    </div>
  );
}
