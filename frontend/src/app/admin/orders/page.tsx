"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Search,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { orderService } from "@/services/order.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { Order, OrderStatus } from "@/types/order";
import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  Input,
  LinkButton,
  PageHeader,
  Pagination,
  Select,
  SelectOption,
  Skeleton,
  StatusBadge,
  Table,
  TableColumn,
  TableSkeleton,
  Toolbar,
} from "@/components/ui";

const PAGE_LIMIT = 10;

const STATUS_OPTIONS: SelectOption[] = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

type PendingOrderAction = {
  order: Order;
  target: "cancelled" | "shipped" | "delivered";
};

const ACTION_COPY: Record<
  PendingOrderAction["target"],
  {
    title: (orderNumber: number) => string;
    message: string;
    confirmLabel: string;
    variant: "primary" | "danger";
    successToast: string;
  }
> = {
  shipped: {
    title: (num) => `Mark order #${num} shipped`,
    message: "This records the shipment transition in the order timeline.",
    confirmLabel: "Mark shipped",
    variant: "primary",
    successToast: "Order marked shipped",
  },
  delivered: {
    title: (num) => `Mark order #${num} delivered`,
    message: "This marks the order as delivered in the customer timeline.",
    confirmLabel: "Mark delivered",
    variant: "primary",
    successToast: "Order marked delivered",
  },
  cancelled: {
    title: (num) => `Cancel order #${num}`,
    message:
      "This restocks all order items and releases any applied coupon. This action cannot be undone.",
    confirmLabel: "Cancel order",
    variant: "danger",
    successToast: "Order cancelled",
  },
};

