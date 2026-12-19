"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import clsx from "clsx";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  MapPin,
  RotateCcw,
  Truck,
  User as UserIcon,
  XCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { orderService } from "@/services/order.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { Order, OrderItem, OrderStatus } from "@/types/order";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  LinkButton,
  Modal,
  PageHeader,
  Skeleton,
  StatusBadge,
  Table,
  TableColumn,
  TableSkeleton,
  Toggle,
  getStatusMeta,
} from "@/components/ui";
import ProductThumbnail from "@/components/admin/ProductThumbnail";

type TransitionTarget = "cancelled" | "shipped" | "delivered";

const NEXT_STATUS_ACTIONS: Partial<
  Record<
    OrderStatus,
    {
      target: TransitionTarget;
      label: string;
      variant: "primary" | "danger";
      icon: React.ReactNode;
    }[]
  >
> = {
  pending: [
    {
      target: "cancelled",
      label: "Cancel order",
      variant: "danger",
      icon: <XCircle className="h-4 w-4" />,
    },
  ],
  paid: [
    {
      target: "shipped",
      label: "Mark shipped",
      variant: "primary",
      icon: <Truck className="h-4 w-4" />,
    },
  ],
  shipped: [
    {
      target: "delivered",
      label: "Mark delivered",
      variant: "primary",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
  ],
};

const STATUS_MODAL_COPY: Record<
  TransitionTarget,
  {
    title: string;
    description?: string;
    confirmLabel: string;
    variant: "primary" | "danger";
    successToast: string;
  }
> = {
  shipped: {
    title: "Mark order shipped",
    description: "Record the shipment update and optional note for this order.",
    confirmLabel: "Mark shipped",
    variant: "primary",
    successToast: "Order marked shipped",
  },
  delivered: {
    title: "Mark order delivered",
    description: "Confirm delivery completion in the order status timeline.",
    confirmLabel: "Mark delivered",
    variant: "primary",
    successToast: "Order marked delivered",
  },
  cancelled: {
    title: "Cancel order",
    description:
      "This restocks all order items and releases any applied coupon. This action cannot be undone.",
    confirmLabel: "Cancel order",
    variant: "danger",
    successToast: "Order cancelled",
  },
};

const REFUNDABLE_STATUSES: OrderStatus[] = ["paid", "shipped", "delivered"];

function OrderDetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading order details"
      className="space-y-6"
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-48" rounded="md" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-52" rounded="lg" />
            <Skeleton className="h-4 w-64 max-w-full" rounded="md" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-32" rounded="xl" />
            <Skeleton className="h-10 w-28" rounded="xl" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <TableSkeleton rows={3} columns={4} compact />
          <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-4">
            <Skeleton className="h-5 w-36" rounded="md" />
            {Array.from({ length: 3 }, (_, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-5 w-28" rounded="full" />
                  <Skeleton className="h-4 w-32" rounded="md" />
                </div>
                <Skeleton className="h-4 w-2/3" rounded="md" />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {Array.from({ length: 4 }, (_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-3"
            >
              <Skeleton className="h-5 w-32" rounded="md" />
              <Skeleton className="h-4 w-full" rounded="md" />
              <Skeleton className="h-4 w-4/5" rounded="md" />
              <Skeleton className="h-4 w-2/3" rounded="md" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminOrderDetailPage() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";
  const { user, loading: authLoading } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusModalTarget, setStatusModalTarget] =
    useState<TransitionTarget | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [refundRestock, setRefundRestock] = useState(true);
  const [refunding, setRefunding] = useState(false);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await orderService.getOrderById(orderId);
      setOrder(data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load order details");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (user?.role === "admin") {
      if (orderId) {
        fetchOrder();
      } else {
        setLoading(false);
      }
    }
  }, [user, orderId, fetchOrder]);

  const handleConfirmStatusUpdate = async () => {
    if (!order || !statusModalTarget) return;
    try {
      setUpdatingStatus(true);
      await orderService.updateOrderStatus(order.id, {
        status: statusModalTarget,
        ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
      });
      toast.success(STATUS_MODAL_COPY[statusModalTarget].successToast);
      setStatusModalTarget(null);
      setStatusNote("");
      await fetchOrder();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update order status"));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (!order) return;
    try {
      setRefunding(true);
      await orderService.refundOrder(order.id, {
        ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
        restock: refundRestock,
      });
      toast.success("Order refunded");
      setRefundModalOpen(false);
      setRefundReason("");
      setRefundRestock(true);
      await fetchOrder();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not refund order"));
    } finally {
      setRefunding(false);
    }
  };

  const itemColumns: TableColumn<OrderItem>[] = useMemo(
    () => [
      {
        key: "product",
        header: "Product",
        className: "whitespace-normal min-w-[220px]",
        render: (item) => (
          <div className="flex items-center gap-3">
            <ProductThumbnail
              src={item.imageUrl}
              alt={item.name}
              size="sm"
            />
            <div className="min-w-0">
              <p className="font-medium text-ink">{item.name}</p>
              {item.variantName && (
                <p className="text-xs text-ink-soft">
                  Variant: {item.variantName}
                </p>
              )}
              {item.sku && (
                <p className="font-mono text-xs text-ink-soft">
                  SKU {item.sku}
                </p>
              )}
            </div>
          </div>
        ),
      },
      {
        key: "unitPrice",
        header: "Unit price",
        align: "right",
        render: (item) => (
          <span className="tabular-nums text-ink-soft">
            {formatPrice(item.unitPrice)}
          </span>
        ),
      },
      {
        key: "quantity",
        header: "Qty",
        align: "right",
        render: (item) => (
          <span className="tabular-nums text-ink">{item.quantity}</span>
        ),
      },
      {
        key: "lineTotal",
        header: "Line total",
        align: "right",
        render: (item) => (
          <span className="font-semibold text-ink tabular-nums">
            {formatPrice(item.lineTotal)}
          </span>
        ),
      },
    ],
    []
  );

  if (authLoading || loading) {
    return <OrderDetailSkeleton />;
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  if (error || !order) {
    return (
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: "Admin", href: "/admin/dashboard" },
            { label: "Orders", href: "/admin/orders" },
            { label: "Order details" },
          ]}
          title="Order details"
          actions={
            <LinkButton
              href="/admin/orders"
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to orders
            </LinkButton>
          }
        />
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Order unavailable"
          description={error || "Order not found."}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button type="button" onClick={fetchOrder}>
                Retry
              </Button>
              <LinkButton href="/admin/orders" variant="secondary">
                Back to orders
              </LinkButton>
            </div>
          }
        />
      </div>
    );
  }

  const nextActions = NEXT_STATUS_ACTIONS[order.status] ?? [];
  const canRefund = REFUNDABLE_STATUSES.includes(order.status);
  const items = order.items ?? [];
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const statusHistory = order.statusHistory ?? [];
  const payments = order.payments ?? [];
  const statusModalCopy = statusModalTarget
    ? STATUS_MODAL_COPY[statusModalTarget]
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Orders", href: "/admin/orders" },
          { label: `Order #${order.orderNumber}` },
        ]}
        title={`Order #${order.orderNumber}`}
        badge={<StatusBadge status={order.status} />}
        description={`Placed ${format(
          new Date(order.createdAt),
          "MMMM d, yyyy 'at' h:mm a"
        )}`}
        actions={
          <>
            {nextActions.map((action) => (
              <Button
                key={action.target}
                type="button"
                variant={action.variant}
                leftIcon={action.icon}
                onClick={() => {
                  setStatusNote("");
                  setStatusModalTarget(action.target);
                }}
              >
                {action.label}
              </Button>
            ))}
            {canRefund && (
              <Button
                type="button"
                variant="danger"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => {
                  setRefundReason("");
                  setRefundRestock(true);
                  setRefundModalOpen(true);
                }}
              >
                Refund order
              </Button>
            )}
          </>
        }
      />

      {/* Two-column body: items + timeline | customer, address snapshot, payment, totals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Items + Timeline */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section aria-label="Order items" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                Order items
              </h2>
              <span className="text-xs font-medium text-ink-soft tabular-nums">
                {totalUnits} {totalUnits === 1 ? "unit" : "units"}
              </span>
            </div>

            {items.length > 0 ? (
              <Table
                columns={itemColumns}
                data={items}
                keyExtractor={(item) => item.id}
                compact
              />
            ) : (
              <EmptyState
                title="No items recorded"
                description="This order does not have line items attached."
              />
            )}
          </section>

          <section
            aria-label="Status timeline"
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <h2 className="mb-4 font-display text-lg font-semibold text-ink">
              Status timeline
            </h2>

            {statusHistory.length > 0 ? (
              <ol className="relative space-y-5 before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-line">
                {statusHistory.map((event) => {
                  const meta = getStatusMeta(event.toStatus);
                  const fromMeta = event.fromStatus
                    ? getStatusMeta(event.fromStatus)
                    : null;

                  return (
                    <li key={event.id} className="relative pl-7">
                      <span
                        aria-hidden="true"
                        className={clsx(
                          "absolute left-1 top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-tile",
                          meta.dotClass
                        )}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {fromMeta && (
                            <>
                              <span className="text-sm font-medium text-ink-soft">
                                {fromMeta.label}
                              </span>
                              <ArrowRight
                                className="h-3.5 w-3.5 text-ink-soft"
                                aria-hidden="true"
                              />
                            </>
                          )}
                          <StatusBadge status={event.toStatus} />
                        </div>

                        <span className="text-xs text-ink-soft tabular-nums">
                          {format(
                            new Date(event.createdAt),
                            "MMM d, yyyy HH:mm:ss"
                          )}
                        </span>
                      </div>

                      {event.note && (
                        <p className="mt-1.5 text-sm text-ink-soft">
                          {event.note}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-ink-soft">
                No status events recorded.
              </p>
            )}
          </section>
        </div>

        {/* Right column: Totals, Customer, Shipping address, Payments */}
        <div className="min-w-0 space-y-6">
          <section
            aria-label="Order totals"
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <h2 className="mb-4 font-display text-lg font-semibold text-ink">
              Totals
            </h2>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-soft">Subtotal</dt>
                <dd className="font-medium text-ink tabular-nums">
                  {formatPrice(order.subtotal)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4">
                <dt className="flex flex-wrap items-center gap-2 text-ink-soft">
                  <span>Discount</span>
                  {order.couponCode && (
                    <Badge variant="info">{order.couponCode}</Badge>
                  )}
                </dt>
                <dd className="font-medium text-ink tabular-nums">
                  -{formatPrice(order.discountTotal)}
                </dd>
              </div>

              <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-xl font-bold text-ink tabular-nums">
                  {formatPrice(order.totalPrice)}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-4 border-t border-line pt-3 text-xs text-ink-soft">
                <dt className="shrink-0">Order ID</dt>
                <dd className="break-all text-right font-mono">{order.id}</dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Customer details"
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center gap-2">
              <UserIcon
                className="h-4 w-4 text-ink-soft"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-ink">
                Customer
              </h2>
            </div>

            {order.user ? (
              <div className="space-y-1 text-sm">
                <p className="font-medium text-ink">{order.user.name}</p>
                <p className="break-all text-ink-soft">{order.user.email}</p>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                No customer details available.
              </p>
            )}
          </section>

          <section
            aria-label="Shipping address"
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center gap-2">
              <MapPin
                className="h-4 w-4 text-ink-soft"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-ink">
                Shipping address
              </h2>
            </div>

            {order.shippingAddress ? (
              <div className="space-y-1 text-sm text-ink-soft">
                <p className="font-medium text-ink">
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
                <p className="pt-1 tabular-nums">
                  {order.shippingAddress.phone}
                </p>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                No shipping address recorded.
              </p>
            )}
          </section>

          <section
            aria-label="Payments"
            className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center gap-2">
              <CreditCard
                className="h-4 w-4 text-ink-soft"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-ink">
                Payments
              </h2>
            </div>

            {payments.length > 0 ? (
              <div className="space-y-3">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="space-y-2 rounded-xl border border-line bg-paper/60 p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink tabular-nums">
                        {formatPrice(payment.amount)}
                      </span>
                      <StatusBadge status={payment.status} />
                    </div>

                    <dl className="space-y-1 text-xs text-ink-soft">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="shrink-0">Payment ID</dt>
                        <dd className="break-all text-right font-mono">
                          {payment.id}
                        </dd>
                      </div>
                      {payment.paypalOrderId && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="shrink-0">PayPal order</dt>
                          <dd className="break-all text-right font-mono">
                            {payment.paypalOrderId}
                          </dd>
                        </div>
                      )}
                      {payment.captureId && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="shrink-0">Capture ID</dt>
                          <dd className="break-all text-right font-mono">
                            {payment.captureId}
                          </dd>
                        </div>
                      )}
                      {payment.transactionId && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="shrink-0">Transaction ID</dt>
                          <dd className="break-all text-right font-mono">
                            {payment.transactionId}
                          </dd>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <dt className="shrink-0">Recorded</dt>
                        <dd className="text-right tabular-nums">
                          {format(
                            new Date(payment.createdAt),
                            "MMM d, yyyy HH:mm"
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">No payment records.</p>
            )}
          </section>
        </div>
      </div>

      {/* Status update modal */}
      <Modal
        open={statusModalTarget !== null}
        onClose={() => !updatingStatus && setStatusModalTarget(null)}
        title={statusModalCopy?.title}
        description={statusModalCopy?.description}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setStatusModalTarget(null)}
              disabled={updatingStatus}
            >
              Close
            </Button>
            {statusModalCopy && (
              <Button
                type="button"
                variant={statusModalCopy.variant}
                onClick={handleConfirmStatusUpdate}
                loading={updatingStatus}
              >
                {statusModalCopy.confirmLabel}
              </Button>
            )}
          </>
        }
      >
        <Input
          label="Note (optional)"
          value={statusNote}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder="Add an optional status note"
          wrapperClassName="mb-0"
        />
      </Modal>

      {/* Refund modal */}
      <Modal
        open={refundModalOpen}
        onClose={() => !refunding && setRefundModalOpen(false)}
        title="Refund order"
        description={`Refunding order #${order.orderNumber} for ${formatPrice(
          order.totalPrice
        )}. This action cannot be undone.`}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRefundModalOpen(false)}
              disabled={refunding}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmRefund}
              loading={refunding}
            >
              Refund order
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Reason (optional)"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            placeholder="Reason for refund"
            wrapperClassName="mb-0"
          />
          <div className="rounded-xl border border-line bg-paper p-3.5">
            <Toggle
              label="Restock returned items"
              description="Add returned quantities back to available inventory"
              checked={refundRestock}
              onChange={setRefundRestock}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
