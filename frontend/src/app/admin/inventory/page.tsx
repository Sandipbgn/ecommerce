"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { format } from "date-fns";
import {
  AlertCircle,
  Edit3,
  History,
  Search,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { inventoryService } from "@/services/inventory.service";
import { getErrorMessage } from "@/lib/api-error";
import { InventoryRow, StockMovement, StockReason } from "@/types/admin";
import Badge, { BadgeVariant, StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import FormField from "@/components/ui/FormField";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import Select from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toggle from "@/components/ui/Toggle";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 10;

const REASON_META: Record<
  StockReason,
  { variant: BadgeVariant; label: string }
> = {
  initial: { variant: "info", label: "Initial" },
  restock: { variant: "success", label: "Restock" },
  adjustment: { variant: "warning", label: "Adjustment" },
  order: { variant: "default", label: "Order" },
  cancel: { variant: "info", label: "Cancel" },
  refund: { variant: "danger", label: "Refund" },
};

function getStockBadge(stock: number) {
  if (stock <= 0) {
    return { status: "out_of_stock", label: `Out of stock (${stock})` };
  }
  if (stock <= 5) {
    return { status: "low_stock", label: `Low (${stock})` };
  }
  return { status: "in_stock", label: `In stock (${stock})` };
}

export default function AdminInventoryPage() {
  const noteInputId = useId();

  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Adjust modal state
  const [adjustTarget, setAdjustTarget] = useState<InventoryRow | null>(null);
  const [deltaInput, setDeltaInput] = useState("");
  const [reason, setReason] = useState<"restock" | "adjustment">("restock");
  const [note, setNote] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  // History modal state
  const [historyTarget, setHistoryTarget] = useState<InventoryRow | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);

  const fetchInventory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await inventoryService.getInventory({
        search: search || undefined,
        lowStock: lowStockOnly ? true : undefined,
        page,
        limit: PAGE_LIMIT,
      });
      setRows(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load inventory. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly, page]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const fetchMovements = useCallback(
    async (target: InventoryRow, targetPage: number) => {
      try {
        setHistoryLoading(true);
        setHistoryError(null);
        const res = await inventoryService.getMovements({
          productId: target.productId,
          variantId: target.variantId ?? undefined,
          page: targetPage,
          limit: PAGE_LIMIT,
        });
        setMovements(res.data);
        setHistoryTotalPages(res.meta.pages || 1);
        setHistoryTotal(res.meta.total);
      } catch (err) {
        const msg = getErrorMessage(
          err,
          "Could not load stock history. Try again."
        );
        setHistoryError(msg);
        toast.error(msg);
      } finally {
        setHistoryLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (historyTarget) {
      fetchMovements(historyTarget, historyPage);
    }
  }, [historyTarget, historyPage, fetchMovements]);

  const hasFilters = Boolean(search || lowStockOnly);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setLowStockOnly(false);
    setPage(1);
  };

  const openAdjustModal = (row: InventoryRow) => {
    setAdjustTarget(row);
    setDeltaInput("");
    setReason("restock");
    setNote("");
  };

  const closeAdjustModal = () => {
    if (adjusting) return;
    setAdjustTarget(null);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;

    const delta = Number(deltaInput);
    if (!Number.isInteger(delta) || delta === 0) {
      toast.error("Delta must be a non-zero whole number.");
      return;
    }

    try {
      setAdjusting(true);
      await inventoryService.adjustInventory({
        productId: adjustTarget.productId,
        ...(adjustTarget.variantId
          ? { variantId: adjustTarget.variantId }
          : {}),
        delta,
        reason,
        note: note.trim() || undefined,
      });
      toast.success("Stock adjusted");
      setAdjustTarget(null);
      await fetchInventory();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not adjust stock. Try again."));
    } finally {
      setAdjusting(false);
    }
  };

  const openHistoryModal = (row: InventoryRow) => {
    setHistoryTarget(row);
    setHistoryPage(1);
    setHistoryTotal(0);
    setMovements([]);
  };

  const closeHistoryModal = () => {
    setHistoryTarget(null);
    setMovements([]);
    setHistoryError(null);
  };

  const parsedDelta = Number(deltaInput);
  const hasValidDelta =
    deltaInput.trim() !== "" && Number.isInteger(parsedDelta);
  const projectedStock =
    adjustTarget && hasValidDelta ? adjustTarget.stock + parsedDelta : null;

  const inventoryColumns: TableColumn<InventoryRow>[] = [
    {
      key: "name",
      header: "Product",
      render: (row) => (
        <Link
          href={`/admin/products/edit/${row.productId}`}
          className="font-medium text-ink hover:text-cobalt"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: "variant",
      header: "Variant",
      render: (row) => (
        <span className="text-ink-soft">{row.variantName ?? "—"}</span>
      ),
    },
    {
      key: "sku",
      header: "SKU",
      render: (row) =>
        row.sku ? (
          <span className="font-mono text-xs text-ink-soft">{row.sku}</span>
        ) : (
          <span className="text-ink-soft">—</span>
        ),
    },
    {
      key: "stock",
      header: "Stock",
      align: "right",
      render: (row) => {
        const badge = getStockBadge(row.stock);
        return <StatusBadge status={badge.status} label={badge.label} />;
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <DropdownMenu
          ariaLabel={`Actions for ${row.name}${row.variantName ? ` ${row.variantName}` : ""}`}
          items={[
            {
              id: "adjust",
              label: "Adjust stock",
              icon: <SlidersHorizontal className="h-4 w-4 text-ink-soft" />,
              onClick: () => openAdjustModal(row),
            },
            {
              id: "history",
              label: "View history",
              icon: <History className="h-4 w-4 text-ink-soft" />,
              onClick: () => openHistoryModal(row),
            },
            {
              id: "product",
              label: "Edit product",
              icon: <Edit3 className="h-4 w-4 text-ink-soft" />,
              href: `/admin/products/edit/${row.productId}`,
            },
          ]}
        />
      ),
    },
  ];

  const movementColumns: TableColumn<StockMovement>[] = [
    {
      key: "date",
      header: "Date",
      render: (m) => (
        <span className="text-xs tabular-nums text-ink-soft">
          {format(new Date(m.createdAt), "MMM d, yyyy HH:mm")}
        </span>
      ),
    },
    {
      key: "delta",
      header: "Change",
      align: "right",
      render: (m) => (
        <span
          className={clsx(
            "font-mono font-semibold tabular-nums",
            m.delta > 0 ? "text-ok" : "text-bad"
          )}
        >
          {m.delta > 0 ? `+${m.delta}` : m.delta}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (m) => {
        const meta = REASON_META[m.reason] ?? {
          variant: "default" as BadgeVariant,
          label: m.reason,
        };
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      key: "note",
      header: "Note",
      render: (m) => (
        <span className="block max-w-xs whitespace-normal break-words text-sm text-ink-soft">
          {m.note ?? "—"}
        </span>
      ),
    },
    {
      key: "ref",
      header: "Reference",
      render: (m) =>
        m.refId ? (
          <span className="font-mono text-xs text-ink-soft">{m.refId}</span>
        ) : (
          <span className="text-ink-soft">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        count={!loading && !error ? total : undefined}
        description="Monitor stock across products and variants and record adjustments."
      />

      <form onSubmit={handleSearchSubmit}>
        <Toolbar
          actions={
            <>
              <Button type="submit" variant="secondary">
                Search
              </Button>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleResetFilters}
                >
                  Clear filters
                </Button>
              )}
            </>
          }
        >
          <div className="w-full sm:w-72">
            <Input
              label="Search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Product, variant, or SKU"
              leftIcon={<Search className="h-4 w-4" />}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-auto sm:pb-0.5">
            <Toggle
              label="Low stock only"
              description="5 or fewer units left"
              checked={lowStockOnly}
              onChange={(checked) => {
                setLowStockOnly(checked);
                setPage(1);
              }}
            />
          </div>
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={6} columns={5} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load inventory"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchInventory}>
              Try again
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Warehouse className="h-5 w-5" aria-hidden="true" />}
          title={
            hasFilters ? "No matching inventory items" : "No inventory items yet"
          }
          description={
            hasFilters
              ? "Clear your search or turn off the low-stock filter."
              : "Active products and variants will appear here once added."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleResetFilters}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table
            columns={inventoryColumns}
            data={rows}
            keyExtractor={(row) =>
              `${row.productId}:${row.variantId ?? "base"}`
            }
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={closeAdjustModal}
        title="Adjust stock"
        description="Positive numbers restock; negative numbers deduct."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={closeAdjustModal}
              disabled={adjusting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="adjust-stock-form"
              loading={adjusting}
            >
              Adjust stock
            </Button>
          </>
        }
      >
        {adjustTarget && (
          <form
            id="adjust-stock-form"
            onSubmit={handleAdjustSubmit}
            className="space-y-4"
          >
            <div className="rounded-xl border border-line bg-paper p-3.5 text-sm">
              <p className="font-medium text-ink">
                {adjustTarget.name}
                {adjustTarget.variantName
                  ? ` (${adjustTarget.variantName})`
                  : ""}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-ink-soft">
                <span>
                  Current stock:{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {adjustTarget.stock}
                  </strong>
                </span>
                {projectedStock !== null && (
                  <span
                    className={clsx(
                      "tabular-nums",
                      projectedStock < 0 ? "font-medium text-bad" : "text-ink-soft"
                    )}
                  >
                    New stock:{" "}
                    <strong className="font-semibold">{projectedStock}</strong>
                  </span>
                )}
              </div>
            </div>

            <Input
              label="Delta"
              type="number"
              step="1"
              value={deltaInput}
              onChange={(e) => setDeltaInput(e.target.value)}
              placeholder="e.g. 10 or -2"
              hint="Enter a positive or negative whole number."
              wrapperClassName="mb-0"
              required
            />

            <Select
              label="Reason"
              value={reason}
              onValueChange={(val) =>
                setReason(val as "restock" | "adjustment")
              }
              options={[
                { value: "restock", label: "Restock" },
                { value: "adjustment", label: "Adjustment" },
              ]}
              wrapperClassName="mb-0"
              required
            />

            <FormField label="Note" htmlFor={noteInputId}>
              <textarea
                id={noteInputId}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Optional reason for this stock change..."
                className="w-full rounded-xl border border-line bg-tile px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors hover:border-ink-soft/45 focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
              />
            </FormField>
          </form>
        )}
      </Modal>

      {/* Stock Movement History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={closeHistoryModal}
        title={
          historyTarget
            ? `Stock history: ${historyTarget.name}${
                historyTarget.variantName
                  ? ` (${historyTarget.variantName})`
                  : ""
              }`
            : "Stock history"
        }
        maxWidthClass="max-w-3xl"
        footer={
          <Button
            type="button"
            variant="secondary"
            onClick={closeHistoryModal}
          >
            Close
          </Button>
        }
      >
        {historyLoading ? (
          <TableSkeleton rows={4} columns={5} compact />
        ) : historyError ? (
          <EmptyState
            icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
            title="Could not load stock history"
            description={historyError}
            action={
              historyTarget ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fetchMovements(historyTarget, historyPage)}
                >
                  Try again
                </Button>
              ) : undefined
            }
          />
        ) : movements.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" aria-hidden="true" />}
            title="No stock movements"
            description="No movements have been recorded for this item yet."
          />
        ) : (
          <div>
            <Table
              columns={movementColumns}
              data={movements}
              keyExtractor={(m) => m.id}
              compact
            />
            <Pagination
              page={historyPage}
              totalPages={historyTotalPages}
              total={historyTotal}
              limit={PAGE_LIMIT}
              onPageChange={setHistoryPage}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
