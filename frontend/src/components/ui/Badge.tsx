"use client";

import React from "react";
import clsx from "clsx";
import { Coupon } from "@/types/coupon";

export type BadgeVariant =
  | "default"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "deal";

export interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-paper text-ink-soft border border-line",
  success: "bg-ok-soft text-ok border border-ok/20",
  warning: "bg-warn-soft text-warn border border-warn/20",
  danger: "bg-bad-soft text-bad border border-bad/20",
  info: "bg-cobalt-soft text-cobalt border border-cobalt/20",
  deal: "bg-deal/10 text-deal border border-deal/20",
};

export interface StatusMeta {
  variant: BadgeVariant;
  label: string;
  dotClass: string;
  barClass: string;
  hex: string;
}

export const STATUS_COLOR_MAP = {
  pending: {
    variant: "warning",
    label: "Pending",
    dotClass: "bg-warn",
    barClass: "bg-warn",
    hex: "#B7791F",
  },
  paid: {
    variant: "success",
    label: "Paid",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  completed: {
    variant: "success",
    label: "Completed",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  shipped: {
    variant: "info",
    label: "Shipped",
    dotClass: "bg-cobalt",
    barClass: "bg-cobalt",
    hex: "#2447E0",
  },
  delivered: {
    variant: "success",
    label: "Delivered",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  cancelled: {
    variant: "danger",
    label: "Cancelled",
    dotClass: "bg-bad",
    barClass: "bg-bad",
    hex: "#C2321F",
  },
  failed: {
    variant: "danger",
    label: "Failed",
    dotClass: "bg-bad",
    barClass: "bg-bad",
    hex: "#C2321F",
  },
  refunded: {
    variant: "default",
    label: "Refunded",
    dotClass: "bg-ink-soft",
    barClass: "bg-ink-soft",
    hex: "#4A5667",
  },
  visible: {
    variant: "success",
    label: "Visible",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  hidden: {
    variant: "default",
    label: "Hidden",
    dotClass: "bg-ink-soft",
    barClass: "bg-ink-soft",
    hex: "#4A5667",
  },
  active: {
    variant: "success",
    label: "Active",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  inactive: {
    variant: "default",
    label: "Inactive",
    dotClass: "bg-ink-soft",
    barClass: "bg-ink-soft",
    hex: "#4A5667",
  },
  scheduled: {
    variant: "info",
    label: "Scheduled",
    dotClass: "bg-cobalt",
    barClass: "bg-cobalt",
    hex: "#2447E0",
  },
  expired: {
    variant: "danger",
    label: "Expired",
    dotClass: "bg-bad",
    barClass: "bg-bad",
    hex: "#C2321F",
  },
  in_stock: {
    variant: "success",
    label: "In stock",
    dotClass: "bg-ok",
    barClass: "bg-ok",
    hex: "#12805C",
  },
  low_stock: {
    variant: "warning",
    label: "Low stock",
    dotClass: "bg-warn",
    barClass: "bg-warn",
    hex: "#B7791F",
  },
  out_of_stock: {
    variant: "danger",
    label: "Out of stock",
    dotClass: "bg-bad",
    barClass: "bg-bad",
    hex: "#C2321F",
  },
} as const satisfies Record<string, StatusMeta>;

export type KnownStatus = keyof typeof STATUS_COLOR_MAP;

export function getStatusMeta(status: string): StatusMeta {
  const normalized = status.trim().toLowerCase();
  if (normalized in STATUS_COLOR_MAP) {
    return STATUS_COLOR_MAP[normalized as KnownStatus];
  }
  const formatted = normalized
    ? normalized.charAt(0).toUpperCase() + normalized.slice(1).replace(/_/g, " ")
    : "Unknown";
  return {
    variant: "default",
    label: formatted,
    dotClass: "bg-ink-soft",
    barClass: "bg-ink-soft",
    hex: "#4A5667",
  };
}

export function getCouponStatus(
  coupon: Pick<
    Coupon,
    "isActive" | "startsAt" | "expiresAt" | "usageLimit" | "usedCount"
  >,
  now = new Date()
): "active" | "inactive" | "scheduled" | "expired" {
  if (!coupon.isActive) return "inactive";
  if (coupon.startsAt && new Date(coupon.startsAt) > now) return "scheduled";
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) return "expired";
  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return "expired";
  }
  return "active";
}

export default function Badge({
  children,
  variant = "default",
  className,
}: BadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium leading-5 whitespace-nowrap",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export interface StatusBadgeProps {
  status: string;
  label?: string;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  showDot = true,
  className,
}: StatusBadgeProps) {
  const meta = getStatusMeta(status);
  return (
    <Badge variant={meta.variant} className={className}>
      {showDot && (
        <span
          className={clsx("h-1.5 w-1.5 shrink-0 rounded-full", meta.dotClass)}
          aria-hidden="true"
        />
      )}
      <span>{label ?? meta.label}</span>
    </Badge>
  );
}
