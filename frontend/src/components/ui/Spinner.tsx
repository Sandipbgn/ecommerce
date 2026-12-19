"use client";

import React from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SpinnerProps["size"]>, string> = {
  sm: "h-4 w-4",
  md: "h-7 w-7",
  lg: "h-10 w-10",
};

export default function Spinner({ size = "lg", className }: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={clsx("inline-flex items-center justify-center text-cobalt", className)}
    >
      <Loader2
        className={clsx(
          "animate-spin motion-reduce:animate-[spin_3s_linear_infinite]",
          SIZE_CLASSES[size]
        )}
        aria-hidden="true"
      />
    </div>
  );
}
