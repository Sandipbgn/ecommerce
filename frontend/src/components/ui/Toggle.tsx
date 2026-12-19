"use client";

import React from "react";
import { Description, Field, Label, Switch } from "@headlessui/react";
import clsx from "clsx";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  name?: string;
  className?: string;
}

export default function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  name,
  className,
}: ToggleProps) {
  return (
    <Field
      disabled={disabled}
      className={clsx(
        "flex items-center justify-between gap-4 min-h-[40px]",
        disabled && "opacity-55",
        className
      )}
    >
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && (
            <Label className="block cursor-pointer text-sm font-medium text-ink select-none">
              {label}
            </Label>
          )}
          {description && (
            <Description className="text-xs text-ink-soft">
              {description}
            </Description>
          )}
        </div>
      )}

      <Switch
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        name={name}
        className={clsx(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 disabled:cursor-not-allowed",
          checked ? "bg-cobalt" : "bg-line"
        )}
      >
        <span
          aria-hidden="true"
          className={clsx(
            "pointer-events-none inline-block h-5 w-5 rounded-full bg-tile shadow-xs motion-safe:transition-transform motion-safe:duration-150",
            checked ? "translate-x-5" : "translate-x-0"
          )}
        />
      </Switch>
    </Field>
  );
}
