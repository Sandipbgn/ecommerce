"use client";

import React from "react";
import clsx from "clsx";

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  className?: string;
  headerClassName?: string;
  render: (row: T) => React.ReactNode;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  emptyMessage?: string;
  density?: "default" | "compact";
  compact?: boolean;
  maxHeightClass?: string;
  onRowClick?: (row: T) => void;
  className?: string;
}

const ALIGN_CLASSES: Record<"left" | "center" | "right", string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export default function Table<T>({
  columns,
  data,
  keyExtractor,
  emptyMessage = "No records found",
  density = "default",
  compact = false,
  maxHeightClass,
  onRowClick,
  className,
}: TableProps<T>) {
  const isCompact = compact || density === "compact";
  const thPad = isCompact ? "px-3.5 py-2.5" : "px-4 py-3";
  const tdPad = isCompact ? "px-3.5 py-2" : "px-4 py-3";

  return (
    <div
      className={clsx(
        "w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-line bg-tile",
        className
      )}
    >
      <div
        className={clsx(
          "w-full max-w-full overflow-x-auto overscroll-x-contain",
          maxHeightClass
        )}
      >
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-paper">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={clsx(
                    "sticky top-0 z-10 border-b border-line bg-paper text-xs font-semibold text-ink-soft whitespace-nowrap",
                    thPad,
                    ALIGN_CLASSES[col.align ?? "left"],
                    col.headerClassName
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-tile">
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-ink-soft"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={clsx(
                    "hover:bg-paper motion-safe:transition-colors",
                    onRowClick && "cursor-pointer"
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={clsx(
                        "whitespace-nowrap text-sm text-ink",
                        tdPad,
                        ALIGN_CLASSES[col.align ?? "left"],
                        col.className
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
