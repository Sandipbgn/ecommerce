"use client";

import React from "react";
import clsx from "clsx";
import { Check } from "lucide-react";

export type CheckoutStepNumber = 1 | 2 | 3;

interface StepDef {
  step: CheckoutStepNumber;
  label: string;
}

const STEPS: StepDef[] = [
  { step: 1, label: "Address" },
  { step: 2, label: "Review" },
  { step: 3, label: "Pay" },
];

export interface CheckoutStepperProps {
  currentStep: CheckoutStepNumber;
  onStepClick?: (step: CheckoutStepNumber) => void;
  className?: string;
}

export default function CheckoutStepper({
  currentStep,
  onStepClick,
  className,
}: CheckoutStepperProps) {
  return (
    <nav
      aria-label="Checkout progress"
      className={clsx(
        "rounded-2xl border border-line bg-tile px-3 py-3 sm:px-6 sm:py-3.5",
        className
      )}
    >
      <ol className="flex items-center justify-between gap-1.5 sm:gap-4">
        {STEPS.map((item, idx) => {
          const isCompleted = item.step < currentStep;
          const isCurrent = item.step === currentStep;
          const isClickable = Boolean(onStepClick && isCompleted);

          const circleClasses = clsx(
            "inline-flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums motion-safe:transition-colors",
            isCompleted && "bg-ok text-white",
            isCurrent && "bg-cobalt text-white",
            !isCompleted &&
              !isCurrent &&
              "border border-line bg-paper text-ink-soft"
          );

          const labelClasses = clsx(
            "text-xs sm:text-sm whitespace-nowrap",
            isCurrent && "font-semibold text-ink",
            isCompleted && "font-medium text-ink",
            !isCompleted && !isCurrent && "font-medium text-ink-soft"
          );

          return (
            <React.Fragment key={item.step}>
              <li className="flex items-center">
                {isClickable ? (
                  <button
                    type="button"
                    onClick={() => onStepClick?.(item.step)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-xl px-1 sm:px-1.5 hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                  >
                    <span className={circleClasses}>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className={labelClasses}>{item.label}</span>
                  </button>
                ) : (
                  <span
                    aria-current={isCurrent ? "step" : undefined}
                    className="inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 px-1 sm:px-1.5"
                  >
                    <span className={circleClasses}>
                      {isCompleted ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        item.step
                      )}
                    </span>
                    <span className={labelClasses}>{item.label}</span>
                  </span>
                )}
              </li>

              {idx < STEPS.length - 1 && (
                <li aria-hidden="true" className="flex-1">
                  <div
                    className={clsx(
                      "h-px w-full",
                      item.step < currentStep ? "bg-ok" : "bg-line"
                    )}
                  />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
