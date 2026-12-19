"use client";

import React from "react";
import { ProductCardSkeleton, Skeleton } from "@/components/ui/Skeleton";

export function OrdersListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-hidden="true">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-line bg-tile p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-5 w-20" rounded="md" />
              <Skeleton className="h-6 w-20" rounded="full" />
            </div>
            <Skeleton className="h-6 w-24" rounded="md" />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Skeleton className="h-4 w-28" rounded="md" />
            <Skeleton className="h-4 w-16" rounded="md" />
          </div>

          <div className="flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-14 w-14 shrink-0" rounded="xl" />
              <Skeleton className="h-14 w-14 shrink-0" rounded="xl" />
              <Skeleton className="h-14 w-14 shrink-0" rounded="xl" />
              <div className="space-y-1.5 pl-1">
                <Skeleton className="h-4 w-36" rounded="md" />
                <Skeleton className="h-3.5 w-24" rounded="md" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-10 w-24" rounded="xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function OrderDetailSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" rounded="md" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-40" rounded="lg" />
              <Skeleton className="h-6 w-20" rounded="full" />
            </div>
            <Skeleton className="h-4 w-56" rounded="md" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-28" rounded="xl" />
            <Skeleton className="h-10 w-32" rounded="xl" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-line bg-tile overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <Skeleton className="h-5 w-28" rounded="md" />
            </div>
            <div className="divide-y divide-line">
              {Array.from({ length: 2 }, (_, idx) => (
                <div key={idx} className="flex items-center gap-4 p-4 sm:p-5">
                  <Skeleton className="h-16 w-16 shrink-0" rounded="xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-48" rounded="md" />
                    <Skeleton className="h-3.5 w-28" rounded="md" />
                  </div>
                  <Skeleton className="h-5 w-20" rounded="md" />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-tile p-5 space-y-4">
            <Skeleton className="h-5 w-36" rounded="md" />
            <Skeleton className="h-16 w-full" rounded="xl" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-line bg-tile p-5 space-y-3">
            <Skeleton className="h-5 w-32" rounded="md" />
            <Skeleton className="h-4 w-full" rounded="md" />
            <Skeleton className="h-4 w-3/4" rounded="md" />
            <Skeleton className="h-6 w-full mt-2" rounded="md" />
          </div>
          <div className="rounded-2xl border border-line bg-tile p-5 space-y-3">
            <Skeleton className="h-5 w-36" rounded="md" />
            <Skeleton className="h-4 w-44" rounded="md" />
            <Skeleton className="h-4 w-52" rounded="md" />
            <Skeleton className="h-4 w-36" rounded="md" />
          </div>
          <div className="rounded-2xl border border-line bg-tile p-5 space-y-4">
            <Skeleton className="h-5 w-32" rounded="md" />
            <Skeleton className="h-12 w-full" rounded="lg" />
            <Skeleton className="h-12 w-full" rounded="lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AddressGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between rounded-2xl border border-line bg-tile p-5"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-36" rounded="md" />
              {idx === 0 && <Skeleton className="h-5 w-16" rounded="full" />}
            </div>
            <Skeleton className="h-4 w-48" rounded="md" />
            <Skeleton className="h-4 w-40" rounded="md" />
            <Skeleton className="h-4 w-28" rounded="md" />
            <Skeleton className="h-4 w-32" rounded="md" />
          </div>
          <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
            <Skeleton className="h-9 w-28" rounded="xl" />
            <Skeleton className="h-9 w-16" rounded="xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function WishlistGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-tile p-5 sm:p-6">
        <Skeleton className="h-12 w-12 shrink-0" rounded="full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" rounded="md" />
          <Skeleton className="h-4 w-56" rounded="md" />
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-5">
        <div className="flex gap-4 border-b border-line pb-3">
          <Skeleton className="h-6 w-20" rounded="md" />
          <Skeleton className="h-6 w-24" rounded="md" />
        </div>
        <div className="max-w-lg space-y-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-16" rounded="md" />
            <Skeleton className="h-10 w-full" rounded="xl" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-20" rounded="md" />
            <Skeleton className="h-10 w-full" rounded="xl" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-16" rounded="md" />
            <Skeleton className="h-10 w-full" rounded="xl" />
          </div>
          <Skeleton className="h-10 w-32" rounded="xl" />
        </div>
      </div>
    </div>
  );
}
