"use client";

import React from "react";
import {
  Disclosure as HeadlessDisclosure,
  DisclosureButton,
  DisclosurePanel,
} from "@headlessui/react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";

export interface DisclosureProps {
  title: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  dark?: boolean;
  className?: string;
  panelClassName?: string;
}

export default function Disclosure({
  title,
  children,
  defaultOpen = false,
  dark = false,
  className,
  panelClassName,
}: DisclosureProps) {
  return (
    <HeadlessDisclosure
      as="div"
      defaultOpen={defaultOpen}
      className={clsx(
        "rounded-2xl border",
        dark ? "border-white/10 bg-white/5" : "border-line bg-tile",
        className
      )}
    >
      {({ open }) => (
        <>
          <DisclosureButton
            className={clsx(
              "flex w-full min-h-[44px] items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
              dark ? "text-white hover:bg-white/5" : "text-ink hover:bg-paper"
            )}
          >
            <span>{title}</span>
            <ChevronDown
              className={clsx(
                "h-4 w-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150",
                dark ? "text-white/70" : "text-ink-soft",
                open && "rotate-180"
              )}
              aria-hidden="true"
            />
          </DisclosureButton>
          <DisclosurePanel
            transition
            className={clsx(
              "px-4 pb-4 pt-1 text-sm motion-safe:transition motion-safe:duration-150 data-[closed]:opacity-0",
              dark ? "text-white/80" : "text-ink-soft",
              panelClassName
            )}
          >
            {children}
          </DisclosurePanel>
        </>
      )}
    </HeadlessDisclosure>
  );
}
