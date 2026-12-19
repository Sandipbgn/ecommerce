"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check } from "lucide-react";
import { toast } from "react-hot-toast";
import { Product } from "@/types/product";
import { useAuth } from "@/context/AuthContext";
import { cartService } from "@/services/cart.service";
import { getErrorMessage } from "@/lib/api-error";
import Button, { LinkButton } from "@/components/ui/Button";
import ImageTile, { resolveImageUrl } from "@/components/ui/ImageTile";
import PriceTag from "@/components/ui/PriceTag";
import StarRating from "@/components/ui/StarRating";
import WishlistButton from "@/components/product/WishlistButton";

export { resolveImageUrl };

export interface ProductCardProps {
  product: Product;
  initialInWishlist?: boolean;
  onAddToCart?: (product: Product) => Promise<void> | void;
  className?: string;
}

export default function ProductCard({
  product,
  initialInWishlist,
  onAddToCart,
  className,
}: ProductCardProps) {
  const { user } = useAuth();
  const router = useRouter();

  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [savedToWishlist, setSavedToWishlist] = useState(
    Boolean(initialInWishlist)
  );
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const coverUrl = product.imageUrl || product.images?.[0]?.url || null;
  const href = `/products/${product.slug || product.id}`;

  const activeVariants = (product.variants ?? []).filter(
    (v) => v.isActive !== false
  );
  const hasVariants =
    Boolean(product.hasVariants) || activeVariants.length > 0;

  const availableStock: number | null =
    activeVariants.length > 0
      ? activeVariants.reduce((sum, v) => sum + v.stock, 0)
      : hasVariants
        ? null
        : Number(product.stock ?? 0);

  const isUnavailable = product.isActive === false;
  const isSoldOut =
    !isUnavailable && availableStock !== null && availableStock <= 0;
  const isLowStock =
    !isUnavailable &&
    availableStock !== null &&
    availableStock > 0 &&
    availableStock <= 5;

  const priceNum = Number(product.price);
  const compareAtNum =
    product.compareAtPrice !== null && product.compareAtPrice !== undefined
      ? Number(product.compareAtPrice)
      : null;

  const triggerAddedConfirmation = () => {
    setJustAdded(true);
    if (addedTimerRef.current) {
      clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  const handleAddToCart = async () => {
    if (isUnavailable || isSoldOut || hasVariants || adding) return;

    if (onAddToCart) {
      try {
        setAdding(true);
        await onAddToCart(product);
        triggerAddedConfirmation();
        toast.success("Added to cart");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not add item to cart"));
      } finally {
        setAdding(false);
      }
      return;
    }

    if (!user) {
      toast.error("Sign in to add items to your cart");
      router.push(`/login?redirect=${encodeURIComponent(href)}`);
      return;
    }

    try {
      setAdding(true);
      await cartService.addToCart({ productId: product.id, quantity: 1 });
      window.dispatchEvent(new Event("cart:updated"));
      triggerAddedConfirmation();
      toast.success("Added to cart");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add item to cart"));
    } finally {
      setAdding(false);
    }
  };

  return (
    <article
      className={clsx(
        "group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-tile",
        className
      )}
    >
      {/* 1:1 Image tile + overlay controls */}
      <div className="relative border-b border-line/70">
        <Link
          href={href}
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cobalt"
        >
          <ImageTile
            src={coverUrl}
            alt={product.name}
            padding="responsive"
            rounded="none"
            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        </Link>

        {(isUnavailable || isSoldOut) && (
          <span className="pointer-events-none absolute top-2 left-2 sm:top-3 sm:left-3 z-10 rounded-full bg-ink/85 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-medium text-white">
            {isUnavailable ? "Unavailable" : "Sold out"}
          </span>
        )}

        <div
          className={clsx(
            "absolute top-2 right-2 sm:top-3 sm:right-3 z-10 motion-safe:transition-opacity motion-safe:duration-150",
            savedToWishlist
              ? "opacity-100"
              : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
          )}
        >
          <WishlistButton
            productId={product.id}
            redirectPath={href}
            initialInWishlist={initialInWishlist}
            variant="icon"
            onToggle={setSavedToWishlist}
          />
        </div>
      </div>

      {/* Product info & action */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {product.category?.name && (
          <p className="mb-0.5 sm:mb-1 truncate text-[11px] sm:text-xs text-ink-soft">
            {product.category.name}
          </p>
        )}

        <Link
          href={href}
          className="mb-1 sm:mb-1.5 line-clamp-2 text-[13px] sm:text-sm lg:text-base font-semibold leading-snug text-ink hover:text-cobalt motion-safe:transition-colors rounded-sm"
        >
          {product.name}
        </Link>

        {(product.ratingCount ?? 0) > 0 && (
          <div className="mb-1.5 sm:mb-2">
            <StarRating
              rating={Number(product.ratingAvg ?? 0)}
              count={product.ratingCount}
              size="sm"
            />
          </div>
        )}

        {isLowStock && (
          <p className="mb-1 sm:mb-1.5 text-[11px] sm:text-xs font-medium text-deal">
            Only {availableStock} left
          </p>
        )}

        <div className="mt-auto pt-1.5 sm:pt-2">
          <PriceTag
            price={priceNum}
            compareAtPrice={compareAtNum}
            size="md"
          />

          <div className="mt-2.5 sm:mt-3">
            {isUnavailable ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                disabled
                className="h-10 px-2.5 sm:px-3 text-xs sm:text-sm"
              >
                Unavailable
              </Button>
            ) : hasVariants ? (
              <LinkButton
                href={href}
                variant="secondary"
                size="md"
                fullWidth
                className="h-10 px-2.5 sm:px-3 text-xs sm:text-sm"
              >
                Choose options
              </LinkButton>
            ) : isSoldOut ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                disabled
                className="h-10 px-2.5 sm:px-3 text-xs sm:text-sm"
              >
                Sold out
              </Button>
            ) : (
              <Button
                type="button"
                variant={justAdded ? "accent" : "primary"}
                size="md"
                fullWidth
                loading={adding}
                onClick={handleAddToCart}
                className="h-10 px-2.5 sm:px-3 text-xs sm:text-sm"
                leftIcon={
                  justAdded ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : undefined
                }
              >
                {justAdded ? "Added" : "Add to cart"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
