"use client";

import React from "react";
import Link from "next/link";
import clsx from "clsx";

export type StatCardTone = "default" | "cobalt" | "ok" | "warn" | "bad";

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  href?: string;
  tone?: StatCardTone;
  className?: string;
}

const ICON_TONE_CLASSES: Record<StatCardTone, string> = {
  default: "bg-paper text-ink-soft",
  cobalt: "bg-cobalt-soft text-cobalt",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export default function StatCard({
  label,
  value,
  hint,
  icon,
  href,
  tone = "default",
  className,
}: StatCardProps) {
  const content = (
    <div
      className={clsx(
        "rounded-2xl border border-line bg-tile p-5",
        href &&
          "hover:border-ink-soft/40 motion-safe:transition-colors",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-soft">{label}</p>
        {icon && (
          <span
            className={clsx(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              ICON_TONE_CLASSES[tone]
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-[1.75rem] font-bold tracking-tight text-ink tabular-nums leading-none">
        {value}
      </p>
      {hint && <p className="mt-2 text-xs text-ink-soft">{hint}</p>}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2"
      >
        {content}
      </Link>
    );
  }

  return content;
}
