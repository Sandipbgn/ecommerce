"use client";

import React, { useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { Package } from "lucide-react";

export function resolveImageUrl(url?: string | null): string | null {
  if (!url) return null;
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  if (url.startsWith("/")) {
    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:3030/api";
    try {
      const origin = new URL(apiUrl).origin;
      return `${origin}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

export interface ImageTileProps {
  src?: string | null;
  alt: string;
  sizes?: string;
  padding?: "none" | "sm" | "md" | "lg" | "responsive";
  rounded?: "none" | "xl" | "2xl";
  priority?: boolean;
  className?: string;
  imageClassName?: string;
  children?: React.ReactNode;
}

const PADDING_CLASSES: Record<NonNullable<ImageTileProps["padding"]>, string> =
  {
    none: "p-0",
    sm: "p-2",
    md: "p-4",
    lg: "p-6",
    responsive: "p-3 sm:p-5",
  };

const ROUNDED_CLASSES: Record<NonNullable<ImageTileProps["rounded"]>, string> =
  {
    none: "rounded-none",
    xl: "rounded-xl",
    "2xl": "rounded-2xl",
  };

export default function ImageTile({
  src,
  alt,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw",
  padding = "lg",
  rounded = "2xl",
  priority = false,
  className,
  imageClassName,
  children,
}: ImageTileProps) {
  const resolved = resolveImageUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasFailed = Boolean(resolved && failedSrc === resolved);
  const isInlineUri = Boolean(
    resolved && (resolved.startsWith("data:") || resolved.startsWith("blob:"))
  );

  return (
    <div
      className={clsx(
        "relative aspect-square w-full overflow-hidden bg-tile",
        PADDING_CLASSES[padding],
        ROUNDED_CLASSES[rounded],
        className
      )}
    >
      <div className="relative h-full w-full">
        {resolved && !hasFailed ? (
          <Image
            src={resolved}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            unoptimized={isInlineUri}
            onError={() => setFailedSrc(resolved)}
            className={clsx(
              "object-contain motion-safe:transition-opacity motion-safe:duration-150",
              imageClassName
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-paper/70 text-ink-soft/45">
            <Package className="h-10 w-10 stroke-[1.5]" aria-hidden="true" />
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
