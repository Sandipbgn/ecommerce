"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { MessageSquare, Pencil, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { reviewService } from "@/services/review.service";
import { Review } from "@/types/review";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Pagination,
  Skeleton,
  StarRating,
} from "@/components/ui";

export interface ReviewListProps {
  productId: string;
  refreshTrigger?: number;
  onReviewsChanged?: () => void;
}

function ReviewListSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {Array.from({ length: 3 }, (_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-line bg-tile p-5 space-y-3"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 shrink-0" rounded="full" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-32" rounded="md" />
              <Skeleton className="h-3.5 w-24" rounded="full" />
            </div>
          </div>
          <Skeleton className="h-4 w-1/2" rounded="md" />
          <Skeleton className="h-4 w-full" rounded="md" />
          <Skeleton className="h-4 w-4/5" rounded="md" />
        </div>
      ))}
    </div>
  );
}

export default function ReviewList({
  productId,
  refreshTrigger = 0,
  onReviewsChanged,
}: ReviewListProps) {
  const { user } = useAuth();
  const editFieldId = useId();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalReviews, setTotalReviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.getProductReviews(productId, {
        page,
        limit: 5,
      });
      setReviews(res.data);
      setTotalPages(Math.max(1, res.meta.pages));
      setTotalReviews(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load reviews");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [productId, page]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews, refreshTrigger]);

  const startEdit = (review: Review) => {
    setEditingId(review.id);
    setEditRating(review.rating);
    setEditTitle(review.title ?? "");
    setEditBody(review.body ?? "");
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, reviewId: string) => {
    e.preventDefault();
    try {
      setSavingEdit(true);
      await reviewService.updateReview(reviewId, {
        rating: editRating,
        title: editTitle.trim() || undefined,
        body: editBody.trim() || undefined,
      });
      toast.success("Changes saved");
      setEditingId(null);
      await fetchReviews();
      onReviewsChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save changes"));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      setDeleting(true);
      await reviewService.deleteReview(deleteTargetId);
      toast.success("Review deleted");
      setDeleteTargetId(null);
      if (reviews.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await fetchReviews();
      }
      onReviewsChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete review"));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <ReviewListSkeleton />;
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-5 text-sm text-bad">
        <p>{error}</p>
        <Button type="button" variant="secondary" size="sm" onClick={fetchReviews}>
          Retry
        </Button>
      </div>
    );
  }

  if (reviews.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquare className="h-5 w-5" />}
        title="No reviews yet"
        description="Verified buyers can leave a review after purchasing this product."
      />
    );
  }

  return (
    <div className="space-y-4">
      {reviews.map((review) => {
        const isOwner = Boolean(user && user.id === review.userId);
        const isEditing = editingId === review.id;
        const reviewerName = review.user?.name || "Customer";
        const reviewerInitial = reviewerName.charAt(0).toUpperCase();

        return (
          <article
            key={review.id}
            className="rounded-2xl border border-line bg-tile p-5"
          >
            {isEditing ? (
              <form
                onSubmit={(e) => handleSaveEdit(e, review.id)}
                className="space-y-4"
              >
                <FormField label="Rating" required>
                  <div className="flex items-center gap-3">
                    <StarRating
                      rating={editRating}
                      interactive
                      onChange={setEditRating}
                      size="md"
                    />
                    <span className="text-xs tabular-nums text-ink-soft">
                      {editRating} out of 5
                    </span>
                  </div>
                </FormField>

                <Input
                  id={`${editFieldId}-${review.id}-title`}
                  label="Title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Summary of your experience"
                  maxLength={120}
                  wrapperClassName="mb-0"
                />

                <FormField
                  label="Review"
                  htmlFor={`${editFieldId}-${review.id}-body`}
                >
                  <textarea
                    id={`${editFieldId}-${review.id}-body`}
                    rows={3}
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    placeholder="Share details about the product..."
                    className="w-full rounded-xl border border-line bg-tile px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
                  />
                </FormField>

                <div className="flex flex-wrap gap-2.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={savingEdit}
                  >
                    Save changes
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={cancelEdit}
                    disabled={savingEdit}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cobalt-soft text-sm font-semibold text-cobalt"
                    >
                      {reviewerInitial}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {reviewerName}
                        </span>
                        <span className="text-xs tabular-nums text-ink-soft">
                          {new Date(review.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="mt-1">
                        <StarRating rating={review.rating} size="sm" />
                      </div>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => startEdit(review)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-bad hover:bg-bad-soft hover:text-bad"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setDeleteTargetId(review.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </div>

                {review.title && (
                  <h4 className="mt-3 font-display text-base font-semibold text-ink">
                    {review.title}
                  </h4>
                )}
                {review.body && (
                  <p className="mt-1.5 max-w-[68ch] text-sm leading-relaxed text-ink-soft whitespace-pre-line">
                    {review.body}
                  </p>
                )}
              </>
            )}
          </article>
        );
      })}

      <Pagination
        page={page}
        totalPages={totalPages}
        total={totalReviews}
        limit={5}
        onPageChange={setPage}
      />

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleConfirmDelete}
        title="Delete review"
        message="Your review will be permanently removed from this product."
        confirmLabel="Delete review"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
