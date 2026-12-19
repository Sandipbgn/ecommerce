"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Edit3, Layers, Plus, Trash2, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import {
  CreateVariantInput,
  ProductVariant,
  UpdateVariantInput,
} from "@/types/product";
import Badge, { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Table, { TableColumn } from "@/components/ui/Table";
import Toggle from "@/components/ui/Toggle";

interface VariantManagerProps {
  productId: string;
  productPrice: number;
  variants: ProductVariant[];
  onRefresh: () => Promise<void>;
}

interface AttributeRow {
  key: string;
  value: string;
}

interface VariantFormState {
  name: string;
  sku: string;
  price: string;
  stock: string;
  isActive: boolean;
  attributes: AttributeRow[];
}

const EMPTY_FORM: VariantFormState = {
  name: "",
  sku: "",
  price: "",
  stock: "0",
  isActive: true,
  attributes: [],
};

function getStockBadgeProps(stock: number) {
  if (stock <= 0) {
    return { status: "out_of_stock", label: "Out of stock (0)" };
  }
  if (stock <= 5) {
    return { status: "low_stock", label: `Low (${stock})` };
  }
  return { status: "in_stock", label: `In stock (${stock})` };
}

export default function VariantManager({
  productId,
  productPrice,
  variants,
  onRefresh,
}: VariantManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductVariant | null>(null);
  const [form, setForm] = useState<VariantFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [deactivateTarget, setDeactivateTarget] =
    useState<ProductVariant | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (variant: ProductVariant) => {
    setEditing(variant);
    const attrRows = Object.entries(variant.attributes ?? {}).map(
      ([key, value]) => ({ key, value: String(value) })
    );
    setForm({
      name: variant.name,
      sku: variant.sku ?? "",
      price: variant.price !== null ? String(variant.price) : "",
      stock: String(variant.stock),
      isActive: variant.isActive,
      attributes: attrRows,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditing(null);
  };

  const addAttributeRow = () => {
    setForm((prev) => ({
      ...prev,
      attributes: [...prev.attributes, { key: "", value: "" }],
    }));
  };

  const updateAttributeRow = (
    index: number,
    field: "key" | "value",
    val: string
  ) => {
    setForm((prev) => ({
      ...prev,
      attributes: prev.attributes.map((row, i) =>
        i === index ? { ...row, [field]: val } : row
      ),
    }));
  };

  const removeAttributeRow = (index: number) => {
    setForm((prev) => ({
      ...prev,
      attributes: prev.attributes.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error("Enter a variant name.");
      return;
    }

    let parsedPrice: number | null = null;
    if (form.price.trim() !== "") {
      parsedPrice = Number(form.price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        toast.error("Enter a valid non-negative price override.");
        return;
      }
    }

    const attributesObj: Record<string, string> = {};
    for (const row of form.attributes) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (!k && !v) continue;
      if (!k) {
        toast.error("Enter an attribute name before saving.");
        return;
      }
      if (k in attributesObj) {
        toast.error(`Duplicate attribute name "${k}". Remove one copy.`);
        return;
      }
      attributesObj[k] = v;
    }

    try {
      setSubmitting(true);

      if (editing) {
        const payload: UpdateVariantInput = {
          name: trimmedName,
          sku: form.sku.trim() ? form.sku.trim() : null,
          price: parsedPrice,
          attributes: attributesObj,
          isActive: form.isActive,
        };
        await productService.updateVariant(productId, editing.id, payload);
        toast.success("Changes saved");
      } else {
        const parsedStock = Number(form.stock);
        if (!Number.isInteger(parsedStock) || parsedStock < 0) {
          toast.error("Initial stock must be a non-negative whole number.");
          setSubmitting(false);
          return;
        }
        const payload: CreateVariantInput = {
          name: trimmedName,
          sku: form.sku.trim() || undefined,
          price: parsedPrice,
          stock: parsedStock,
          attributes: attributesObj,
        };
        await productService.createVariant(productId, payload);
        toast.success("Variant added");
      }

      setModalOpen(false);
      setEditing(null);
      await onRefresh();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not save variant. Check your entries and try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivateConfirm = async () => {
    if (!deactivateTarget) return;
    try {
      setDeactivating(true);
      await productService.deleteVariant(productId, deactivateTarget.id);
      toast.success("Variant deactivated");
      setDeactivateTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not deactivate variant. Try again.")
      );
    } finally {
      setDeactivating(false);
    }
  };

  const columns: TableColumn<ProductVariant>[] = [
    {
      key: "name",
      header: "Variant",
      render: (row) => (
        <span className="font-medium text-ink">{row.name}</span>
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
      key: "price",
      header: "Price",
      align: "right",
      render: (row) =>
        row.price !== null ? (
          <span className="font-medium tabular-nums">
            {formatPrice(row.price)}
          </span>
        ) : (
          <span className="text-ink-soft tabular-nums">
            {formatPrice(productPrice)} (base)
          </span>
        ),
    },
    {
      key: "attributes",
      header: "Attributes",
      render: (row) => {
        const entries = Object.entries(row.attributes ?? {});
        if (entries.length === 0) {
          return <span className="text-ink-soft">—</span>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {entries.map(([k, v]) => (
              <Badge key={k} variant="default">
                {k}: {v}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      key: "stock",
      header: "Stock",
      align: "right",
      render: (row) => {
        const stockBadge = getStockBadgeProps(row.stock);
        return (
          <StatusBadge status={stockBadge.status} label={stockBadge.label} />
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge status={row.isActive ? "active" : "inactive"} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <DropdownMenu
          ariaLabel={`Actions for ${row.name}`}
          items={[
            {
              id: "edit",
              label: "Edit variant",
              icon: <Edit3 className="h-4 w-4 text-ink-soft" />,
              onClick: () => openEditModal(row),
            },
            ...(row.isActive
              ? [
                  {
                    id: "deactivate",
                    label: "Deactivate variant",
                    icon: <Trash2 className="h-4 w-4" />,
                    danger: true,
                    onClick: () => setDeactivateTarget(row),
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-ink-soft">
          When active variants exist, shoppers select a variant at checkout and
          product-level stock is ignored.{" "}
          <Link
            href="/admin/inventory"
            className="font-medium text-cobalt hover:underline"
          >
            Adjust stock in inventory
          </Link>
        </p>
        <Button
          type="button"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openCreateModal}
        >
          Add variant
        </Button>
      </div>

      {variants.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" aria-hidden="true" />}
          title="No variants yet"
          description="Add variants when this product comes in options such as sizes or colors."
          action={
            <Button
              type="button"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateModal}
            >
              Add variant
            </Button>
          }
        />
      ) : (
        <Table
          columns={columns}
          data={variants}
          keyExtractor={(row) => row.id}
          compact
        />
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit variant" : "Add variant"}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={closeModal}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" form="variant-form" loading={submitting}>
              {editing ? "Save changes" : "Add variant"}
            </Button>
          </>
        }
      >
        <form id="variant-form" onSubmit={handleSave} className="space-y-4">
          <Input
            label="Variant name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Navy / Large"
            wrapperClassName="mb-0"
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="SKU"
              value={form.sku}
              onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
              placeholder="Optional unique SKU"
              wrapperClassName="mb-0"
            />
            <Input
              label="Price override ($)"
              type="number"
              step="0.01"
              min="0"
              value={form.price}
              onChange={(e) =>
                setForm((f) => ({ ...f, price: e.target.value }))
              }
              placeholder={`Blank = ${formatPrice(productPrice)}`}
              wrapperClassName="mb-0"
            />
          </div>

          {!editing ? (
            <Input
              label="Initial stock"
              type="number"
              step="1"
              min="0"
              value={form.stock}
              onChange={(e) =>
                setForm((f) => ({ ...f, stock: e.target.value }))
              }
              wrapperClassName="mb-0"
              required
            />
          ) : (
            <div className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink">
              Current stock:{" "}
              <strong className="font-semibold tabular-nums">
                {editing.stock}
              </strong>
              <span className="ml-2 text-xs text-ink-soft">
                Adjust stock from Inventory.
              </span>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">
                Attributes
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={addAttributeRow}
              >
                Add attribute
              </Button>
            </div>

            {form.attributes.length === 0 ? (
              <p className="rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs text-ink-soft">
                No attributes added yet, such as color or size.
              </p>
            ) : (
              <div className="space-y-2">
                {form.attributes.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Attribute ${idx + 1} name`}
                      value={row.key}
                      onChange={(e) =>
                        updateAttributeRow(idx, "key", e.target.value)
                      }
                      placeholder="Name (e.g. color)"
                      className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-line bg-tile px-3 py-2 text-sm text-ink placeholder:text-ink-soft/65 focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
                    />
                    <span className="text-sm text-ink-soft" aria-hidden="true">
                      =
                    </span>
                    <input
                      type="text"
                      aria-label={`Attribute ${idx + 1} value`}
                      value={row.value}
                      onChange={(e) =>
                        updateAttributeRow(idx, "value", e.target.value)
                      }
                      placeholder="Value (e.g. Navy)"
                      className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-line bg-tile px-3 py-2 text-sm text-ink placeholder:text-ink-soft/65 focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
                    />
                    <button
                      type="button"
                      onClick={() => removeAttributeRow(idx)}
                      aria-label={`Remove attribute ${idx + 1}`}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-tile text-ink-soft hover:bg-bad-soft hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {editing && (
            <div className="rounded-xl border border-line bg-paper px-3.5 py-2.5">
              <Toggle
                label="Active variant"
                description="Inactive variants are hidden from shoppers."
                checked={form.isActive}
                onChange={(checked) =>
                  setForm((f) => ({ ...f, isActive: checked }))
                }
              />
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => !deactivating && setDeactivateTarget(null)}
        onConfirm={handleDeactivateConfirm}
        title="Deactivate variant"
        message={
          deactivateTarget
            ? `Deactivate "${deactivateTarget.name}"? Customers will no longer see this option.`
            : ""
        }
        confirmLabel="Deactivate"
        variant="danger"
        loading={deactivating}
      />
    </div>
  );
}
