"use client";

import React from "react";
import clsx from "clsx";
import { Inbox } from "lucide-react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export default function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-line bg-tile px-6 py-10 text-center",
        className
      )}
    >
      <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-paper text-ink-soft">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mx-auto mt-1.5 max-w-[46ch] text-sm text-ink-soft">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
