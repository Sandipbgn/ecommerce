"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { notifyCartUpdated } from "@/components/cart/cartEvents";
import { StatusBadge } from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { orderService } from "@/services/order.service";
import { paymentService } from "@/services/payment.service";
import { Payment } from "@/types/payment";

function PaymentSuccessSkeleton() {
  return (
    <div
      className="mx-auto max-w-2xl px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="Confirming payment"
    >
      <div className="rounded-2xl border border-line bg-tile p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center space-y-3">
          <Skeleton className="h-12 w-12" rounded="2xl" />
          <Skeleton className="h-7 w-48" rounded="lg" />
          <Skeleton className="h-4 w-64" rounded="md" />
        </div>
        <div className="space-y-3 rounded-xl border border-line bg-paper p-4">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="flex justify-between">
              <Skeleton className="h-4 w-24" rounded="md" />
              <Skeleton className="h-4 w-32" rounded="md" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-10 flex-1" rounded="xl" />
          <Skeleton className="h-10 flex-1" rounded="xl" />
        </div>
      </div>
    </div>
  );
}

function PaymentSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const token = searchParams.get("token");
  const orderIdParam = searchParams.get("orderId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [orderNumber, setOrderNumber] = useState<number | null>(null);

  const verifyAndCapturePayment = useCallback(async () => {
    if (!orderIdParam && !token) return;

    try {
      setLoading(true);
      setError(null);

      let finalPayment: Payment;
      if (orderIdParam) {
        finalPayment = await paymentService.capturePayment(orderIdParam);
      } else {
        const statusPayment = await paymentService.getPaymentStatus(token!);
        if (statusPayment.status === "completed") {
          finalPayment = statusPayment;
        } else if (statusPayment.status === "failed") {
          throw new Error("Payment failed or was declined.");
        } else {
          finalPayment = await paymentService.capturePayment(
            statusPayment.orderId
          );
        }
      }

      setPayment(finalPayment);

      if (finalPayment.order?.orderNumber) {
        setOrderNumber(finalPayment.order.orderNumber);
      } else {
        try {
          const order = await orderService.getOrderById(finalPayment.orderId);
          setOrderNumber(order.orderNumber);
        } catch {
          // Order summary fallback is optional when payment succeeded
        }
      }

      notifyCartUpdated();
      toast.success("Payment confirmed");
    } catch (err) {
      const message = getErrorMessage(
        err,
        "Could not verify payment. Check your orders page or try again."
      );
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [orderIdParam, token]);

  useEffect(() => {
    if (!user) return;
    if (!orderIdParam && !token) {
      toast.error("Invalid payment reference");
      router.push("/orders");
      return;
    }
    verifyAndCapturePayment();
  }, [user, orderIdParam, token, router, verifyAndCapturePayment]);

  if (loading) {
    return <PaymentSuccessSkeleton />;
  }

  if (error || !payment) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <PageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Orders", href: "/orders" },
            { label: "Payment status" },
          ]}
          title="Payment verification"
        />
        <div className="rounded-2xl border border-line bg-tile p-6">
          <div className="flex items-start gap-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Could not verify payment</p>
              <p className="mt-1">
                {error ||
                  "Check your orders list to confirm whether payment completed."}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="primary"
              onClick={verifyAndCapturePayment}
            >
              Try again
            </Button>
            <LinkButton href="/orders" variant="secondary">
              View orders
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  const referenceId =
    payment.captureId || payment.paypalOrderId || payment.transactionId;
  const displayOrderNumber = orderNumber ?? payment.order?.orderNumber;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-line bg-tile p-6 sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-ok-soft text-ok">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Payment confirmed
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Your order is confirmed and is now being prepared.
          </p>
        </div>

        <dl className="mt-6 divide-y divide-line rounded-xl border border-line bg-paper px-4 text-sm">
          {displayOrderNumber && (
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-ink-soft">Order number</dt>
              <dd className="font-semibold tabular-nums text-ink">
                #{displayOrderNumber}
              </dd>
            </div>
          )}

          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="shrink-0 text-ink-soft">Order ID</dt>
            <dd className="break-all text-right font-mono text-xs text-ink-soft">
              {payment.orderId}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="shrink-0 text-ink-soft">Payment ID</dt>
            <dd className="break-all text-right font-mono text-xs text-ink-soft">
              {payment.id}
            </dd>
          </div>

          {referenceId && (
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="shrink-0 text-ink-soft">Transaction ID</dt>
              <dd className="break-all text-right font-mono text-xs text-ink-soft">
                {referenceId}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-ink-soft">Amount paid</dt>
            <dd className="font-semibold tabular-nums text-ink">
              {formatPrice(payment.amount)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-ink-soft">Status</dt>
            <dd>
              <StatusBadge status={payment.status} />
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <LinkButton
            href={`/orders/${payment.orderId}`}
            variant="primary"
            className="flex-1"
          >
            View order details
          </LinkButton>
          <LinkButton
            href="/orders"
            variant="secondary"
            className="flex-1"
          >
            View orders
          </LinkButton>
          <LinkButton href="/" variant="ghost" className="flex-1">
            Continue shopping
          </LinkButton>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<PaymentSuccessSkeleton />}>
        <PaymentSuccessContent />
      </Suspense>
    </ProtectedRoute>
  );
}
