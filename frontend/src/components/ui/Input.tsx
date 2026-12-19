"use client";

import React, { forwardRef, InputHTMLAttributes, useId } from "react";
import clsx from "clsx";
import FormField from "./FormField";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  wrapperClassName?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      leftIcon,
      rightElement,
      wrapperClassName,
      className,
      id,
      required,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;

    const describedBy =
      [
        ariaDescribedBy,
        error ? errorId : hint ? hintId : undefined,
      ]
        .filter(Boolean)
        .join(" ") || undefined;

    const effectiveWrapperClass =
      wrapperClassName ??
      (className && /\bmb-0\b/.test(className) ? "mb-0" : "mb-4");

    return (
      <FormField
        label={label}
        htmlFor={inputId}
        hint={hint}
        hintId={hintId}
        error={error}
        errorId={errorId}
        required={required}
        className={effectiveWrapperClass}
      >
        <div className="relative flex min-w-0 items-center">
          {leftIcon && (
            <span
              className="pointer-events-none absolute left-3.5 flex items-center text-ink-soft"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={clsx(
              "w-full min-w-0 min-h-[40px] rounded-xl border bg-tile px-3.5 py-2 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-soft",
              error
                ? "border-bad focus:border-bad focus-visible:ring-bad/30"
                : "border-line hover:border-ink-soft/45 focus:border-cobalt",
              Boolean(leftIcon) && "pl-10",
              Boolean(rightElement) && "pr-10",
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-2.5 flex items-center">
              {rightElement}
            </div>
          )}
        </div>
      </FormField>
    );
  }
);

Input.displayName = "Input";

export default Input;
