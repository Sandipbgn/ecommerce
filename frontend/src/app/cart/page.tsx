"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlertCircle, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import CouponField from "@/components/cart/CouponField";
import { notifyCartUpdated } from "@/components/cart/cartEvents";
import Button, { LinkButton } from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import ImageTile from "@/components/ui/ImageTile";
import PageHeader from "@/components/ui/PageHeader";
import QuantityStepper from "@/components/ui/QuantityStepper";
import Skeleton from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { cartService } from "@/services/cart.service";
import { couponService } from "@/services/coupon.service";
import { Cart } from "@/types/cart";
import { CouponValidationResult } from "@/types/coupon";

function CartSkeleton() {
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="Loading cart"
    >
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-28" rounded="full" />
        <Skeleton className="h-8 w-44" rounded="lg" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-8 rounded-2xl border border-line bg-tile overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <Skeleton className="h-4 w-20" rounded="full" />
            <Skeleton className="h-4 w-20" rounded="full" />
          </div>
          <div className="divide-y divide-line">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex gap-4 p-4 sm:p-5">
                <Skeleton
                  className="h-20 w-20 shrink-0 sm:h-24 sm:w-24"
                  rounded="xl"
                />
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-3/4" rounded="md" />
                      <Skeleton className="h-3 w-28" rounded="full" />
                    </div>
                    <Skeleton className="h-4 w-16" rounded="md" />
                  </div>
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-9 w-28" rounded="xl" />
                    <Skeleton className="h-8 w-20" rounded="xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-4">
          <Skeleton className="h-6 w-36" rounded="md" />
          <Skeleton className="h-10 w-full" rounded="xl" />
          <div className="space-y-2.5 border-t border-line pt-4">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-20" rounded="md" />
              <Skeleton className="h-4 w-16" rounded="md" />
            </div>
            <div className="flex justify-between border-t border-line pt-3">
              <Skeleton className="h-5 w-16" rounded="md" />
              <Skeleton className="h-5 w-20" rounded="md" />
            </div>
          </div>
          <Skeleton className="h-11 w-full" rounded="xl" />
        </div>
      </div>
    </div>
  );
}

