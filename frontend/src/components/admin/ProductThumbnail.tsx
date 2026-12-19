"use client";

import React, { useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { Package } from "lucide-react";
import { resolveImageUrl } from "@/components/ui/ImageTile";

export interface ProductThumbnailProps {
  src?: string | null;
  alt: string;
  size?: "sm" | "md";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProductThumbnailProps["size"]>, string> = {
  sm: "h-10 w-10",
  md: "h-11 w-11",
};

/**
 * Compact square product thumbnail for admin tables and ranked lists.
 */
export default function ProductThumbnail({
  src,
  alt,
  size = "md",
  className,
}: ProductThumbnailProps) {
  const resolved = resolveImageUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasFailed = Boolean(resolved && failedSrc === resolved);
  const isInlineUri = Boolean(
    resolved && (resolved.startsWith("data:") || resolved.startsWith("blob:"))
  );

  return (
    <div
      className={clsx(
        "relative shrink-0 overflow-hidden rounded-xl border border-line bg-tile",
        SIZE_CLASSES[size],
        className
      )}
    >
      {resolved && !hasFailed ? (
        <Image
          src={resolved}
          alt={alt}
          fill
          sizes="44px"
          unoptimized={isInlineUri}
          onError={() => setFailedSrc(resolved)}
          className="object-contain p-1"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-paper/70 text-ink-soft/60">
          <Package className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
