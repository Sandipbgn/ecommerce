"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  Eye,
  EyeOff,
  MessageSquare,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { reviewService } from "@/services/review.service";
import { productService } from "@/services/product.service";
import { getErrorMessage } from "@/lib/api-error";
import { Product } from "@/types/product";
import { Review, ReviewStatus } from "@/types/review";
import { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import Select, { SelectOption } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import StarRating from "@/components/ui/StarRating";
import Table, { TableColumn } from "@/components/ui/Table";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 10;

const STATUS_OPTIONS: SelectOption[] = [
  { value: "visible", label: "Visible" },
  { value: "hidden", label: "Hidden" },
];

export default function AdminReviewsPage() {
  const { user, loading: authLoading } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "">("");
  const [productFilter, setProductFilter] = useState("");

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [viewingReview, setViewingReview] = useState<Review | null>(null);
  const [deletingReview, setDeletingReview] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await productService.getAdminProducts({ limit: 100 });
      setProducts(res.data);
    } catch {
      // Non-blocking: product filter select simply stays empty
    }
  }, []);

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.getAdminReviews({
        page,
        limit: PAGE_LIMIT,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(productFilter ? { productId: productFilter } : {}),
      });
      setReviews(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load reviews. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, productFilter]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchProducts();
    }
  }, [user, fetchProducts]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchReviews();
    }
  }, [user, fetchReviews]);

  const hasFilters = Boolean(statusFilter || productFilter);

  const handleClearFilters = () => {
    setStatusFilter("");
    setProductFilter("");
    setPage(1);
  };

  const handleToggleStatus = async (review: Review) => {
    const nextStatus: ReviewStatus =
      review.status === "visible" ? "hidden" : "visible";
    try {
      setUpdatingId(review.id);
      const updated = await reviewService.updateReviewStatus(
        review.id,
        nextStatus
      );
      if (viewingReview?.id === review.id) {
        setViewingReview(updated);
      }
      toast.success(nextStatus === "hidden" ? "Review hidden" : "Review shown");
      await fetchReviews();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not update review visibility. Try again.")
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingReview) return;
    try {
      setDeleting(true);
      await reviewService.deleteAdminReview(deletingReview.id);
      if (viewingReview?.id === deletingReview.id) {
        setViewingReview(null);
      }
      toast.success("Review deleted");
      setDeletingReview(null);
      await fetchReviews();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not delete review. Try again.")
      );
    } finally {
      setDeleting(false);
    }
  };

  const productOptions: SelectOption[] = products.map((p) => ({
    value: p.id,
    label: p.name,
  }));

  const columns: TableColumn<Review>[] = [
    {
      key: "product",
      header: "Product",
      render: (r) => (
        <Link
          href={`/admin/products/edit/${r.productId}`}
          className="block max-w-[200px] truncate font-medium text-ink hover:text-cobalt"
        >
          {r.product?.name ?? r.productId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (r) => (
        <span className="text-ink-soft">
          {r.user?.name ?? r.userId.slice(0, 8)}
        </span>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      render: (r) => <StarRating rating={r.rating} />,
    },
    {
      key: "content",
      header: "Review",
      render: (r) => (
        <div className="min-w-[180px] max-w-xs whitespace-normal">
          {r.title && <div className="font-medium text-ink">{r.title}</div>}
          {r.body ? (
            <p className="line-clamp-2 text-xs text-ink-soft">{r.body}</p>
          ) : (
            !r.title && <span className="text-xs text-ink-soft">—</span>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "date",
      header: "Date",
      render: (r) => (
        <span className="text-xs tabular-nums text-ink-soft">
          {format(new Date(r.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => {
        const isSaving = updatingId === r.id;
        return (
          <DropdownMenu
            ariaLabel={`Actions for review by ${r.user?.name ?? "customer"}`}
            items={[
              {
                id: "view",
                label: "View review",
                icon: <MessageSquare className="h-4 w-4 text-ink-soft" />,
                onClick: () => setViewingReview(r),
              },
              {
                id: "toggle",
                label: r.status === "visible" ? "Hide review" : "Show review",
                icon:
                  r.status === "visible" ? (
                    <EyeOff className="h-4 w-4 text-ink-soft" />
                  ) : (
                    <Eye className="h-4 w-4 text-ink-soft" />
                  ),
                disabled: isSaving,
                onClick: () => handleToggleStatus(r),
              },
              {
                id: "delete",
                label: "Delete review",
                icon: <Trash2 className="h-4 w-4" />,
                danger: true,
                disabled: isSaving,
                onClick: () => setDeletingReview(r),
              },
            ]}
          />
        );
      },
    },
  ];

  if (authLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Reviews" />
        <TableSkeleton rows={6} columns={7} compact />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reviews"
        count={!loading && !error ? total : undefined}
        description="Moderate customer reviews and control storefront visibility."
      />

      <Toolbar
        actions={
          hasFilters ? (
            <Button type="button" variant="ghost" onClick={handleClearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      >
        <div className="w-full sm:w-44">
          <Select
            label="Status"
            placeholder="All statuses"
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val as ReviewStatus | "");
              setPage(1);
            }}
            options={STATUS_OPTIONS}
            wrapperClassName="mb-0"
          />
        </div>

        <div className="w-full sm:w-64">
          <Select
            label="Product"
            placeholder="All products"
            value={productFilter}
            onValueChange={(val) => {
              setProductFilter(val);
              setPage(1);
            }}
            options={productOptions}
            wrapperClassName="mb-0"
          />
        </div>
      </Toolbar>

      {loading ? (
        <TableSkeleton rows={6} columns={7} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load reviews"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchReviews}>
              Try again
            </Button>
          }
        />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<Star className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching reviews" : "No reviews yet"}
          description={
            hasFilters
              ? "Clear the status or product filter to view all reviews."
              : "Customer reviews will appear here after paid orders."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={reviews}
            keyExtractor={(r) => r.id}
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Review Inspection Modal */}
      <Modal
        open={viewingReview !== null}
        onClose={() => setViewingReview(null)}
        title="Review details"
        footer={
          viewingReview ? (
            <>
              <Button
                type="button"
                variant="danger"
                onClick={() => setDeletingReview(viewingReview)}
              >
                Delete review
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={updatingId === viewingReview.id}
                onClick={() => handleToggleStatus(viewingReview)}
              >
                {viewingReview.status === "visible"
                  ? "Hide review"
                  : "Show review"}
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => setViewingReview(null)}
              >
                Close
              </Button>
            </>
          ) : undefined
        }
      >
        {viewingReview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper p-3.5 text-sm">
              <div>
                <p className="font-medium text-ink">
                  {viewingReview.product?.name ??
                    viewingReview.productId.slice(0, 8)}
                </p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  By {viewingReview.user?.name ?? viewingReview.userId.slice(0, 8)}{" "}
                  on {format(new Date(viewingReview.createdAt), "MMM d, yyyy")}
                </p>
              </div>
              <StatusBadge status={viewingReview.status} />
            </div>

            <div>
              <StarRating rating={viewingReview.rating} size="md" />
              {viewingReview.title && (
                <h3 className="mt-2 font-display text-base font-semibold text-ink">
                  {viewingReview.title}
                </h3>
              )}
              <p className="mt-1.5 max-w-[68ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
                {viewingReview.body || "No written comment provided."}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deletingReview !== null}
        onClose={() => !deleting && setDeletingReview(null)}
        onConfirm={handleConfirmDelete}
        title="Delete review"
        message="Permanently delete this review? Product rating averages will be recalculated."
        confirmLabel="Delete review"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
