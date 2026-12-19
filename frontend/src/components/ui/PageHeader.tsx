"use client";

import React from "react";
import clsx from "clsx";
import Breadcrumbs, { BreadcrumbItem } from "./Breadcrumbs";

export interface PageHeaderProps {
  title: string;
  description?: string;
  count?: number;
  badge?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

export default function PageHeader({
  title,
  description,
  count,
  badge,
  breadcrumbs,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div className={clsx("mb-6 space-y-2", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs items={breadcrumbs} />
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink leading-tight break-words">
              {title}
            </h1>
            {count !== undefined && (
              <span className="inline-flex items-center rounded-full border border-line bg-tile px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-soft">
                {count}
              </span>
            )}
            {badge}
          </div>
          {description && (
            <p className="mt-1 max-w-[68ch] text-sm text-ink-soft">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
