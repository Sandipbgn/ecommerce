"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Heart } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { wishlistService } from "@/services/wishlist.service";
import { getErrorMessage } from "@/lib/api-error";

// Deduplicates simultaneous wishlist fetches across ProductCard grids
let cachedUserId: string | null = null;
let cachedWishlistIds: Set<string> | null = null;
let inflightPromise: Promise<Set<string>> | null = null;

function getSharedWishlistIds(userId: string): Promise<Set<string>> {
  if (cachedUserId === userId && cachedWishlistIds) {
    return Promise.resolve(cachedWishlistIds);
  }
  if (cachedUserId !== userId) {
    cachedUserId = userId;
    cachedWishlistIds = null;
    inflightPromise = null;
  }
  if (!inflightPromise) {
    inflightPromise = wishlistService
      .getWishlist()
      .then((items) => {
        const ids = new Set(items.map((item) => item.productId));
        cachedWishlistIds = ids;
        return ids;
      })
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

function updateCachedWishlist(productId: string, added: boolean) {
  if (cachedWishlistIds) {
    if (added) {
      cachedWishlistIds.add(productId);
    } else {
      cachedWishlistIds.delete(productId);
    }
  }
}

export interface WishlistButtonProps {
  productId: string;
  redirectPath?: string;
  initialInWishlist?: boolean;
  variant?: "button" | "icon";
  onToggle?: (inWishlist: boolean) => void;
  className?: string;
}

export default function WishlistButton({
  productId,
  redirectPath,
  initialInWishlist,
  variant = "button",
  onToggle,
  className,
}: WishlistButtonProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [inWishlist, setInWishlist] = useState(Boolean(initialInWishlist));
  const [checking, setChecking] = useState(false);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    if (initialInWishlist !== undefined) {
      setInWishlist(Boolean(initialInWishlist));
      return;
    }

    if (!user) {
      cachedUserId = null;
      cachedWishlistIds = null;
      setInWishlist(false);
      return;
    }

    let cancelled = false;
    const checkWishlist = async () => {
      try {
        setChecking(true);
        const ids = await getSharedWishlistIds(user.id);
        if (!cancelled) {
          setInWishlist(ids.has(productId));
        }
      } catch {
        // Degrade gracefully when backend is unavailable
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    };

    checkWishlist();
    return () => {
      cancelled = true;
    };
  }, [user, productId, initialInWishlist]);

  useEffect(() => {
    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent<{ productId: string; inWishlist: boolean }>).detail;
      if (detail?.productId === productId) {
        setInWishlist(detail.inWishlist);
      }
    };
    const handleLogout = () => {
      cachedUserId = null;
      cachedWishlistIds = null;
      setInWishlist(false);
    };
    window.addEventListener("wishlist:updated", handleSync);
    window.addEventListener("auth:logout", handleLogout);
    return () => {
      window.removeEventListener("wishlist:updated", handleSync);
      window.removeEventListener("auth:logout", handleLogout);
    };
  }, [productId]);

  const handleToggle = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user && initialInWishlist === undefined) {
      toast.error("Sign in to save items to your wishlist");
      const target = redirectPath || `/products/${productId}`;
      router.push(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }

    // Allow pure local toggle on offline/preview usages with initialInWishlist and no user
    if (!user && initialInWishlist !== undefined) {
      const next = !inWishlist;
      setInWishlist(next);
      onToggle?.(next);
      return;
    }

    try {
      setToggling(true);
      if (inWishlist) {
        await wishlistService.removeFromWishlist(productId);
        updateCachedWishlist(productId, false);
        setInWishlist(false);
        onToggle?.(false);
        window.dispatchEvent(
          new CustomEvent("wishlist:updated", {
            detail: { productId, inWishlist: false },
          })
        );
        toast.success("Removed from wishlist");
      } else {
        await wishlistService.addToWishlist(productId);
        updateCachedWishlist(productId, true);
        setInWishlist(true);
        onToggle?.(true);
        window.dispatchEvent(
          new CustomEvent("wishlist:updated", {
            detail: { productId, inWishlist: true },
          })
        );
        toast.success("Added to wishlist");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update wishlist"));
    } finally {
      setToggling(false);
    }
  };

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={handleToggle}
        disabled={toggling || checking}
        aria-pressed={inWishlist}
        aria-label={inWishlist ? "Remove from wishlist" : "Save to wishlist"}
        className={clsx(
          "inline-flex h-10 w-10 items-center justify-center rounded-full border bg-tile/95 backdrop-blur-xs motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-50",
          inWishlist
            ? "border-bad/30 text-bad bg-bad-soft/90"
            : "border-line text-ink-soft hover:border-ink-soft/40 hover:text-ink",
          className
        )}
      >
        <Heart
          className={clsx("h-4 w-4", inWishlist && "fill-current")}
          aria-hidden="true"
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={toggling || checking}
      aria-pressed={inWishlist}
      className={clsx(
        "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        inWishlist
          ? "border-bad/30 bg-bad-soft text-bad hover:bg-bad-soft/80"
          : "border-line bg-tile text-ink hover:bg-paper hover:border-ink-soft/40",
        className
      )}
    >
      <Heart
        className={clsx("h-4 w-4", inWishlist && "fill-current")}
        aria-hidden="true"
      />
      <span>{inWishlist ? "Saved" : "Save"}</span>
    </button>
  );
}
