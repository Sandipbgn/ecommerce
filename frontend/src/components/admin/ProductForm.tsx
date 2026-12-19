"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import clsx from "clsx";
import { Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { getErrorMessage } from "@/lib/api-error";
import { Category } from "@/types/category";
import { Product, UpdateProductInput } from "@/types/product";
import Button from "@/components/ui/Button";
import FormField from "@/components/ui/FormField";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Toggle from "@/components/ui/Toggle";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 6;

interface ProductFormProps {
  mode: "create" | "edit";
  initialProduct?: Product;
  categories: Category[];
  onSuccess: (product: Product) => void;
  onCancel: () => void;
}

interface PreviewFile {
  id: string;
  file: File;
  previewUrl: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ProductForm({
  mode,
  initialProduct,
  categories,
  onSuccess,
  onCancel,
}: ProductFormProps) {
  const descriptionId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialProduct?.name ?? "");
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [price, setPrice] = useState(
    initialProduct ? String(initialProduct.price) : ""
  );
  const [compareAtPrice, setCompareAtPrice] = useState(
    initialProduct?.compareAtPrice !== null &&
      initialProduct?.compareAtPrice !== undefined
      ? String(initialProduct.compareAtPrice)
      : ""
  );
  const [sku, setSku] = useState(initialProduct?.sku ?? "");
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ?? ""
  );
  const [stock, setStock] = useState(
    initialProduct ? String(initialProduct.stock) : "0"
  );
  const [isActive, setIsActive] = useState(initialProduct?.isActive ?? true);
  const [selectedFiles, setSelectedFiles] = useState<PreviewFile[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const selectedFilesRef = useRef<PreviewFile[]>([]);
  selectedFilesRef.current = selectedFiles;

  useEffect(() => {
    return () => {
      for (const item of selectedFilesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.id,
        label: c.isActive ? c.name : `${c.name} (Inactive)`,
      })),
    [categories]
  );

  const activeVariantCount =
    initialProduct?.variants?.filter((v) => v.isActive).length ?? 0;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const incoming = Array.from(fileList);
    if (selectedFiles.length + incoming.length > MAX_IMAGES) {
      toast.error(`You can upload at most ${MAX_IMAGES} images.`);
      e.target.value = "";
      return;
    }

    const valid: PreviewFile[] = [];
    for (const file of incoming) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        toast.error(`${file.name}: only JPEG, PNG, and WebP are allowed.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name}: exceeds the 5 MB file limit.`);
        continue;
      }
      valid.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (valid.length > 0) {
      setSelectedFiles((prev) => [...prev, ...valid]);
    }
    e.target.value = "";
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const parsedPrice = Number(price);

    if (!trimmedName || !trimmedDescription || !categoryId) {
      toast.error("Complete all required product fields.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error("Enter a valid non-negative price.");
      return;
    }

    let parsedCompareAt: number | null = null;
    if (compareAtPrice.trim() !== "") {
      parsedCompareAt = Number(compareAtPrice);
      if (!Number.isFinite(parsedCompareAt) || parsedCompareAt < 0) {
        toast.error("Enter a valid non-negative compare-at price.");
        return;
      }
    }

    try {
      setSubmitting(true);

      if (mode === "create") {
        const parsedStock = Number(stock);
        if (!Number.isInteger(parsedStock) || parsedStock < 0) {
          toast.error("Initial stock must be a non-negative whole number.");
          setSubmitting(false);
          return;
        }

        const data = new FormData();
        data.append("name", trimmedName);
        data.append("description", trimmedDescription);
        data.append("price", String(parsedPrice));
        if (parsedCompareAt !== null) {
          data.append("compareAtPrice", String(parsedCompareAt));
        }
        if (sku.trim()) {
          data.append("sku", sku.trim());
        }
        data.append("categoryId", categoryId);
        data.append("stock", String(parsedStock));
        data.append("isActive", String(isActive));

        for (const item of selectedFiles) {
          data.append("images", item.file);
        }

        const created = await productService.createProduct(data);
        toast.success("Product added");
        onSuccess(created);
      } else {
        if (!initialProduct) return;
        const payload: UpdateProductInput = {
          name: trimmedName,
          description: trimmedDescription,
          price: parsedPrice,
          compareAtPrice: parsedCompareAt,
          sku: sku.trim() ? sku.trim() : null,
          categoryId,
          isActive,
        };
        const updated = await productService.updateProduct(
          initialProduct.id,
          payload
        );
        toast.success("Changes saved");
        onSuccess(updated);
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          mode === "create"
            ? "Could not add product. Check your entries and try again."
            : "Could not save changes. Try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input
        label="Product name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Studio wireless headphones"
        wrapperClassName="mb-0"
        required
      />

      <FormField label="Description" htmlFor={descriptionId} required>
        <textarea
          id={descriptionId}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          placeholder="Describe materials, sizing, and key features..."
          required
          className="w-full rounded-xl border border-line bg-tile px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/65 motion-safe:transition-colors hover:border-ink-soft/45 focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
        />
      </FormField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Price ($)"
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0.00"
          wrapperClassName="mb-0"
          required
        />
        <Input
          label="Compare-at price ($)"
          type="number"
          step="0.01"
          min="0"
          value={compareAtPrice}
          onChange={(e) => setCompareAtPrice(e.target.value)}
          placeholder="Optional original price"
          hint="Shown struck through when higher than price."
          wrapperClassName="mb-0"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="SKU"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          placeholder="Optional unique SKU"
          wrapperClassName="mb-0"
        />
        <Select
          label="Category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          placeholder="Select a category"
          options={categoryOptions}
          wrapperClassName="mb-0"
          required
        />
      </div>

      {mode === "create" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Initial stock"
            type="number"
            step="1"
            min="0"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            hint="Used when the product has no active variants."
            wrapperClassName="mb-0"
            required
          />
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-paper px-4 py-3.5 text-sm text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span>
                Current product stock:{" "}
                <strong className="font-semibold tabular-nums">
                  {initialProduct?.stock ?? 0}
                </strong>
              </span>
              {activeVariantCount > 0 && (
                <p className="mt-0.5 text-xs text-ink-soft">
                  Ignored while {activeVariantCount} active variant
                  {activeVariantCount === 1 ? " exists" : "s exist"}.
                </p>
              )}
            </div>
            <Link
              href="/admin/inventory"
              className="text-sm font-medium text-cobalt hover:underline"
            >
              Adjust in inventory
            </Link>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-line bg-paper px-4 py-3">
        <Toggle
          label="Active in storefront"
          description="Customers can view and buy this product while active."
          checked={isActive}
          onChange={setIsActive}
        />
      </div>

      {mode === "create" && (
        <FormField
          label={`Product images (${selectedFiles.length}/${MAX_IMAGES})`}
          htmlFor={fileInputId}
          hint="JPEG, PNG, or WebP up to 5 MB each. The first image becomes the cover photo."
        >
          <div className="rounded-2xl border border-dashed border-line bg-paper p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-tile text-ink-soft">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="text-sm">
                  <p className="font-medium text-ink">
                    Upload product photos
                  </p>
                  <p className="text-xs text-ink-soft">
                    Select up to {MAX_IMAGES} images to preview before saving.
                  </p>
                </div>
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Upload className="h-4 w-4" />}
                  disabled={selectedFiles.length >= MAX_IMAGES}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose images
                </Button>
              </div>
            </div>

            {selectedFiles.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                {selectedFiles.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-tile"
                  >
                    <div className="relative aspect-square w-full bg-tile p-2">
                      <Image
                        src={item.previewUrl}
                        alt={item.file.name}
                        fill
                        sizes="120px"
                        unoptimized
                        className="object-contain p-1"
                      />
                      <button
                        type="button"
                        onClick={() => removeSelectedFile(idx)}
                        aria-label={`Remove ${item.file.name}`}
                        className={clsx(
                          "absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-tile/95 text-ink-soft hover:bg-bad-soft hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                        )}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {idx === 0 && (
                        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-cobalt-soft px-2 py-0.5 text-[11px] font-medium text-cobalt">
                          Cover
                        </span>
                      )}
                    </div>
                    <div className="border-t border-line px-2 py-1.5">
                      <p className="truncate text-xs font-medium text-ink">
                        {item.file.name}
                      </p>
                      <p className="text-[11px] text-ink-soft tabular-nums">
                        {formatFileSize(item.file.size)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </FormField>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-5">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {mode === "create" ? "Add product" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
