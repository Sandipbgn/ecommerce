"use client";

import React from "react";
import Skeleton, { TableSkeleton } from "@/components/ui/Skeleton";

/**
 * Layout-matched loading skeleton for the admin dashboard.
 */
export default function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-6">
      {/* PageHeader skeleton */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" rounded="lg" />
          <Skeleton className="h-4 w-72 max-w-full" rounded="md" />
        </div>
        <Skeleton className="h-9 w-28" rounded="xl" />
      </div>

      {/* 4 StatCard skeletons */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-line bg-tile p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-24" rounded="md" />
              <Skeleton className="h-9 w-9" rounded="xl" />
            </div>
            <Skeleton className="mt-4 h-7 w-28" rounded="md" />
          </div>
        ))}
      </div>

      {/* Revenue chart + Orders by status skeletons */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" rounded="md" />
              <Skeleton className="h-3.5 w-32" rounded="md" />
            </div>
            <Skeleton className="h-6 w-24" rounded="md" />
          </div>
          <Skeleton className="h-64 w-full sm:h-72" rounded="xl" />
        </div>

        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
          <Skeleton className="mb-5 h-5 w-36" rounded="md" />
          <div className="space-y-4">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="space-y-2">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-20" rounded="full" />
                  <Skeleton className="h-4 w-24" rounded="md" />
                </div>
                <Skeleton className="h-2 w-full" rounded="full" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top products + Low stock skeletons */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, cardIndex) => (
          <div
            key={cardIndex}
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <Skeleton className="h-5 w-36" rounded="md" />
              <Skeleton className="h-4 w-24" rounded="md" />
            </div>
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, rowIndex) => (
                <div
                  key={rowIndex}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Skeleton className="h-11 w-11 shrink-0" rounded="xl" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-4 w-3/4" rounded="md" />
                      <Skeleton className="h-3 w-1/3" rounded="md" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-16 shrink-0" rounded="md" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Recent orders mini table skeleton */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-32" rounded="md" />
          <Skeleton className="h-4 w-24" rounded="md" />
        </div>
        <TableSkeleton rows={5} columns={5} compact />
      </div>
    </div>
  );
}