export default function AdminOrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);

  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [pendingAction, setPendingAction] = useState<PendingOrderAction | null>(
    null
  );
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const buildFilterParams = useCallback(() => {
    return {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(appliedSearch.trim() ? { search: appliedSearch.trim() } : {}),
      ...(fromDate ? { from: fromDate } : {}),
      ...(toDate ? { to: toDate } : {}),
    };
  }, [statusFilter, appliedSearch, fromDate, toDate]);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await orderService.getAdminOrders({
        page,
        limit: PAGE_LIMIT,
        ...buildFilterParams(),
      });
      setOrders(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotalOrders(res.meta.total ?? res.data.length);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load orders");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, buildFilterParams]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchOrders();
    }
  }, [user, fetchOrders]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
    setPage(1);
  };

  const handleClearFilters = () => {
    setStatusFilter("");
    setSearchInput("");
    setAppliedSearch("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const blob = await orderService.exportOrdersCsv(buildFilterParams());
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `orders-${format(new Date(), "yyyy-MM-dd")}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Orders CSV exported");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not export orders CSV"));
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    try {
      setUpdatingStatus(true);
      await orderService.updateOrderStatus(pendingAction.order.id, {
        status: pendingAction.target,
      });
      toast.success(ACTION_COPY[pendingAction.target].successToast);
      setPendingAction(null);
      await fetchOrders();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update order status"));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const hasAppliedFilters = Boolean(
    statusFilter || appliedSearch.trim() || fromDate || toDate
  );
  const hasAnyFilterInput = Boolean(hasAppliedFilters || searchInput.trim());

  const columns: TableColumn<Order>[] = [
    {
      key: "orderNumber",
      header: "Order",
      render: (order) => (
        <div>
          <Link
            href={`/admin/orders/${order.id}`}
            className="font-semibold text-cobalt hover:underline tabular-nums"
          >
            #{order.orderNumber}
          </Link>
          <p className="font-mono text-xs text-ink-soft" title={order.id}>
            {order.id.slice(0, 8)}
          </p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (order) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {order.user?.name || "Unknown customer"}
          </p>
          {order.user?.email && (
            <p className="text-xs text-ink-soft">{order.user.email}</p>
          )}
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (order) => (
        <span className="tabular-nums text-ink-soft">
          {format(new Date(order.createdAt), "MMM d, yyyy HH:mm")}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (order) => (
        <div>
          <span className="font-semibold text-ink tabular-nums">
            {formatPrice(order.totalPrice)}
          </span>
          {order.couponCode && (
            <p className="text-xs text-ink-soft">Coupon {order.couponCode}</p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (order) => <StatusBadge status={order.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (order) => {
        const menuItems: DropdownMenuItem[] = [
          {
            id: "view",
            label: "View order",
            icon: <Eye className="h-4 w-4 text-ink-soft" />,
            href: `/admin/orders/${order.id}`,
          },
        ];

        if (order.status === "paid") {
          menuItems.push({
            id: "ship",
            label: "Mark shipped",
            icon: <Truck className="h-4 w-4 text-ink-soft" />,
            onClick: () => setPendingAction({ order, target: "shipped" }),
          });
        }

        if (order.status === "shipped") {
          menuItems.push({
            id: "deliver",
            label: "Mark delivered",
            icon: <CheckCircle2 className="h-4 w-4 text-ink-soft" />,
            onClick: () => setPendingAction({ order, target: "delivered" }),
          });
        }

        if (order.status === "pending") {
          menuItems.push({
            id: "cancel",
            label: "Cancel order",
            icon: <XCircle className="h-4 w-4" />,
            danger: true,
            onClick: () => setPendingAction({ order, target: "cancelled" }),
          });
        }

        return (
          <DropdownMenu
            ariaLabel={`Actions for order #${order.orderNumber}`}
            items={menuItems}
          />
        );
      },
    },
  ];

  if (authLoading) {
    return (
      <div aria-busy="true" aria-label="Loading orders" className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-36" rounded="lg" />
            <Skeleton className="h-4 w-64 max-w-full" rounded="md" />
          </div>
          <Skeleton className="h-10 w-32" rounded="xl" />
        </div>
        <Skeleton className="h-20 w-full" rounded="2xl" />
        <TableSkeleton rows={8} columns={6} compact />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  const actionCopy = pendingAction ? ACTION_COPY[pendingAction.target] : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        count={loading || error ? undefined : totalOrders}
        description="Filter customer orders by status, email, order number, or date range."
        actions={
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Download className="h-4 w-4" />}
            loading={exporting}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
        }
      />

      <form onSubmit={handleSearchSubmit}>
        <Toolbar
          actions={
            <>
              <Button type="submit" variant="primary" size="md">
                Search
              </Button>
              {hasAnyFilterInput && (
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              )}
            </>
          }
        >
          <Input
            label="Search orders"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Order # or customer email"
            leftIcon={<Search className="h-4 w-4" />}
            wrapperClassName="mb-0 w-full sm:w-64"
          />

          <Select
            label="Status"
            placeholder="All statuses"
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as OrderStatus | "");
              setPage(1);
            }}
            options={STATUS_OPTIONS}
            wrapperClassName="mb-0 w-full sm:w-44"
          />

          <Input
            label="From date"
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            wrapperClassName="mb-0 w-full sm:w-40"
          />

          <Input
            label="To date"
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            wrapperClassName="mb-0 w-full sm:w-40"
          />
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={8} columns={6} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load orders"
          description={error}
          action={
            <Button type="button" onClick={fetchOrders}>
              Retry
            </Button>
          }
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title={hasAppliedFilters ? "No matching orders" : "No orders yet"}
          description={
            hasAppliedFilters
              ? "Clear your search, status, or date filters to view all orders."
              : "Orders will appear here after customers complete checkout."
          }
          action={
            hasAppliedFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : (
              <LinkButton href="/admin/dashboard" variant="secondary">
                Return to dashboard
              </LinkButton>
            )
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={orders}
            keyExtractor={(order) => order.id}
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={totalOrders}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}

      {pendingAction && actionCopy && (
        <ConfirmDialog
          open={Boolean(pendingAction)}
          onClose={() => !updatingStatus && setPendingAction(null)}
          onConfirm={handleConfirmAction}
          title={actionCopy.title(pendingAction.order.orderNumber)}
          message={actionCopy.message}
          confirmLabel={actionCopy.confirmLabel}
          variant={actionCopy.variant}
          loading={updatingStatus}
        />
      )}
    </div>
  );
}
