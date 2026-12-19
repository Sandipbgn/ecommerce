"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { AlertCircle, CreditCard, Eye } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { paymentService } from "@/services/payment.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { Payment, PaymentStatus } from "@/types/payment";
import {
  Button,
  DropdownMenu,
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
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

export default function AdminPaymentsPage() {
  const { user, loading: authLoading } = useAuth();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPayments, setTotalPayments] = useState(0);

  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await paymentService.getAdminPayments({
        page,
        limit: PAGE_LIMIT,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      });
      setPayments(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotalPayments(res.meta.total ?? res.data.length);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load payments");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, fromDate, toDate]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchPayments();
    }
  }, [user, fetchPayments]);

  const handleClearFilters = () => {
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(statusFilter || fromDate || toDate);

  const columns: TableColumn<Payment>[] = [
    {
      key: "id",
      header: "Payment",
      render: (payment) => (
        <span className="font-mono text-xs text-ink-soft" title={payment.id}>
          {payment.id.slice(0, 8)}
        </span>
      ),
    },
    {
      key: "order",
      header: "Order",
      render: (payment) => (
        <Link
          href={`/admin/orders/${payment.orderId}`}
          className="font-semibold text-cobalt hover:underline tabular-nums"
        >
          {payment.order
            ? `#${payment.order.orderNumber}`
            : payment.orderId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (payment) => {
        const customer = payment.order?.user ?? payment.user;
        if (!customer) {
          return <span className="text-ink-soft">Unavailable</span>;
        }
        return (
          <div className="min-w-0">
            <p className="font-medium text-ink">{customer.name}</p>
            <p className="text-xs text-ink-soft">{customer.email}</p>
          </div>
        );
      },
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (payment) => (
        <span className="font-semibold text-ink tabular-nums">
          {formatPrice(payment.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (payment) => <StatusBadge status={payment.status} />,
    },
    {
      key: "reference",
      header: "PayPal reference",
      render: (payment) => {
        const ref =
          payment.captureId || payment.paypalOrderId || payment.transactionId;
        return ref ? (
          <span className="font-mono text-xs text-ink-soft">{ref}</span>
        ) : (
          <span className="text-xs text-ink-soft">Not recorded</span>
        );
      },
    },
    {
      key: "date",
      header: "Date",
      render: (payment) => (
        <span className="tabular-nums text-ink-soft">
          {format(new Date(payment.createdAt), "MMM d, yyyy HH:mm")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (payment) => (
        <DropdownMenu
          ariaLabel={`Actions for payment ${payment.id.slice(0, 8)}`}
          items={[
            {
              id: "view-order",
              label: "View order",
              icon: <Eye className="h-4 w-4 text-ink-soft" />,
              href: `/admin/orders/${payment.orderId}`,
            },
          ]}
        />
      ),
    },
  ];

  if (authLoading) {
    return (
      <div aria-busy="true" aria-label="Loading payments" className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" rounded="lg" />
          <Skeleton className="h-4 w-72 max-w-full" rounded="md" />
        </div>
        <Skeleton className="h-20 w-full" rounded="2xl" />
        <TableSkeleton rows={8} columns={8} compact />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        count={loading || error ? undefined : totalPayments}
        description="Inspect payment transactions, PayPal references, and refund statuses."
      />

      <Toolbar
        actions={
          hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleClearFilters}
            >
              Clear filters
            </Button>
          ) : undefined
        }
      >
        <Select
          label="Status"
          placeholder="All statuses"
          value={statusFilter}
          onValueChange={(value) => {
            setStatusFilter(value as PaymentStatus | "");
            setPage(1);
          }}
          options={STATUS_OPTIONS}
          wrapperClassName="mb-0 w-full sm:w-48"
        />

        <Input
          label="From date"
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          wrapperClassName="mb-0 w-full sm:w-44"
        />

        <Input
          label="To date"
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          wrapperClassName="mb-0 w-full sm:w-44"
        />
      </Toolbar>

      {loading ? (
        <TableSkeleton rows={8} columns={8} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load payments"
          description={error}
          action={
            <Button type="button" onClick={fetchPayments}>
              Retry
            </Button>
          }
        />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-5 w-5" aria-hidden="true" />}
          title={hasActiveFilters ? "No matching payments" : "No payments yet"}
          description={
            hasActiveFilters
              ? "Clear the status or date filters to view all payment records."
              : "Payment records will appear here once customers begin checkout."
          }
          action={
            hasActiveFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : (
              <LinkButton href="/admin/orders" variant="secondary">
                View orders
              </LinkButton>
            )
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={payments}
            keyExtractor={(payment) => payment.id}
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={totalPayments}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
