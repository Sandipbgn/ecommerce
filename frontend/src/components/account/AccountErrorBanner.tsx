"use client";

import React from "react";
import { AlertCircle } from "lucide-react";
import Button from "@/components/ui/Button";

export interface AccountErrorBannerProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export default function AccountErrorBanner({
  message,
  onRetry,
  retryLabel = "Try again",
}: AccountErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-4 text-bad sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="text-sm font-medium text-ink">{message}</p>
      </div>
      {onRetry && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="shrink-0"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
