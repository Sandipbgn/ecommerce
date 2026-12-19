"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import clsx from "clsx";
import {
  AlertCircle,
  DollarSign,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { DashboardData, OrderStatusGroup } from "@/types/admin";
import { Order, OrderStatus } from "@/types/order";
import {
  Button,
  EmptyState,
  LinkButton,
  PageHeader,
  StatCard,
  StatusBadge,
  Table,
  TableColumn,
  getStatusMeta,
} from "@/components/ui";
import DashboardSkeleton from "@/components/admin/DashboardSkeleton";
import ProductThumbnail from "@/components/admin/ProductThumbnail";
import RevenueAreaChart from "@/components/admin/RevenueAreaChart";

const STATUS_DISPLAY_ORDER: OrderStatus[] = [
  "pending",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

function sortStatusGroups(groups: OrderStatusGroup[]): OrderStatusGroup[] {
  return [...groups].sort((a, b) => {
    const idxA = STATUS_DISPLAY_ORDER.indexOf(a.status);
    const idxB = STATUS_DISPLAY_ORDER.indexOf(b.status);
    const orderA = idxA === -1 ? STATUS_DISPLAY_ORDER.length : idxA;
    const orderB = idxB === -1 ? STATUS_DISPLAY_ORDER.length : idxB;
    return orderA - orderB;
  });
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await adminService.getDashboard();
      setData(res);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load dashboard data");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchDashboard();
    }
  }, [user, fetchDashboard]);

  const recentOrderColumns: TableColumn<Order>[] = useMemo(
    () => [
      {
        key: "orderNumber",
        header: "Order",
        render: (order) => (
          <Link
            href={`/admin/orders/${order.id}`}
            className="font-semibold text-cobalt hover:underline tabular-nums"
          >
            #{order.orderNumber}
          </Link>
        ),
      },
      {
        key: "customer",
        header: "Customer",
        render: (order) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {order.user?.name || "Unknown customer"}
            </p>
            {order.user?.email && (
              <p className="truncate text-xs text-ink-soft">
                {order.user.email}
              </p>
            )}
          </div>
        ),
      },
      {
        key: "date",
        header: "Date",
        render: (order) => (
          <span className="tabular-nums text-ink-soft">
            {format(new Date(order.createdAt), "MMM d, yyyy")}
          </span>
        ),
      },
      {
        key: "total",
        header: "Total",
        align: "right",
        render: (order) => (
          <span className="font-semibold text-ink tabular-nums">
            {formatPrice(order.totalPrice)}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        render: (order) => <StatusBadge status={order.status} />,
      },
    ],
    []
  );

  if (authLoading || loading) {
    return <DashboardSkeleton />;
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          description="Sales performance, order activity, and inventory alerts."
        />
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load dashboard"
          description={error || "Dashboard metrics are temporarily unavailable."}
          action={
            <Button type="button" onClick={fetchDashboard}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const revenueByDay = data.revenueByDay ?? [];
  const topSellingProducts = data.topSellingProducts ?? [];
  const lowStockProducts = data.inventory?.lowStockProducts ?? [];
  const salesByStatus = sortStatusGroups(data.salesByStatus ?? []);
  const recentOrders = data.recentOrders ?? [];

  const totalOrdersByStatus = salesByStatus.reduce(
    (sum, group) => sum + (group._count?._all ?? 0),
    0
  );

  const thirtyDayRevenue = revenueByDay.reduce(
    (sum, day) => sum + (day.revenue ?? 0),
    0
  );
  const thirtyDayOrders = revenueByDay.reduce(
    (sum, day) => sum + (day.orders ?? 0),
    0
  );

  const lowStockImageById = new Map(
    lowStockProducts.map((product) => [product.id, product.imageUrl])
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Sales performance, order activity, and inventory alerts."
        actions={
          <LinkButton href="/admin/orders" variant="secondary" size="sm">
            View orders
          </LinkButton>
        }
      />

      {/* 4 StatCards */}
      <section aria-label="Key metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total sales"
            value={formatPrice(data.totalSales)}
            tone="cobalt"
            href="/admin/payments"
            icon={<DollarSign className="h-4 w-4" />}
          />
          <StatCard
            label="Orders today"
            value={data.ordersToday ?? 0}
            tone="ok"
            href="/admin/orders"
            icon={<ShoppingBag className="h-4 w-4" />}
          />
          <StatCard
            label="New users (30d)"
            value={data.newUsers30d ?? 0}
            tone="default"
            href="/admin/users"
            icon={<Users className="h-4 w-4" />}
          />
          <StatCard
            label="Products"
            value={data.inventory?.totalProducts ?? 0}
            tone="default"
            href="/admin/products"
            icon={<Package className="h-4 w-4" />}
          />
        </div>
      </section>

      {/* Revenue AreaChart + Orders by status bars */}
      <section
        aria-label="Revenue and order status"
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
      >
        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Revenue over last 30 days
              </h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                Completed payments excluding cancelled and refunded orders
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-display text-lg font-bold text-ink tabular-nums">
                {formatPrice(thirtyDayRevenue)}
              </p>
              <p className="text-xs text-ink-soft tabular-nums">
                {thirtyDayOrders}{" "}
                {thirtyDayOrders === 1 ? "completed order" : "completed orders"}
              </p>
            </div>
          </div>

          {revenueByDay.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              title="No revenue data yet"
              description="Completed payments from the past 30 days will plot here."
              action={
                <LinkButton href="/admin/payments" variant="secondary" size="sm">
                  View payments
                </LinkButton>
              }
            />
          ) : (
            <RevenueAreaChart data={revenueByDay} />
          )}
        </div>

        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">
              Orders by status
            </h2>
            <span className="text-xs font-medium text-ink-soft tabular-nums">
              {totalOrdersByStatus} total
            </span>
          </div>

          {salesByStatus.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
              title="No orders yet"
              description="Order counts by status will appear once orders are placed."
              action={
                <LinkButton href="/admin/orders" variant="secondary" size="sm">
                  View orders
                </LinkButton>
              }
            />
          ) : (
            <div className="space-y-4">
              {salesByStatus.map((group) => {
                const count = group._count?._all ?? 0;
                const pct =
                  totalOrdersByStatus > 0
                    ? Math.round((count / totalOrdersByStatus) * 100)
                    : 0;
                const meta = getStatusMeta(group.status);

                return (
                  <div key={group.status} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={group.status} />
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="text-ink-soft">
                          {count} {count === 1 ? "order" : "orders"}
                        </span>
                        <span className="font-semibold text-ink">
                          {formatPrice(group._sum?.totalPrice)}
                        </span>
                      </div>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-paper"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${meta.label} orders: ${count} (${pct}%)`}
                    >
                      <div
                        className={clsx(
                          "h-full rounded-full",
                          meta.barClass,
                          count > 0 && "min-w-[6px]"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Ranked top products + Low-stock list */}
      <section
        aria-label="Product performance and inventory"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              Top products
            </h2>
            <Link
              href="/admin/products"
              className="text-sm font-medium text-cobalt hover:underline"
            >
              All products
            </Link>
          </div>

          {topSellingProducts.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title="No product sales yet"
              description="Best-selling items will rank here after orders are placed."
              action={
                <LinkButton href="/admin/products" variant="secondary" size="sm">
                  Manage products
                </LinkButton>
              }
            />
          ) : (
            <ol className="divide-y divide-line">
              {topSellingProducts.map((item, index) => {
                const rank = index + 1;
                const thumbnailSrc =
                  item.imageUrl ?? lowStockImageById.get(item.productId) ?? null;

                return (
                  <li
                    key={item.productId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={clsx(
                          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                          rank === 1
                            ? "bg-cobalt-soft text-cobalt"
                            : "border border-line bg-paper text-ink-soft"
                        )}
                      >
                        {rank}
                      </span>
                      <ProductThumbnail
                        src={thumbnailSrc}
                        alt={item.name}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/products/edit/${item.productId}`}
                          className="block truncate text-sm font-medium text-ink hover:text-cobalt"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-ink-soft tabular-nums">
                          {item.unitsSold}{" "}
                          {item.unitsSold === 1 ? "unit sold" : "units sold"}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                      {formatPrice(item.revenue)}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              Low stock alerts
            </h2>
            <Link
              href="/admin/inventory"
              className="text-sm font-medium text-cobalt hover:underline"
            >
              Manage inventory
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title="Inventory levels look healthy"
              description="No active products are at or below the low-stock threshold."
              action={
                <LinkButton
                  href="/admin/inventory"
                  variant="secondary"
                  size="sm"
                >
                  Open inventory
                </LinkButton>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {lowStockProducts.map((product) => {
                const isOutOfStock = product.stock <= 0;
                return (
                  <li
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ProductThumbnail
                        src={product.imageUrl}
                        alt={product.name}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href="/admin/inventory"
                          className="block truncate text-sm font-medium text-ink hover:text-cobalt"
                        >
                          {product.name}
                        </Link>
                        <p className="truncate text-xs text-ink-soft tabular-nums">
                          {product.sku ? `SKU ${product.sku} ` : ""}
                          {formatPrice(product.price)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <StatusBadge
                        status={isOutOfStock ? "out_of_stock" : "low_stock"}
                        label={
                          isOutOfStock
                            ? "Out of stock"
                            : `${product.stock} left`
                        }
                      />
                      <LinkButton
                        href="/admin/inventory"
                        variant="secondary"
                        size="sm"
                      >
                        Adjust
                      </LinkButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Recent orders mini table */}
      <section aria-label="Recent orders" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-ink">
            Recent orders
          </h2>
          <Link
            href="/admin/orders"
            className="text-sm font-medium text-cobalt hover:underline"
          >
            View all orders
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="No recent orders"
            description="Orders will appear here as soon as customers check out."
            action={
              <LinkButton href="/admin/orders" variant="secondary" size="sm">
                View orders
              </LinkButton>
            }
          />
        ) : (
          <Table
            columns={recentOrderColumns}
            data={recentOrders}
            keyExtractor={(order) => order.id}
            compact
          />
        )}
      </section>
    </div>
  );
}
