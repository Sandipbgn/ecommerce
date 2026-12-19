"use client";

import React from "react";
import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import clsx from "clsx";

export interface TabItem {
  id: string;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
  content: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  defaultIndex?: number;
  selectedIndex?: number;
  onChange?: (index: number) => void;
  variant?: "underline" | "pills";
  className?: string;
  panelClassName?: string;
}

export default function Tabs({
  items,
  defaultIndex,
  selectedIndex,
  onChange,
  variant = "underline",
  className,
  panelClassName,
}: TabsProps) {
  return (
    <TabGroup
      defaultIndex={defaultIndex}
      selectedIndex={selectedIndex}
      onChange={onChange}
      className={className}
    >
      <TabList
        className={clsx(
          variant === "underline"
            ? "flex items-center gap-1 overflow-x-auto border-b border-line no-scrollbar"
            : "inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-paper p-1"
        )}
      >
        {items.map((item) => (
          <Tab
            key={item.id}
            disabled={item.disabled}
            className={({ selected }) =>
              clsx(
                "inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap text-sm font-medium motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-45",
                variant === "underline"
                  ? clsx(
                      "-mb-px border-b-2 px-3.5 py-2.5",
                      selected
                        ? "border-ink text-ink font-semibold"
                        : "border-transparent text-ink-soft hover:border-line hover:text-ink"
                    )
                  : clsx(
                      "rounded-lg px-3.5 py-1.5",
                      selected
                        ? "bg-tile text-ink shadow-xs font-semibold"
                        : "text-ink-soft hover:text-ink"
                    )
              )
            }
          >
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== null && (
              <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-medium tabular-nums text-ink-soft">
                {item.badge}
              </span>
            )}
          </Tab>
        ))}
      </TabList>

      <TabPanels className={clsx("mt-4", panelClassName)}>
        {items.map((item) => (
          <TabPanel
            key={item.id}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 rounded-xl"
          >
            {item.content}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  );
}

export { TabGroup, TabList, Tab, TabPanels, TabPanel };
