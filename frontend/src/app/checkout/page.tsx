"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { AlertCircle, ShoppingBag } from "lucide-react";
import { toast } from "react-hot-toast";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import CouponField from "@/components/cart/CouponField";
import { notifyCartUpdated } from "@/components/cart/cartEvents";
import AddressStep, {
  AddressFormErrors,
} from "@/components/checkout/AddressStep";
import CheckoutStepper from "@/components/checkout/CheckoutStepper";
import ReviewStep from "@/components/checkout/ReviewStep";
import Button, { LinkButton } from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ImageTile from "@/components/ui/ImageTile";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { addressService } from "@/services/address.service";
import { cartService } from "@/services/cart.service";
import { couponService } from "@/services/coupon.service";
import { orderService } from "@/services/order.service";
import { Address, CreateAddressInput } from "@/types/address";
import { Cart } from "@/types/cart";
import { CouponValidationResult } from "@/types/coupon";

const EMPTY_ADDRESS_FORM: CreateAddressInput = {
  fullName: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  isDefault: false,
};

function validateAddressForm(form: CreateAddressInput): AddressFormErrors {
  const errors: AddressFormErrors = {};
  if (!form.fullName.trim()) errors.fullName = "Full name is required.";
  if (!form.phone.trim()) errors.phone = "Phone number is required.";
  if (!form.line1.trim()) errors.line1 = "Street address is required.";
  if (!form.city.trim()) errors.city = "City is required.";
  if (!form.state.trim()) errors.state = "State or province is required.";
  if (!form.postalCode.trim()) errors.postalCode = "Postal code is required.";
  if (!form.country.trim()) errors.country = "Country is required.";
  return errors;
}

