"use client";

import React from "react";
import clsx from "clsx";
import { Minus, Plus } from "lucide-react";

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: "sm" | "md";
  label?: string;
  className?: string;
}

export default function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  disabled = false,
  size = "md",
  label = "Quantity",
  className,
}: QuantityStepperProps) {
  const canDecrement = !disabled && value > min;
  const canIncrement = !disabled && (max === undefined || value < max);

  const btnSize =
    size === "sm"
      ? "h-9 w-9 max-sm:h-10 max-sm:w-10"
      : "h-10 w-10";

  return (
    <div
      role="group"
      aria-label={label}
      className={clsx(
        "inline-flex items-center overflow-hidden rounded-xl border border-line bg-tile",
        disabled && "opacity-55",
        className
      )}
    >
      <button
        type="button"
        onClick={() => canDecrement && onChange(Math.max(min, value - 1))}
        disabled={!canDecrement}
        aria-label="Decrease quantity"
        className={clsx(
          "inline-flex items-center justify-center text-ink hover:bg-paper disabled:cursor-not-allowed disabled:text-ink-soft/45 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cobalt",
          btnSize
        )}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>

      <span
        aria-live="polite"
        className="min-w-[2.5rem] px-2 text-center text-sm font-medium tabular-nums text-ink select-none"
      >
        {value}
      </span>

      <button
        type="button"
        onClick={() =>
          canIncrement &&
          onChange(max !== undefined ? Math.min(max, value + 1) : value + 1)
        }
        disabled={!canIncrement}
        aria-label="Increase quantity"
        className={clsx(
          "inline-flex items-center justify-center text-ink hover:bg-paper disabled:cursor-not-allowed disabled:text-ink-soft/45 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cobalt",
          btnSize
        )}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
