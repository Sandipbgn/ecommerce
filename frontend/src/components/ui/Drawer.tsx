"use client";

import React from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import clsx from "clsx";
import { X } from "lucide-react";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  side?: "left" | "right";
  size?: "sm" | "md" | "lg";
  dark?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DrawerProps["size"]>, string> = {
  sm: "max-w-xs",
  md: "max-w-sm",
  lg: "max-w-md",
};

export default function Drawer({
  open,
  onClose,
  title,
  side = "left",
  size = "md",
  dark = false,
  children,
  footer,
  className,
}: DrawerProps) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-ink/45 backdrop-blur-[2px] motion-safe:transition-opacity motion-safe:duration-200 data-[closed]:opacity-0"
      />

      <div className="fixed inset-0 overflow-hidden">
        <div
          className={clsx(
            "fixed inset-y-0 flex max-w-full",
            side === "left" ? "left-0 pr-10" : "right-0 pl-10"
          )}
        >
          <DialogPanel
            transition
            className={clsx(
              "flex h-full w-screen flex-col shadow-xl motion-safe:transition-transform motion-safe:duration-200",
              SIZE_CLASSES[size],
              side === "left"
                ? "data-[closed]:-translate-x-full"
                : "data-[closed]:translate-x-full",
              dark
                ? "bg-ink text-white border-r border-white/10"
                : "bg-tile text-ink border-line",
              !dark && (side === "left" ? "border-r" : "border-l"),
              className
            )}
          >
            <div
              className={clsx(
                "flex items-center justify-between gap-3 px-5 py-4 border-b",
                dark ? "border-white/10" : "border-line"
              )}
            >
              {title ? (
                <DialogTitle
                  as="h2"
                  className={clsx(
                    "font-display text-lg font-semibold",
                    dark ? "text-white" : "text-ink"
                  )}
                >
                  {title}
                </DialogTitle>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className={clsx(
                  "inline-flex h-10 w-10 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                  dark
                    ? "text-white/75 hover:bg-white/10 hover:text-white"
                    : "text-ink-soft hover:bg-paper hover:text-ink"
                )}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

            {footer && (
              <div
                className={clsx(
                  "border-t px-5 py-4",
                  dark
                    ? "border-white/10 bg-ink"
                    : "border-line bg-paper"
                )}
              >
                {footer}
              </div>
            )}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
