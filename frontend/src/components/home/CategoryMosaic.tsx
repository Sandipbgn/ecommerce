"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import clsx from "clsx";
import { ArrowUpRight, Package } from "lucide-react";
import { Category } from "@/types/category";
import { resolveImageUrl } from "@/components/ui/ImageTile";
import Skeleton from "@/components/ui/Skeleton";

export interface MosaicCategoryItem {
  category: Category;
  imageUrl: string | null;
  productCount: number;
}

export interface CategoryMosaicProps {
  items: MosaicCategoryItem[];
}

function getTileGridClass(index: number, total: number): string {
  if (total === 1) {
    return "sm:col-span-2 lg:col-span-12 min-h-[280px] lg:min-h-[380px]";
  }
  if (total === 2) {
    return "lg:col-span-6 min-h-[260px] lg:min-h-[340px]";
  }
  if (total === 3) {
    if (index === 0) {
      return "sm:col-span-2 lg:col-span-6 lg:row-span-2 min-h-[290px] lg:min-h-[540px]";
    }
    return "lg:col-span-6 min-h-[250px] lg:min-h-[262px]";
  }
  if (total === 4) {
    if (index === 0) {
      return "sm:col-span-2 lg:col-span-6 lg:row-span-2 min-h-[290px] lg:min-h-[540px]";
    }
    if (index === 1) {
      return "lg:col-span-6 min-h-[250px] lg:min-h-[262px]";
    }
    return "lg:col-span-3 min-h-[250px] lg:min-h-[262px]";
  }
  if (total === 5) {
    if (index === 0) {
      return "sm:col-span-2 lg:col-span-6 lg:row-span-2 min-h-[290px] lg:min-h-[540px]";
    }
    return "lg:col-span-6 min-h-[250px] lg:min-h-[262px]";
  }

  // Default 6-tile asymmetric 12-col layout:
  // Row 1: tile 0 (6 cols x 2 rows) + tile 1 (6 cols)
  // Row 2: tile 0 (cont.)          + tile 2 (6 cols)
  // Row 3: tile 3 (4 cols) + tile 4 (4 cols) + tile 5 (4 cols)
  if (index === 0) {
    return "sm:col-span-2 lg:col-span-6 lg:row-span-2 min-h-[290px] sm:min-h-[340px] lg:min-h-[540px]";
  }
  if (index === 1 || index === 2) {
    return "lg:col-span-6 min-h-[250px] lg:min-h-[262px]";
  }
  return "lg:col-span-4 min-h-[250px] lg:min-h-[262px]";
}

function MosaicTile({
  item,
  index,
  total,
}: {
  item: MosaicCategoryItem;
  index: number;
  total: number;
}) {
  const { category, imageUrl, productCount } = item;
  const resolved = resolveImageUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const hasImage = Boolean(resolved && failedSrc !== resolved);
  const isInlineUri = Boolean(
    resolved && (resolved.startsWith("data:") || resolved.startsWith("blob:"))
  );
  const isFeatured = index === 0;
  const countLabel =
    productCount === 1 ? "1 item" : `${productCount} items`;

  return (
    <Link
      href={`/products?category=${encodeURIComponent(category.slug)}`}
      className={clsx(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-tile p-4 sm:p-5 motion-safe:transition-colors hover:border-cobalt/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2",
        getTileGridClass(index, total)
      )}
    >
      {/* Product photo stage: ~65% of tile height, object-contain, anchored top/centre */}
      <div
        className={clsx(
          "relative w-full flex-1",
          isFeatured
            ? "min-h-[190px] sm:min-h-[225px] lg:min-h-[355px]"
            : "min-h-[165px] sm:min-h-[175px] lg:min-h-[180px]"
        )}
      >
        {hasImage && resolved ? (
          <Image
            src={resolved}
            alt={`${category.name} featured product`}
            fill
            priority={isFeatured}
            unoptimized={isInlineUri}
            sizes={
              isFeatured
                ? "(max-width: 1024px) 100vw, 50vw"
                : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            }
            onError={() => setFailedSrc(resolved)}
            className="object-contain object-top"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-paper/70 text-ink-soft/45">
            <Package className="h-10 w-10 stroke-[1.5]" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Bottom-left oversized display category name + small product count */}
      <div className="relative z-10 mt-3 flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h2 className="font-display text-[1.75rem] sm:text-[2.25rem] xl:text-[2.5rem] font-bold tracking-[-0.02em] leading-[1.08] text-ink group-hover:text-cobalt motion-safe:transition-colors">
            {category.name}
          </h2>
          <p className="mt-1 text-xs sm:text-sm tabular-nums text-ink-soft">
            {countLabel}
          </p>
        </div>

        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink group-hover:border-cobalt group-hover:bg-cobalt group-hover:text-white motion-safe:transition-colors"
        >
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

export function CategoryMosaicSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12"
    >
      {Array.from({ length: 6 }, (_, idx) => (
        <div
          key={idx}
          className={clsx(
            "flex flex-col justify-between rounded-2xl border border-line bg-tile p-4 sm:p-5",
            getTileGridClass(idx, 6)
          )}
        >
          <div className="flex flex-1 items-start justify-center">
            <Skeleton
              className={clsx(
                "w-3/4",
                idx === 0
                  ? "h-[190px] sm:h-[225px] lg:h-[355px]"
                  : "h-[165px] sm:h-[175px] lg:h-[180px]"
              )}
              rounded="2xl"
            />
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 pt-1">
            <div className="space-y-2 flex-1">
              <Skeleton className="h-8 w-2/3" rounded="lg" />
              <Skeleton className="h-3.5 w-20" rounded="full" />
            </div>
            <Skeleton className="h-10 w-10 shrink-0" rounded="full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CategoryMosaic({ items }: CategoryMosaicProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
      {items.map((item, idx) => (
        <MosaicTile
          key={item.category.id}
          item={item}
          index={idx}
          total={items.length}
        />
      ))}
    </div>
  );
}
