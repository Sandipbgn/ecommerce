"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ChevronRight, CreditCard, Package } from "lucide-react";
import { toast } from "react-hot-toast";
import AccountErrorBanner from "@/components/account/AccountErrorBanner";
import AccountShell from "@/components/account/AccountShell";
import { OrdersListSkeleton } from "@/components/account/AccountSkeletons";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import {
  Button,
  EmptyState,
  ImageTile,
  LinkButton,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
} from "@/components/ui";
import type { SelectOption } from "@/components/ui";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { orderService } from "@/services/order.service";
import { Order, OrderStatus } from "@/types/order";

const STATUS_OPTIONS: SelectOption[] = [
  { value: "", label: "All orders" },
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

function OrdersContent() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(10);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await orderService.getUserOrders({
        page,
        limit: 10,
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setOrders(response.data);
      setTotalPages(Math.max(1, response.meta.pages));
      setTotal(response.meta.total);
      setLimit(response.meta.limit || 10);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load orders. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  return (
    <AccountShell>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Orders" }]}
        title="Orders"
        count={!loading && !error ? total : undefined}
        description="Track order progress, inspect items, or complete pending payments."
      />

      {/* Filter bar */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line bg-tile p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-ink">Order history</p>
          <p className="text-xs text-ink-soft">
            {statusFilter
              ? `Showing orders with status: ${statusFilter}`
              : "Showing orders from newest to oldest"}
          </p>
        </div>
        <div className="w-full sm:w-56">
          <Select
            id="statusFilter"
            label="Filter by status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onValueChange={(value) => {
              setStatusFilter(value as OrderStatus | "");
              setPage(1);
            }}
            wrapperClassName="mb-0"
          />
        </div>
      </div>

      {loading ? (
        <OrdersListSkeleton />
      ) : error ? (
        <AccountErrorBanner message={error} onRetry={fetchOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title={statusFilter ? `No ${statusFilter} orders` : "No orders yet"}
          description={
            statusFilter
              ? "Choose another status filter or view all your orders."
              : "Browse the catalog to place your first order."
          }
          action={
            statusFilter ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setStatusFilter("");
                  setPage(1);
                }}
              >
                Show all orders
              </Button>
            ) : (
              <LinkButton href="/products" variant="primary">
                Browse products
              </LinkButton>
            )
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {orders.map((order) => {
              const items = order.items ?? [];
              const visibleItems = items.slice(0, 3);
              const extraCount = Math.max(0, items.length - 3);
              const itemCount = items.reduce(
                (sum, item) => sum + item.quantity,
                0
              );

              return (
                <article
                  key={order.id}
                  className="rounded-2xl border border-line bg-tile p-4 sm:p-5"
                >
                  {/* Top metadata + total */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-display text-lg font-bold tracking-tight text-ink hover:text-cobalt tabular-nums rounded-sm motion-safe:transition-colors"
                        >
                          Order #{order.orderNumber}
                        </Link>
                        <StatusBadge status={order.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
                        <span>
                          Placed{" "}
                          {format(new Date(order.createdAt), "MMM d, yyyy")}
                        </span>
                        {items.length > 0 && (
                          <span className="tabular-nums">
                            {itemCount} {itemCount === 1 ? "item" : "items"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-xs text-ink-soft">Total</p>
                      <p className="font-display text-lg font-bold tabular-nums text-ink">
                        {formatPrice(order.totalPrice)}
                      </p>
                    </div>
                  </div>

                  {/* Thumbnails + actions */}
                  <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {visibleItems.length > 0 ? (
                        <>
                          {visibleItems.map((item) => (
                            <Link
                              key={item.id}
                              href={`/orders/${order.id}`}
                              aria-label={`View ${item.name} in order #${order.orderNumber}`}
                              className="h-14 w-14 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                            >
                              <ImageTile
                                src={item.imageUrl}
                                alt={item.name}
                                padding="sm"
                                rounded="xl"
                                sizes="56px"
                                className="border border-line"
                              />
                            </Link>
                          ))}
                          {extraCount > 0 && (
                            <Link
                              href={`/orders/${order.id}`}
                              aria-label={`View ${extraCount} more items in order #${order.orderNumber}`}
                              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-xs font-semibold tabular-nums text-ink-soft hover:border-ink-soft/40 hover:text-ink motion-safe:transition-colors"
                            >
                              +{extraCount}
                            </Link>
                          )}
                          <div className="min-w-0 flex-1 pl-1">
                            <p className="truncate text-sm font-medium text-ink">
                              {items[0].name}
                            </p>
                            {items.length > 1 ? (
                              <p className="truncate text-xs text-ink-soft">
                                and {items.length - 1} more{" "}
                                {items.length - 1 === 1 ? "product" : "products"}
                              </p>
                            ) : (
                              items[0].variantName && (
                                <p className="truncate text-xs text-ink-soft">
                                  {items[0].variantName}
                                </p>
                              )
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-ink-soft">
                          Order details ready to view
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.status === "pending" && (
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
                      <LinkButton
                        href={`/orders/${order.id}`}
                        variant="secondary"
                        size="sm"
                        rightIcon={
                          <ChevronRight
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        }
                      >
                        View order
                      </LinkButton>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={limit}
            onPageChange={setPage}
          />
        </>
      )}
    </AccountShell>
  );
}

export default function OrdersPage() {
  return (
    <ProtectedRoute>
      <OrdersContent />
    </ProtectedRoute>
  );
}
