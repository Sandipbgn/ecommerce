"use client";

import React, { useId, useState } from "react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { reviewService } from "@/services/review.service";
import { getErrorMessage } from "@/lib/api-error";
import {
  Button,
  FormField,
  Input,
  LinkButton,
  StarRating,
} from "@/components/ui";

export interface ReviewFormProps {
  productId: string;
  redirectPath?: string;
  onSubmitted?: () => void;
}

export default function ReviewForm({
  productId,
  redirectPath,
  onSubmitted,
}: ReviewFormProps) {
  const { user } = useAuth();
  const bodyId = useId();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  if (!user) {
    const loginHref = `/login?redirect=${encodeURIComponent(
      redirectPath || `/products/${productId}`
    )}`;
    return (
      <div className="rounded-2xl border border-line bg-tile p-5 space-y-3">
        <h3 className="font-display text-lg font-semibold text-ink">
          Write a review
        </h3>
        <p className="text-sm text-ink-soft">
          Purchased this item? Sign in to share your feedback with other
          shoppers.
        </p>
        <div>
          <LinkButton href={loginHref} variant="secondary" size="sm">
            Sign in
          </LinkButton>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    try {
      setSubmitting(true);
      await reviewService.createReview(productId, {
        rating,
        title: title.trim() || undefined,
        body: body.trim() || undefined,
      });
      toast.success("Review submitted");
      setRating(5);
      setTitle("");
      setBody("");
      onSubmitted?.();
    } catch (err) {
      const msg = getErrorMessage(err, "Could not submit review");
      setServerError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-4"
    >
      <div>
        <h3 className="font-display text-lg font-semibold text-ink">
          Write a review
        </h3>
        <p className="mt-1 text-xs text-ink-soft">
          Available for shoppers who purchased this item on a paid, shipped, or
          delivered order.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-bad/25 bg-bad-soft px-3.5 py-2.5 text-sm text-bad"
        >
          {serverError}
        </div>
      )}

      <FormField label="Rating" required>
        <div className="flex items-center gap-3">
          <StarRating
            rating={rating}
            interactive
            onChange={setRating}
            size="md"
          />
          <span className="text-xs tabular-nums text-ink-soft">
            {rating} out of 5
          </span>
        </div>
      </FormField>

      <Input
        id={`${bodyId}-title`}
        label="Title"
        hint="Optional headline for your review"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Summary of your experience"
        maxLength={120}
        wrapperClassName="mb-0"
      />

      <FormField
        label="Review"
        htmlFor={bodyId}
        hint="Optional details about fit, quality, or performance"
      >
        <textarea
          id={bodyId}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Tell other shoppers what stood out..."
          className="w-full rounded-xl border border-line bg-tile px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
        />
      </FormField>

      <Button type="submit" variant="primary" loading={submitting}>
        Submit review
      </Button>
    </form>
  );
}
