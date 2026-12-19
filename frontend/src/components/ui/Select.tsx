"use client";

import React, { forwardRef, useId, useState } from "react";
import {
  Field,
  Label,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectChangeEvent {
  target: {
    value: string;
    name?: string;
  };
  currentTarget: {
    value: string;
    name?: string;
  };
}

export interface SelectProps {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  name?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  wrapperClassName?: string;
  "aria-label"?: string;
}

const Select = forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      label,
      hint,
      error,
      options = [],
      placeholder,
      value,
      defaultValue = "",
      onChange,
      onValueChange,
      name,
      id,
      disabled = false,
      required = false,
      className,
      wrapperClassName,
      "aria-label": ariaLabel,
    },
    ref
  ) => {
    const generatedId = useId();
    const buttonId = id ?? generatedId;
    const hintId = `${buttonId}-hint`;
    const errorId = `${buttonId}-error`;
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);

    const isControlled = value !== undefined;
    const currentValue = isControlled ? value : uncontrolledValue;

    const allOptions: SelectOption[] = placeholder
      ? [{ value: "", label: placeholder }, ...options]
      : options;

    const selectedOption =
      allOptions.find((opt) => opt.value === currentValue) ?? null;

    const displayLabel =
      selectedOption?.label ?? placeholder ?? "Select an option";

    const isPlaceholderShown =
      !selectedOption || (Boolean(placeholder) && selectedOption.value === "");

    const handleChange = (nextValue: string) => {
      if (!isControlled) {
        setUncontrolledValue(nextValue);
      }
      onValueChange?.(nextValue);
      if (onChange) {
        const synthetic: SelectChangeEvent = {
          target: { value: nextValue, name },
          currentTarget: { value: nextValue, name },
        };
        onChange(synthetic);
      }
    };

    const effectiveWrapperClass =
      wrapperClassName ??
      (className && /\bmb-0\b/.test(className) ? "mb-0" : "mb-4");

    return (
      <Field
        disabled={disabled}
        className={clsx("w-full", effectiveWrapperClass)}
      >
        {label && (
          <Label
            htmlFor={buttonId}
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            {label}
            {required && (
              <span className="ml-0.5 text-bad" aria-hidden="true">
                *
              </span>
            )}
          </Label>
        )}

        <div className="relative">
          {required && (
            <input
              type="text"
              tabIndex={-1}
              aria-hidden="true"
              required
              value={currentValue}
              onChange={() => {}}
              className="pointer-events-none absolute bottom-0 left-1/2 h-0 w-0 opacity-0"
            />
          )}

          <Listbox
            value={currentValue}
            onChange={handleChange}
            disabled={disabled}
            name={name}
          >
            <ListboxButton
              ref={ref}
              id={buttonId}
              aria-label={ariaLabel}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={
                error ? errorId : hint ? hintId : undefined
              }
              className={clsx(
                "flex w-full min-h-[40px] items-center justify-between gap-2 rounded-xl border bg-tile px-3.5 py-2 text-left text-sm motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-soft",
                error
                  ? "border-bad focus:border-bad"
                  : "border-line hover:border-ink-soft/45 data-[open]:border-cobalt",
                isPlaceholderShown ? "text-ink-soft" : "text-ink",
                className
              )}
            >
              <span className="truncate">{displayLabel}</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-ink-soft"
                aria-hidden="true"
              />
            </ListboxButton>

            <ListboxOptions
              anchor={{ to: "bottom start", gap: 6 }}
              transition
              portal
              className="z-50 max-h-64 min-w-[var(--button-width)] max-w-[90vw] overflow-y-auto rounded-2xl border border-line bg-tile p-1.5 shadow-xl focus:outline-none motion-safe:transition motion-safe:duration-150 data-[closed]:opacity-0 data-[closed]:scale-[0.98]"
            >
              {allOptions.length === 0 ? (
                <div className="px-3 py-2 text-sm text-ink-soft">
                  No options available
                </div>
              ) : (
                allOptions.map((opt) => (
                  <ListboxOption
                    key={`${opt.value}-${opt.label}`}
                    value={opt.value}
                    disabled={opt.disabled}
                    className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-ink select-none data-[focus]:bg-paper data-[selected]:bg-cobalt-soft data-[selected]:font-medium data-[selected]:text-cobalt data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45"
                  >
                    <span className="truncate">{opt.label}</span>
                    <Check
                      className="h-4 w-4 shrink-0 text-cobalt opacity-0 group-data-[selected]:opacity-100"
                      aria-hidden="true"
                    />
                  </ListboxOption>
                ))
              )}
            </ListboxOptions>
          </Listbox>
        </div>

        {error ? (
          <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-bad">
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="mt-1.5 text-xs text-ink-soft">
              {hint}
            </p>
          )
        )}
      </Field>
    );
  }
);

Select.displayName = "Select";

export default Select;
