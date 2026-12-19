"use client";

import React, { ButtonHTMLAttributes, forwardRef } from "react";
import Link, { LinkProps } from "next/link";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "accent"
  | "secondary"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  isLoading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-white border border-transparent hover:bg-cobalt active:bg-cobalt/90",
  accent:
    "bg-cobalt text-white border border-transparent hover:bg-cobalt/90 active:bg-cobalt/85",
  secondary:
    "bg-tile text-ink border border-line hover:bg-paper hover:border-ink-soft/40 active:bg-paper",
  ghost:
    "bg-transparent text-ink border border-transparent hover:bg-paper active:bg-line/40",
  danger:
    "bg-bad text-white border border-transparent hover:bg-bad/90 active:bg-bad/85",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[40px] sm:min-h-[34px] px-3 py-1.5 text-sm gap-1.5",
  md: "min-h-[40px] px-4 py-2 text-sm gap-2",
  lg: "min-h-[44px] px-5 py-2.5 text-base gap-2",
};

const BASE_CLASSES =
  "inline-flex items-center justify-center rounded-xl font-medium whitespace-nowrap select-none cursor-pointer motion-safe:transition-colors motion-safe:duration-150 motion-safe:active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none";

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}) {
  return clsx(
    BASE_CLASSES,
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth && "w-full",
    className
  );
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = "primary",
      size = "md",
      loading = false,
      isLoading = false,
      fullWidth = false,
      leftIcon,
      rightIcon,
      disabled,
      className,
      type = "button",
      ...props
    },
    ref
  ) => {
    const busy = Boolean(loading || isLoading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        className={buttonClasses({ variant, size, fullWidth, className })}
        {...props}
      >
        {busy ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin"
            aria-hidden="true"
          />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!busy && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = "Button";

export interface LinkButtonProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">,
    Pick<LinkProps, "href" | "replace" | "scroll" | "prefetch"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function LinkButton({
  href,
  replace,
  scroll,
  prefetch,
  variant = "primary",
  size = "md",
  fullWidth = false,
  leftIcon,
  rightIcon,
  className,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      href={href}
      replace={replace}
      scroll={scroll}
      prefetch={prefetch}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </Link>
  );
}

export default Button;
