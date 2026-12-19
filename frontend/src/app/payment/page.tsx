"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Radio, RadioGroup } from "@headlessui/react";
import clsx from "clsx";
import { AlertCircle, CreditCard, ShieldCheck } from "lucide-react";
import { toast } from "react-hot-toast";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import CheckoutStepper from "@/components/checkout/CheckoutStepper";
import Badge, { StatusBadge } from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { orderService } from "@/services/order.service";
import { paymentService } from "@/services/payment.service";
import { Order } from "@/types/order";

function PaymentSkeleton() {
  return (
    <div
      className="mx-auto max-w-3xl px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="Loading payment details"
    >
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-36" rounded="full" />
        <Skeleton className="h-8 w-36" rounded="lg" />
      </div>
      <Skeleton className="mb-6 h-14 w-full" rounded="2xl" />
      <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-36" rounded="md" />
          <Skeleton className="h-6 w-20" rounded="full" />
        </div>
        <div className="space-y-3 border-t border-line pt-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex justify-between">
              <Skeleton className="h-4 w-24" rounded="md" />
              <Skeleton className="h-4 w-28" rounded="md" />
            </div>
          ))}
        </div>
        <Skeleton className="h-20 w-full" rounded="2xl" />
        <Skeleton className="h-11 w-full" rounded="xl" />
      </div>
    </div>
  );
}

function PaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const orderId = searchParams.get("orderId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("paypal");

  const fetchOrderDetails = useCallback(async () => {
    if (!orderId) return;
    try {
      setLoading(true);
      setError(null);
      const orderData = await orderService.getOrderById(orderId);
      setOrder(orderData);
    } catch (err) {
      const message = getErrorMessage(err, "Could not load order details");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!user) return;
    if (!orderId) {
      toast.error("No order found");
      router.push("/orders");
      return;
    }
    fetchOrderDetails();
  }, [user, orderId, fetchOrderDetails, router]);

  const handlePaypalPayment = async () => {
    if (!orderId) return;

    try {
      setProcessingPayment(true);
      const result = await paymentService.initiatePayment(orderId);
      if (result.approvalUrl) {
        window.location.href = result.approvalUrl;
      } else {
        throw new Error("Could not retrieve PayPal approval link");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Payment initiation failed"));
      setProcessingPayment(false);
    }
  };

  if (loading) {
    return <PaymentSkeleton />;
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Orders", href: "/orders" },
            { label: "Payment" },
          ]}
          title="Payment"
        />
        <div className="rounded-2xl border border-line bg-tile p-6">
          <div className="flex items-start gap-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Could not load order</p>
              <p className="mt-1">
                {error || "We could not find this order. Open your orders list to check its status."}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {orderId && (
              <Button
                type="button"
                variant="primary"
                onClick={fetchOrderDetails}
              >
                Try again
              </Button>
            )}
            <LinkButton href="/orders" variant="secondary">
              View orders
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  const isPayable = order.status === "pending";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Orders", href: "/orders" },
          { label: `Order #${order.orderNumber}`, href: `/orders/${order.id}` },
          { label: "Payment" },
        ]}
        title="Payment"
        description={`Complete payment for order #${order.orderNumber}.`}
      />

      <CheckoutStepper currentStep={3} className="mb-6" />

      <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-6">
        {/* Order summary */}
        <section aria-labelledby="payment-summary-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="payment-summary-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              Order summary
            </h2>
            <StatusBadge status={order.status} />
          </div>

          <dl className="mt-4 divide-y divide-line rounded-xl border border-line bg-paper px-4 text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-ink-soft">Order number</dt>
              <dd className="font-semibold tabular-nums text-ink">
                #{order.orderNumber}
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="shrink-0 text-ink-soft">Order ID</dt>
              <dd className="break-all text-right font-mono text-xs text-ink-soft">
                {order.id}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd className="font-medium tabular-nums text-ink">
                {formatPrice(order.subtotal)}
              </dd>
            </div>

            {order.discountTotal > 0 && (
              <div className="flex items-center justify-between gap-4 py-3 text-ok">
                <dt>
                  Discount
                  {order.couponCode ? ` (${order.couponCode})` : ""}
                </dt>
                <dd className="font-medium tabular-nums">
                  -{formatPrice(order.discountTotal)}
                </dd>
              </div>
            )}

            

            <div className="flex items-baseline justify-between gap-4 py-3.5">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-display text-xl font-bold tabular-nums text-ink">
                {formatPrice(order.totalPrice)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Payment method or status block */}
        {!isPayable ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-warn/25 bg-warn-soft px-4 py-3.5 text-sm text-warn"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              This order cannot be paid because its current status is{" "}
              <strong className="font-semibold">{order.status}</strong>.
            </span>
          </div>
        ) : (
          <section aria-labelledby="payment-method-heading">
            <h2
              id="payment-method-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              Payment method
            </h2>

            <RadioGroup
              value={paymentMethod}
              onChange={setPaymentMethod}
              aria-label="Payment method"
              className="mt-3 space-y-3"
            >
              <Radio
                value="paypal"
                className={clsx(
                  "group flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2",
                  "border-line bg-tile data-[checked]:border-cobalt data-[checked]:bg-cobalt-soft/35"
                )}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-tile group-data-[checked]:border-cobalt group-data-[checked]:bg-cobalt"
                >
                  <span className="h-2 w-2 rounded-full bg-white opacity-0 group-data-[checked]:opacity-100" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                      <CreditCard
                        className="h-4 w-4 text-cobalt"
                        aria-hidden="true"
                      />
                      <span>PayPal</span>
                    </span>
                    <Badge variant="info">Recommended</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">
                    You will be redirected to PayPal to authorize payment and
                    return here for confirmation.
                  </p>
                </div>
              </Radio>
            </RadioGroup>
          </section>
        )}

        <div className="space-y-2 border-t border-line pt-5">
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            loading={processingPayment}
            disabled={processingPayment || !isPayable}
            onClick={handlePaypalPayment}
          >
            Pay now
          </Button>

          <LinkButton
            href={`/orders/${order.id}`}
            variant="ghost"
            fullWidth
          >
            View order details
          </LinkButton>

          <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-ink-soft">
            <ShieldCheck className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
            <span>Protected by PayPal checkout</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<PaymentSkeleton />}>
        <PaymentContent />
      </Suspense>
    </ProtectedRoute>
  );
}
