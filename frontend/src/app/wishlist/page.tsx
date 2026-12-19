"use client";

import { useCallback, useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { toast } from "react-hot-toast";
import AccountErrorBanner from "@/components/account/AccountErrorBanner";
import AccountShell from "@/components/account/AccountShell";
import { WishlistGridSkeleton } from "@/components/account/AccountSkeletons";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import ProductCard from "@/components/product/ProductCard";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { getErrorMessage } from "@/lib/api-error";
import { wishlistService } from "@/services/wishlist.service";
import { WishlistItem } from "@/types/product";

function WishlistContent() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWishlist = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await wishlistService.getWishlist();
      setItems(data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load wishlist. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  useEffect(() => {
    const handleWishlistUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{ productId: string; inWishlist: boolean }>
      ).detail;
      if (detail && detail.inWishlist === false) {
        setItems((prev) =>
          prev.filter((item) => item.productId !== detail.productId)
        );
      }
    };

    window.addEventListener("wishlist:updated", handleWishlistUpdated);
    return () => {
      window.removeEventListener("wishlist:updated", handleWishlistUpdated);
    };
  }, []);

  return (
    <AccountShell>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Wishlist" }]}
        title="Wishlist"
        count={!loading && !error ? items.length : undefined}
        description="Saved items ready to move to your cart."
        actions={
          !loading && items.length > 0 ? (
            <LinkButton href="/products" variant="secondary">
              Continue shopping
            </LinkButton>
          ) : undefined
        }
      />

      {loading ? (
        <WishlistGridSkeleton />
      ) : error ? (
        <AccountErrorBanner message={error} onRetry={fetchWishlist} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-5 w-5" aria-hidden="true" />}
          title="Your wishlist is empty"
          description="Save products while browsing to compare or buy them later."
          action={
            <LinkButton href="/products" variant="primary">
              Browse products
            </LinkButton>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => (
            <ProductCard
              key={item.id}
              product={item.product}
              initialInWishlist={true}
            />
          ))}
        </div>
      )}
    </AccountShell>
  );
}

export default function WishlistPage() {
  return (
    <ProtectedRoute>
      <WishlistContent />
    </ProtectedRoute>
  );
}
