"use client";

import React, { useId } from "react";
import clsx from "clsx";
import { Tag, X } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField from "@/components/ui/FormField";
import { formatPrice } from "@/lib/money";
import { CouponValidationResult } from "@/types/coupon";

export interface CouponFieldProps {
  code: string;
  onCodeChange: (value: string) => void;
  onApply: (e: React.FormEvent) => void;
  onRemove: () => void;
  appliedCoupon: CouponValidationResult | null;
  error?: string | null;
  loading?: boolean;
  className?: string;
}

export default function CouponField({
  code,
  onCodeChange,
  onApply,
  onRemove,
  appliedCoupon,
  error,
  loading = false,
  className,
}: CouponFieldProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;

  return (
    <div className={className}>
      <form onSubmit={onApply} noValidate>
        <FormField
          label="Coupon code"
          htmlFor={inputId}
          error={error ?? undefined}
          errorId={errorId}
        >
          <div className="flex items-stretch gap-2">
            <input
              id={inputId}
              type="text"
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              placeholder="Enter coupon code"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? errorId : undefined}
              className={clsx(
                "min-h-[40px] min-w-0 flex-1 rounded-xl border bg-tile px-3.5 py-2 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35",
                error
                  ? "border-bad focus:border-bad focus-visible:ring-bad/30"
                  : "border-line hover:border-ink-soft/45 focus:border-cobalt"
              )}
            />
            <Button
              type="submit"
              variant="secondary"
              loading={loading}
              disabled={loading}
              className="shrink-0"
            >
              Apply
            </Button>
          </div>
        </FormField>
      </form>

      {appliedCoupon && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-full border border-ok/25 bg-ok-soft px-3 py-1 text-xs font-medium text-ok">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-semibold">{appliedCoupon.code}</span>
            <span className="shrink-0 tabular-nums">
              -{formatPrice(appliedCoupon.discount)}
            </span>
          </span>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove coupon ${appliedCoupon.code}`}
            className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ok hover:bg-ok/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
