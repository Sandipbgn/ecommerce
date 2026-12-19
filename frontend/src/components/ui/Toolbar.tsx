"use client";

import React from "react";
import clsx from "clsx";

export interface ToolbarProps {
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export default function Toolbar({
  children,
  actions,
  className,
}: ToolbarProps) {
  return (
    <div
      className={clsx(
        "mb-5 rounded-2xl border border-line bg-tile p-4",
        className
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
          {children}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
