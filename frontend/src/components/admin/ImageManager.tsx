"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ImagePlus, Trash2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { getErrorMessage } from "@/lib/api-error";
import { ProductImage } from "@/types/product";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import ImageTile from "@/components/ui/ImageTile";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_PER_UPLOAD = 6;

interface ImageManagerProps {
  productId: string;
  images: ProductImage[];
  onRefresh: () => Promise<void>;
}

interface StagedImage {
  id: string;
  file: File;
  previewUrl: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ImageManager({
  productId,
  images,
  onRefresh,
}: ImageManagerProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stagedFiles, setStagedFiles] = useState<StagedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductImage | null>(null);
  const [deleting, setDeleting] = useState(false);

  const stagedFilesRef = useRef<StagedImage[]>([]);
  stagedFilesRef.current = stagedFiles;

  useEffect(() => {
    return () => {
      for (const item of stagedFilesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const sortedImages = useMemo(
    () => [...images].sort((a, b) => a.position - b.position),
    [images]
  );

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (incoming.length === 0) return;

    if (stagedFiles.length + incoming.length > MAX_FILES_PER_UPLOAD) {
      toast.error(
        `Select at most ${MAX_FILES_PER_UPLOAD} images per upload batch.`
      );
      return;
    }

    const valid: StagedImage[] = [];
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
      setStagedFiles((prev) => [...prev, ...valid]);
    }
  };

  const removeStagedFile = (index: number) => {
    setStagedFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const clearStagedFiles = () => {
    setStagedFiles((prev) => {
      for (const item of prev) {
        URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  };

  const handleUploadStaged = async () => {
    if (stagedFiles.length === 0) return;

    const formData = new FormData();
    for (const item of stagedFiles) {
      formData.append("images", item.file);
    }

    try {
      setUploading(true);
      await productService.uploadImages(productId, formData);
      clearStagedFiles();
      toast.success("Images uploaded");
      await onRefresh();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload images. Try again."));
    } finally {
      setUploading(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sortedImages.length) return;

    const reordered = [...sortedImages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    try {
      setReordering(true);
      await productService.reorderImages(
        productId,
        reordered.map((img) => img.id)
      );
      toast.success("Image order saved");
      await onRefresh();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not update image order. Try again.")
      );
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await productService.deleteImage(productId, deleteTarget.id);
      toast.success("Image deleted");
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete image. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & Preview Box */}
      <div className="rounded-2xl border border-dashed border-line bg-paper p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label
              htmlFor={fileInputId}
              className="block text-sm font-semibold text-ink"
            >
              Add product images
            </label>
            <p className="mt-0.5 text-xs text-ink-soft">
              JPEG, PNG, or WebP up to 5 MB each. The first image is shown as
              the cover photo.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleSelectFiles}
              className="sr-only"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<ImagePlus className="h-4 w-4" />}
              disabled={uploading || stagedFiles.length >= MAX_FILES_PER_UPLOAD}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose images
            </Button>
          </div>
        </div>

        {stagedFiles.length > 0 && (
          <div className="mt-4 space-y-4 border-t border-line pt-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {stagedFiles.map((item, idx) => (
                <div
                  key={item.id}
                  className="relative flex flex-col overflow-hidden rounded-xl border border-line bg-tile"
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
                      onClick={() => removeStagedFile(idx)}
                      disabled={uploading}
                      aria-label={`Remove ${item.file.name} from upload preview`}
                      className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-tile/95 text-ink-soft hover:bg-bad-soft hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:opacity-45"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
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

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={clearStagedFiles}
              >
                Clear selection
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={uploading}
                leftIcon={<Upload className="h-4 w-4" />}
                onClick={handleUploadStaged}
              >
                {stagedFiles.length === 1
                  ? "Upload 1 image"
                  : `Upload ${stagedFiles.length} images`}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Saved Images List */}
      {sortedImages.length === 0 ? (
        <EmptyState
          icon={<ImagePlus className="h-5 w-5" aria-hidden="true" />}
          title="No product images"
          description="Choose images above to upload and preview photos for this product."
          action={
            <Button
              type="button"
              variant="secondary"
              leftIcon={<ImagePlus className="h-4 w-4" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose images
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-tile">
          {sortedImages.map((img, index) => (
            <div
              key={img.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="h-20 w-20 shrink-0">
                  <ImageTile
                    src={img.url}
                    alt={`Product image ${index + 1}`}
                    padding="sm"
                    rounded="xl"
                    sizes="80px"
                    className="border border-line"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink tabular-nums">
                      Position {index + 1}
                    </span>
                    {index === 0 && <Badge variant="info">Cover</Badge>}
                  </div>
                  <p className="mt-1 max-w-full sm:max-w-md truncate text-xs text-ink-soft">
                    {img.url}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMove(index, -1)}
                  disabled={index === 0 || reordering}
                  aria-label={`Move image ${index + 1} up`}
                  title="Move up"
                  className={clsx(
                    "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-tile text-ink-soft motion-safe:transition-colors hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-40"
                  )}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(index, 1)}
                  disabled={index === sortedImages.length - 1 || reordering}
                  aria-label={`Move image ${index + 1} down`}
                  title="Move down"
                  className={clsx(
                    "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-tile text-ink-soft motion-safe:transition-colors hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-40"
                  )}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(img)}
                  disabled={reordering}
                  aria-label={`Delete image ${index + 1}`}
                  title="Delete image"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-bad/25 bg-tile text-bad motion-safe:transition-colors hover:bg-bad-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete image"
        message="Delete this image from the product? The file will be removed from storage."
        confirmLabel="Delete image"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