function CartContent() {
  const router = useRouter();
  const { user } = useAuth();

  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [couponCode, setCouponCode] = useState("");
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponResult, setCouponResult] =
    useState<CouponValidationResult | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const revalidateAppliedCoupon = useCallback(
    async (code: string, hasItems: boolean) => {
      if (!hasItems) {
        setCouponResult(null);
        setCouponError(null);
        return;
      }
      try {
        const validated = await couponService.validateCoupon(code);
        setCouponResult(validated);
        setCouponError(null);
      } catch (err) {
        setCouponResult(null);
        setCouponError(getErrorMessage(err, "Coupon is no longer valid"));
      }
    },
    []
  );

  const fetchCart = useCallback(
    async (appliedCode?: string) => {
      try {
        setLoading(true);
        setError(null);
        const data = await cartService.getCart();
        setCart(data);
        if (appliedCode) {
          await revalidateAppliedCoupon(appliedCode, data.items.length > 0);
        }
      } catch (err) {
        const message = getErrorMessage(err, "Could not load your cart");
        setError(message);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    },
    [revalidateAppliedCoupon]
  );

  useEffect(() => {
    if (user) {
      fetchCart();
    }
  }, [user, fetchCart]);

  const refreshCartAfterMutation = async () => {
    const updated = await cartService.getCart();
    setCart(updated);
    notifyCartUpdated();
    if (couponResult) {
      await revalidateAppliedCoupon(
        couponResult.code,
        updated.items.length > 0
      );
    }
  };

  const handleUpdateQuantity = async (id: string, quantity: number) => {
    if (quantity < 1) return;
    try {
      setUpdatingId(id);
      await cartService.updateCartItem(id, quantity);
      await refreshCartAfterMutation();
      toast.success("Cart updated");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update item quantity"));
      try {
        await refreshCartAfterMutation();
      } catch {
        // Ignore follow-up refresh error
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveItem = async (id: string) => {
    try {
      setRemovingId(id);
      await cartService.removeCartItem(id);
      await refreshCartAfterMutation();
      toast.success("Removed from cart");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not remove item"));
    } finally {
      setRemovingId(null);
    }
  };

  const handleClearCart = async () => {
    try {
      setClearing(true);
      await cartService.clearCart();
      setCart({ items: [], subtotal: 0, itemCount: 0 });
      setCouponResult(null);
      setCouponError(null);
      setCouponCode("");
      notifyCartUpdated();
      setConfirmClearOpen(false);
      toast.success("Cart cleared");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not clear cart"));
    } finally {
      setClearing(false);
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = couponCode.trim();
    if (!trimmed) {
      setCouponError("Enter a coupon code to apply.");
      return;
    }

    try {
      setValidatingCoupon(true);
      setCouponError(null);
      const result = await couponService.validateCoupon(trimmed);
      setCouponResult(result);
      setCouponCode(result.code);
      toast.success(`Coupon ${result.code} applied`);
    } catch (err) {
      setCouponResult(null);
      setCouponError(getErrorMessage(err, "Coupon code could not be applied"));
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponResult(null);
    setCouponError(null);
    setCouponCode("");
  };

  const handleProceedToCheckout = () => {
    if (couponResult) {
      router.push(`/checkout?coupon=${encodeURIComponent(couponResult.code)}`);
    } else {
      router.push("/checkout");
    }
  };

  if (loading) {
    return <CartSkeleton />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[{ label: "Home", href: "/" }, { label: "Cart" }]}
          title="Your cart"
        />
        <div className="mx-auto max-w-xl rounded-2xl border border-line bg-tile p-6">
          <div className="flex items-start gap-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Could not load your cart</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="primary"
              onClick={() => fetchCart(couponResult?.code)}
            >
              Try again
            </Button>
            <LinkButton href="/products" variant="secondary">
              Browse products
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  const items = cart?.items ?? [];
  if (!cart || items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[{ label: "Home", href: "/" }, { label: "Cart" }]}
          title="Your cart"
        />
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title="Your cart is empty"
          description="Browse the catalog and add items to your cart when you are ready."
          action={
            <LinkButton href="/products" variant="primary">
              Browse products
            </LinkButton>
          }
        />
      </div>
    );
  }

  const hasUnavailableItems = items.some((item) => !item.available);
  const displaySubtotal = couponResult ? couponResult.subtotal : cart.subtotal;
  const displayDiscount = couponResult ? couponResult.discount : 0;
  const displayTotal = couponResult ? couponResult.total : cart.subtotal;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Cart" }]}
        title="Your cart"
        count={cart.itemCount}
      />

      {hasUnavailableItems && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-bad/25 bg-bad-soft px-4 py-3.5 text-sm text-bad"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Some items in your cart are unavailable or exceed current stock.
            Lower their quantity or remove them before checking out.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Line items */}
        <section
          aria-label="Cart items"
          className="lg:col-span-8 overflow-hidden rounded-2xl border border-line bg-tile"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <span className="text-sm font-medium text-ink-soft tabular-nums">
              {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
            </span>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-bad hover:bg-bad-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear cart</span>
            </button>
          </div>

          <ul className="divide-y divide-line">
            {items.map((item) => {
              const productHref = `/products/${item.product.slug || item.product.id}`;
              const isBusy =
                updatingId === item.id || removingId === item.id;

              return (
                <li
                  key={item.id}
                  className={clsx(
                    "p-4 sm:p-5",
                    !item.available && "bg-bad-soft/20"
                  )}
                >
                  <div className="flex gap-3.5 sm:gap-5">
                    <Link
                      href={productHref}
                      className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                    >
                      <div className="h-20 w-20 sm:h-24 sm:w-24">
                        <ImageTile
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          padding="sm"
                          rounded="xl"
                          sizes="(max-width: 640px) 80px, 96px"
                          className="border border-line"
                        />
                      </div>
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={productHref}
                            className="line-clamp-2 text-sm font-semibold text-ink hover:text-cobalt sm:text-base rounded-sm"
                          >
                            {item.product.name}
                          </Link>
                          {item.variant && (
                            <p className="mt-0.5 text-xs text-ink-soft">
                              {item.variant.name}
                            </p>
                          )}
                          <p className="mt-1 text-xs tabular-nums text-ink-soft">
                            {formatPrice(item.unitPrice)} each
                          </p>
                        </div>

                        <p className="shrink-0 text-sm font-semibold tabular-nums text-ink sm:text-base">
                          {formatPrice(item.lineTotal)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <QuantityStepper
                          value={item.quantity}
                          min={1}
                          max={!item.available ? item.quantity : undefined}
                          disabled={isBusy}
                          size="sm"
                          label={`Quantity for ${item.product.name}`}
                          onChange={(nextQty) =>
                            handleUpdateQuantity(item.id, nextQty)
                          }
                        />

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={isBusy}
                          aria-label={`Remove ${item.product.name} from cart`}
                          className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-ink-soft hover:bg-bad-soft hover:text-bad disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {removingId === item.id ? "Removing..." : "Remove"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {!item.available && (
                    <div
                      role="status"
                      className="mt-3.5 flex items-start gap-2 rounded-xl border border-bad/20 bg-bad-soft px-3 py-2 text-xs font-medium text-bad"
                    >
                      <AlertCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {item.quantity > 1
                          ? "This item is unavailable or exceeds available stock. Lower the quantity or remove it to check out."
                          : "This item is currently unavailable or out of stock. Remove it to continue to checkout."}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Sticky summary panel */}
        <aside
          aria-label="Order summary"
          className="lg:col-span-4 rounded-2xl border border-line bg-tile p-5 sm:p-6 lg:sticky lg:top-24"
        >
          <h2 className="font-display text-lg font-semibold text-ink">
            Order summary
          </h2>

          <CouponField
            code={couponCode}
            onCodeChange={(value) => {
              setCouponCode(value);
              if (couponError) setCouponError(null);
            }}
            onApply={handleApplyCoupon}
            onRemove={handleRemoveCoupon}
            appliedCoupon={couponResult}
            error={couponError}
            loading={validatingCoupon}
            className="mt-4"
          />

          <div className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
            <div className="flex items-center justify-between text-ink-soft">
              <span>Subtotal</span>
              <span className="font-medium tabular-nums text-ink">
                {formatPrice(displaySubtotal)}
              </span>
            </div>

            {couponResult && displayDiscount > 0 && (
              <div className="flex items-center justify-between text-ok">
                <span>Discount ({couponResult.code})</span>
                <span className="font-medium tabular-nums">
                  -{formatPrice(displayDiscount)}
                </span>
              </div>
            )}

            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <span className="font-semibold text-ink">Total</span>
              <span className="font-display text-xl font-bold tabular-nums text-ink">
                {formatPrice(displayTotal)}
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            disabled={hasUnavailableItems}
            onClick={handleProceedToCheckout}
            className="mt-5"
          >
            Checkout
          </Button>

          {hasUnavailableItems && (
            <p className="mt-2 text-center text-xs font-medium text-bad">
              Remove or update unavailable items to continue.
            </p>
          )}

          <LinkButton
            href="/products"
            variant="ghost"
            fullWidth
            className="mt-2"
          >
            Continue shopping
          </LinkButton>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearCart}
        title="Clear cart"
        message="This removes all items from your cart. You can add them again later from the catalog."
        confirmLabel="Clear cart"
        variant="danger"
        loading={clearing}
      />
    </div>
  );
}

export default function CartPage() {
  return (
    <ProtectedRoute>
      <CartContent />
    </ProtectedRoute>
  );
}
