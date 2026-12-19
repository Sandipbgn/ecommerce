"use client";

import React from "react";
import Link from "next/link";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import clsx from "clsx";
import { MoreVertical } from "lucide-react";

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface DropdownMenuProps {
  items: DropdownMenuItem[];
  trigger?: React.ReactNode;
  ariaLabel?: string;
  align?: "left" | "right";
  className?: string;
}

export default function DropdownMenu({
  items,
  trigger,
  ariaLabel = "Open actions menu",
  align = "right",
  className,
}: DropdownMenuProps) {
  return (
    <Menu as="div" className={clsx("relative inline-block text-left", className)}>
      <MenuButton
        aria-label={trigger ? undefined : ariaLabel}
        className={clsx(
          trigger
            ? "inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt rounded-xl"
            : "inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        )}
      >
        {trigger ?? <MoreVertical className="h-4 w-4" aria-hidden="true" />}
      </MenuButton>

      <MenuItems
        anchor={{ to: align === "right" ? "bottom end" : "bottom start", gap: 6 }}
        transition
        portal
        className="z-50 min-w-[180px] rounded-2xl border border-line bg-tile p-1.5 shadow-xl focus:outline-none motion-safe:transition motion-safe:duration-150 data-[closed]:opacity-0 data-[closed]:scale-[0.98]"
      >
        {items.map((item) => (
          <MenuItem key={item.id} disabled={item.disabled}>
            {item.href ? (
              <Link
                href={item.href}
                className={clsx(
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium data-[focus]:bg-paper data-[disabled]:opacity-45",
                  item.danger ? "text-bad" : "text-ink"
                )}
              >
                {item.icon && (
                  <span className="shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span>{item.label}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={item.onClick}
                disabled={item.disabled}
                className={clsx(
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium data-[focus]:bg-paper data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45",
                  item.danger ? "text-bad" : "text-ink"
                )}
              >
                {item.icon && (
                  <span className="shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span>{item.label}</span>
              </button>
            )}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