function CheckoutSkeleton() {
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="Loading checkout"
    >
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-36" rounded="full" />
        <Skeleton className="h-8 w-40" rounded="lg" />
      </div>

      <Skeleton className="mb-6 h-14 w-full" rounded="2xl" />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-8 rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-40" rounded="md" />
            <Skeleton className="h-9 w-36" rounded="xl" />
          </div>
          <Skeleton className="h-28 w-full" rounded="2xl" />
          <Skeleton className="h-28 w-full" rounded="2xl" />
          <div className="flex justify-end border-t border-line pt-4">
            <Skeleton className="h-11 w-44" rounded="xl" />
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-4">
          <Skeleton className="h-6 w-36" rounded="md" />
          <div className="space-y-3">
            {[0, 1].map((idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 shrink-0" rounded="xl" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-3/4" rounded="md" />
                  <Skeleton className="h-3 w-16" rounded="full" />
                </div>
                <Skeleton className="h-4 w-14" rounded="md" />
              </div>
            ))}
          </div>
          <Skeleton className="h-10 w-full" rounded="xl" />
          <div className="space-y-2 border-t border-line pt-4">
            <Skeleton className="h-4 w-full" rounded="md" />
            <Skeleton className="h-6 w-full" rounded="md" />
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const initialCoupon = searchParams.get("coupon")?.trim() || "";

  const [step, setStep] = useState<1 | 2>(1);
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [addressForm, setAddressForm] =
    useState<CreateAddressInput>(EMPTY_ADDRESS_FORM);
  const [addressErrors, setAddressErrors] = useState<AddressFormErrors>({});
  const [savingAddress, setSavingAddress] = useState(false);

  const [couponCode, setCouponCode] = useState(initialCoupon);
  const [couponResult, setCouponResult] =
    useState<CouponValidationResult | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  const validateCouponCode = useCallback(async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) {
      setCouponResult(null);
      setCouponError(null);
      return;
    }
    try {
      setValidatingCoupon(true);
      setCouponError(null);
      const res = await couponService.validateCoupon(trimmed);
      setCouponResult(res);
      setCouponCode(res.code);
    } catch (err) {
      setCouponResult(null);
      setCouponError(getErrorMessage(err, "Coupon code could not be applied"));
    } finally {
      setValidatingCoupon(false);
    }
  }, []);

  const loadCheckoutData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cartData, addressList] = await Promise.all([
        cartService.getCart(),
        addressService.getAddresses(),
      ]);

      setCart(cartData);
      setAddresses(addressList);

      const defaultAddress =
        addressList.find((addr) => addr.isDefault) ?? addressList[0];
      setSelectedAddressId(defaultAddress?.id ?? "");
      setShowNewAddressForm(addressList.length === 0);

      if (initialCoupon && cartData.items.length > 0) {
        await validateCouponCode(initialCoupon);
      }
    } catch (err) {
      const message = getErrorMessage(err, "Could not load checkout details");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [initialCoupon, validateCouponCode]);

  useEffect(() => {
    if (user) {
      loadCheckoutData();
    }
  }, [user, loadCheckoutData]);

  const refetchCartAfterConflict = async () => {
    try {
      const updatedCart = await cartService.getCart();
      setCart(updatedCart);
      notifyCartUpdated();
      if (couponResult && updatedCart.items.length > 0) {
        await validateCouponCode(couponResult.code);
      } else if (updatedCart.items.length === 0) {
        setCouponResult(null);
      }
    } catch {
      // Best-effort refetch after 409 conflict
    }
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateAddressForm(addressForm);
    if (Object.keys(validationErrors).length > 0) {
      setAddressErrors(validationErrors);
      return;
    }

    const payload: CreateAddressInput = {
      fullName: addressForm.fullName.trim(),
      phone: addressForm.phone.trim(),
      line1: addressForm.line1.trim(),
      ...(addressForm.line2?.trim()
        ? { line2: addressForm.line2.trim() }
        : {}),
      city: addressForm.city.trim(),
      state: addressForm.state.trim(),
      postalCode: addressForm.postalCode.trim(),
      country: addressForm.country.trim(),
      isDefault: Boolean(addressForm.isDefault),
    };

    try {
      setSavingAddress(true);
      const created = await addressService.createAddress(payload);
      setAddresses((prev) => {
        const normalized = created.isDefault
          ? prev.map((a) => ({ ...a, isDefault: false }))
          : prev;
        return [created, ...normalized];
      });
      setSelectedAddressId(created.id);
      setAddressForm(EMPTY_ADDRESS_FORM);
      setAddressErrors({});
      setShowNewAddressForm(false);
      toast.success("Address saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save address"));
    } finally {
      setSavingAddress(false);
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = couponCode.trim();
    if (!trimmed) {
      setCouponError("Enter a coupon code to apply.");
      return;
    }
    await validateCouponCode(trimmed);
  };

  const handleRemoveCoupon = () => {
    setCouponResult(null);
    setCouponError(null);
    setCouponCode("");
  };

  const handleContinueToReview = () => {
    if (!selectedAddressId) {
      toast.error("Select or save a shipping address to continue");
      return;
    }
    setStep(2);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error("Select or save a shipping address to continue");
      setStep(1);
      return;
    }

    try {
      setPlacingOrder(true);
      const order = await orderService.createOrder({
        addressId: selectedAddressId,
        ...(couponResult ? { couponCode: couponResult.code } : {}),
      });
      notifyCartUpdated();
      router.push(`/payment?orderId=${order.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create order"));
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        await refetchCartAfterConflict();
      }
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return <CheckoutSkeleton />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Cart", href: "/cart" },
            { label: "Checkout" },
          ]}
          title="Checkout"
        />
        <div className="mx-auto max-w-xl rounded-2xl border border-line bg-tile p-6">
          <div className="flex items-start gap-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Could not load checkout</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" variant="primary" onClick={loadCheckoutData}>
              Try again
            </Button>
            <LinkButton href="/cart" variant="secondary">
              Return to cart
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Cart", href: "/cart" },
            { label: "Checkout" },
          ]}
          title="Checkout"
        />
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title="Your cart is empty"
          description="Add items to your cart before checking out."
          action={
            <LinkButton href="/products" variant="primary">
              Browse products
            </LinkButton>
          }
        />
      </div>
    );
  }

  const hasUnavailableItems = cart.items.some((item) => !item.available);
  const selectedAddress = addresses.find((a) => a.id === selectedAddressId);
  const displaySubtotal = couponResult ? couponResult.subtotal : cart.subtotal;
  const displayDiscount = couponResult ? couponResult.discount : 0;
  const displayTotal = couponResult ? couponResult.total : cart.subtotal;

  const canAdvanceFromStep1 =
    Boolean(selectedAddressId) && !showNewAddressForm && !hasUnavailableItems;
  const canPlaceOrder =
    Boolean(selectedAddressId) && !hasUnavailableItems && !placingOrder;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Cart", href: "/cart" },
          { label: "Checkout" },
        ]}
        title="Checkout"
        description="Choose a shipping address, review your order, and continue to PayPal."
      />

      <CheckoutStepper
        currentStep={step}
        onStepClick={(target) => {
          if (target === 1 && step === 2 && !placingOrder) {
            setStep(1);
          }
        }}
        className="mb-6"
      />

      {hasUnavailableItems && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft px-4 py-3.5 text-sm text-bad"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              Some items in your cart are unavailable or out of stock. Update
              your cart before placing this order.
            </span>
          </div>
          <LinkButton href="/cart" variant="secondary" size="sm">
            Return to cart
          </LinkButton>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Main step content */}
        <div className="lg:col-span-8">
          {step === 1 ? (
            <AddressStep
              addresses={addresses}
              selectedAddressId={selectedAddressId}
              onSelectAddress={setSelectedAddressId}
              showNewAddressForm={showNewAddressForm}
              onToggleNewAddressForm={(show) => {
                setShowNewAddressForm(show);
                if (!show) setAddressErrors({});
              }}
              addressForm={addressForm}
              onAddressFormChange={setAddressForm}
              addressErrors={addressErrors}
              onClearAddressError={(field) =>
                setAddressErrors((prev) =>
                  prev[field] ? { ...prev, [field]: undefined } : prev
                )
              }
              savingAddress={savingAddress}
              onSaveNewAddress={handleSaveNewAddress}
              onContinueToReview={handleContinueToReview}
              hasUnavailableItems={hasUnavailableItems}
            />
          ) : (
            <ReviewStep
              selectedAddress={selectedAddress}
              items={cart.items}
              placingOrder={placingOrder}
              hasUnavailableItems={hasUnavailableItems}
              onBackToAddress={() => setStep(1)}
              onPlaceOrder={handlePlaceOrder}
            />
          )}
        </div>

        {/* Sticky summary panel */}
        <aside
          aria-label="Order summary"
          className="lg:col-span-4 rounded-2xl border border-line bg-tile p-5 sm:p-6 lg:sticky lg:top-24"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">
              Order summary
            </h2>
            <span className="text-xs font-medium tabular-nums text-ink-soft">
              {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
            </span>
          </div>

          <ul className="mt-4 max-h-60 divide-y divide-line overflow-y-auto pr-1">
            {cart.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="h-12 w-12 shrink-0">
                    <ImageTile
                      src={item.product.imageUrl}
                      alt={item.product.name}
                      padding="sm"
                      rounded="xl"
                      sizes="48px"
                      className="border border-line"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-medium text-ink">
                      {item.product.name}
                    </p>
                    {item.variant && (
                      <p className="truncate text-xs text-ink-soft">
                        {item.variant.name}
                      </p>
                    )}
                    <p className="text-xs tabular-nums text-ink-soft">
                      Qty {item.quantity}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-medium tabular-nums text-ink">
                  {formatPrice(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>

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
            className="mt-4 border-t border-line pt-4"
          />

          <div className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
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

          <div className="mt-5 hidden lg:block">
            {step === 1 ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                disabled={!canAdvanceFromStep1}
                onClick={handleContinueToReview}
              >
                Continue to review
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                loading={placingOrder}
                disabled={!canPlaceOrder}
                onClick={handlePlaceOrder}
              >
                Continue to payment
              </Button>
            )}
          </div>

          <LinkButton
            href="/cart"
            variant="ghost"
            fullWidth
            className="mt-2"
          >
            Return to cart
          </LinkButton>
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutContent />
      </Suspense>
    </ProtectedRoute>
  );
}
