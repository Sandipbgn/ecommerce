"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import clsx from "clsx";
import {
  ArrowLeft,
  CreditCard,
  MapPin,
  Package,
  Phone,
} from "lucide-react";
import { toast } from "react-hot-toast";
import AccountShell from "@/components/account/AccountShell";
import { OrderDetailSkeleton } from "@/components/account/AccountSkeletons";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ImageTile,
  LinkButton,
  PageHeader,
  StatusBadge,
  getStatusMeta,
} from "@/components/ui";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { orderService } from "@/services/order.service";
import { Order } from "@/types/order";

function OrderDetailContent() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrderDetails = useCallback(async () => {
    if (!orderId) {
      setError("Invalid order ID.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const orderData = await orderService.getOrderById(orderId);
      setOrder(orderData);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load order details.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrderDetails();
  }, [fetchOrderDetails]);

  const handleCancelOrder = async () => {
    if (!order) return;
    try {
      setCancelling(true);
      const updated = await orderService.cancelOrder(order.id);
      setCancelOpen(false);
      toast.success("Order cancelled");
      if (updated.items && updated.statusHistory) {
        setOrder(updated);
      } else {
        await fetchOrderDetails();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not cancel order."));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <AccountShell>
        <OrderDetailSkeleton />
      </AccountShell>
    );
  }

  if (error || !order) {
    return (
      <AccountShell>
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title="Unable to load order"
          description={
            error ?? "This order could not be found. Return to your orders list."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="secondary" onClick={fetchOrderDetails}>
                Try again
              </Button>
              <LinkButton href="/orders" variant="primary">
                Back to orders
              </LinkButton>
            </div>
          }
        />
      </AccountShell>
    );
  }

  const items = order.items ?? [];
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const statusHistory = [...(order.statusHistory ?? [])].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const payments = [...(order.payments ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <AccountShell>
      <div className="mb-3">
        <Link
          href="/orders"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-cobalt motion-safe:transition-colors rounded-lg"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to orders</span>
        </Link>
      </div>

      <PageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Orders", href: "/orders" },
          { label: `#${order.orderNumber}` },
        ]}
        title={`Order #${order.orderNumber}`}
        badge={<StatusBadge status={order.status} />}
        description={`Placed on ${format(
          new Date(order.createdAt),
          "MMMM d, yyyy 'at' h:mm a"
        )}`}
        actions={
          order.status === "pending" ? (
            <>
              <LinkButton
                href={`/payment?orderId=${order.id}`}
                variant="accent"
                leftIcon={<CreditCard className="h-4 w-4" aria-hidden="true" />}
              >
                Pay now
              </LinkButton>
              <Button
                type="button"
                variant="danger"
                onClick={() => setCancelOpen(true)}
              >
                Cancel order
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary column: items + payment history */}
        <div className="space-y-6 min-w-0">
          {/* Items panel */}
          <section
            aria-labelledby="order-items-heading"
            className="overflow-hidden rounded-2xl border border-line bg-tile"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
              <h2
                id="order-items-heading"
                className="font-display text-lg font-semibold text-ink"
              >
                Order items
              </h2>
              <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-soft">
                {totalQuantity} {totalQuantity === 1 ? "item" : "items"}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-soft">
                No line items recorded for this order.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((item) => {
                  const productHref = `/products/${item.productId}`;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                    >
                      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                        <Link
                          href={productHref}
                          className="h-16 w-16 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                        >
                          <ImageTile
                            src={item.imageUrl}
                            alt={item.name}
                            padding="sm"
                            rounded="xl"
                            sizes="64px"
                            className="border border-line"
                          />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={productHref}
                            className="text-sm font-semibold text-ink hover:text-cobalt motion-safe:transition-colors sm:text-base rounded-sm"
                          >
                            {item.name}
                          </Link>
                          {item.variantName && (
                            <p className="mt-0.5 text-xs text-ink-soft">
                              Variant: {item.variantName}
                            </p>
                          )}
                          {item.sku && (
                            <p className="mt-0.5 font-mono text-xs text-ink-soft">
                              SKU: {item.sku}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between gap-4 border-t border-line/60 pt-2.5 sm:flex-col sm:items-end sm:gap-0.5 sm:border-t-0 sm:pt-0 shrink-0">
                        <span className="text-xs tabular-nums text-ink-soft">
                          {formatPrice(item.unitPrice)} × {item.quantity}
                        </span>
                        <span className="font-semibold tabular-nums text-ink">
                          {formatPrice(item.lineTotal)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Payment history panel */}
          <section
            aria-labelledby="payment-history-heading"
            className="overflow-hidden rounded-2xl border border-line bg-tile"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2
                id="payment-history-heading"
                className="font-display text-lg font-semibold text-ink"
              >
                Payment history
              </h2>
              {order.status === "pending" && payments.length === 0 && (
                <LinkButton
                  href={`/payment?orderId=${order.id}`}
                  variant="accent"
                  size="sm"
                  leftIcon={
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                  }
                >
                  Pay now
                </LinkButton>
              )}
            </div>

            {payments.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-soft">
                No payment attempts recorded for this order yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {payments.map((payment) => (
                  <li key={payment.id} className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StatusBadge status={payment.status} />
                        <span className="text-sm text-ink-soft">
                          {format(
                            new Date(payment.createdAt),
                            "MMM d, yyyy 'at' h:mm a"
                          )}
                        </span>
                      </div>
                      <span className="font-semibold tabular-nums text-ink">
                        {formatPrice(payment.amount)}
                      </span>
                    </div>

                    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-xl bg-paper p-3 text-xs text-ink-soft sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="inline">Payment ID: </dt>
                        <dd className="inline font-mono break-all text-ink">
                          {payment.id}
                        </dd>
                      </div>
                      {payment.paypalOrderId && (
                        <div className="min-w-0">
                          <dt className="inline">PayPal order: </dt>
                          <dd className="inline font-mono break-all text-ink">
                            {payment.paypalOrderId}
                          </dd>
                        </div>
                      )}
                      {payment.captureId && (
                        <div className="min-w-0">
                          <dt className="inline">Capture ID: </dt>
                          <dd className="inline font-mono break-all text-ink">
                            {payment.captureId}
                          </dd>
                        </div>
                      )}
                      {payment.transactionId && (
                        <div className="min-w-0">
                          <dt className="inline">Transaction ID: </dt>
                          <dd className="inline font-mono break-all text-ink">
                            {payment.transactionId}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Secondary column: totals, shipping address, vertical status timeline */}
        <aside className="space-y-6 min-w-0">
          {/* Totals panel */}
          <section
            aria-labelledby="order-summary-heading"
            className="rounded-2xl border border-line bg-tile p-5"
          >
            <h2
              id="order-summary-heading"
              className="font-display text-base font-semibold text-ink"
            >
              Order summary
            </h2>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Subtotal</dt>
                <dd className="tabular-nums text-ink">
                  {formatPrice(order.subtotal)}
                </dd>
              </div>

              {(order.discountTotal > 0 || order.couponCode) && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex flex-wrap items-center gap-1.5 text-ink-soft">
                    <span>Discount</span>
                    {order.couponCode && (
                      <Badge variant="deal">{order.couponCode}</Badge>
                    )}
                  </dt>
                  <dd className="font-medium tabular-nums text-ok">
                    -{formatPrice(order.discountTotal)}
                  </dd>
                </div>
              )}

              <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-ink">
                  {formatPrice(order.totalPrice)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-line pt-3 text-xs text-ink-soft">
              <span>Order reference</span>
              <p className="mt-0.5 font-mono break-all text-ink">{order.id}</p>
            </div>
          </section>

          {/* Address snapshot panel */}
          <section
            aria-labelledby="shipping-address-heading"
            className="rounded-2xl border border-line bg-tile p-5"
          >
            <div className="flex items-center gap-2">
              <MapPin
                className="h-4 w-4 shrink-0 text-ink-soft"
                aria-hidden="true"
              />
              <h2
                id="shipping-address-heading"
                className="font-display text-base font-semibold text-ink"
              >
                Shipping address
              </h2>
            </div>

            {order.shippingAddress ? (
              <address className="mt-3 space-y-1 text-sm not-italic text-ink-soft">
                <p className="font-semibold text-ink">
                  {order.shippingAddress.fullName}
                </p>
                <p>{order.shippingAddress.line1}</p>
                {order.shippingAddress.line2 && (
                  <p>{order.shippingAddress.line2}</p>
                )}
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state}{" "}
                  {order.shippingAddress.postalCode}
                </p>
                <p>{order.shippingAddress.country}</p>
                <p className="flex items-center gap-1.5 pt-1.5 text-ink-soft">
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{order.shippingAddress.phone}</span>
                </p>
              </address>
            ) : (
              <p className="mt-3 text-sm text-ink-soft">
                No shipping address snapshot available.
              </p>
            )}
          </section>

          {/* Vertical status timeline */}
          <section
            aria-labelledby="status-timeline-heading"
            className="rounded-2xl border border-line bg-tile p-5"
          >
            <h2
              id="status-timeline-heading"
              className="font-display text-base font-semibold text-ink"
            >
              Status timeline
            </h2>

            {statusHistory.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">
                No status updates recorded yet.
              </p>
            ) : (
              <ol className="mt-4 space-y-5">
                {statusHistory.map((event, idx) => {
                  const isLast = idx === statusHistory.length - 1;
                  const meta = getStatusMeta(event.toStatus);
                  const fromMeta = event.fromStatus
                    ? getStatusMeta(event.fromStatus)
                    : null;

                  return (
                    <li key={event.id} className="relative pl-7">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[7px] top-4 -bottom-6 w-0.5 bg-line"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={clsx(
                          "absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 border-tile",
                          meta.dotClass,
                          isLast && "ring-2 ring-line"
                        )}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={event.toStatus}
                          showDot={false}
                        />
                        {fromMeta && (
                          <span className="text-xs text-ink-soft">
                            from {fromMeta.label}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {format(
                          new Date(event.createdAt),
                          "MMM d, yyyy 'at' h:mm a"
                        )}
                      </p>
                      {event.note && (
                        <p className="mt-1 text-sm text-ink">{event.note}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => {
          if (!cancelling) setCancelOpen(false);
        }}
        onConfirm={handleCancelOrder}
        title="Cancel order"
        message={`Cancel order #${order.orderNumber}? Reserved items will be returned to stock.`}
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        variant="danger"
        loading={cancelling}
      />
    </AccountShell>
  );
}

export default function OrderDetailPage() {
  return (
    <ProtectedRoute>
      <OrderDetailContent />
    </ProtectedRoute>
  );
}
