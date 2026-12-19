"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/api-error";
import { Category } from "@/types/category";
import { Product } from "@/types/product";
import ProductForm from "@/components/admin/ProductForm";
import ImageManager from "@/components/admin/ImageManager";
import VariantManager from "@/components/admin/VariantManager";
import { StatusBadge } from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import Tabs from "@/components/ui/Tabs";

function EditProductSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-48" rounded="md" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-8 w-64" rounded="lg" />
          <Skeleton className="h-9 w-36" rounded="xl" />
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-5">
        <div className="flex gap-4 border-b border-line pb-3">
          <Skeleton className="h-5 w-16" rounded="md" />
          <Skeleton className="h-5 w-20" rounded="md" />
          <Skeleton className="h-5 w-20" rounded="md" />
        </div>
        <Skeleton className="h-10 w-full" rounded="xl" />
        <Skeleton className="h-24 w-full" rounded="xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 w-full" rounded="xl" />
          <Skeleton className="h-10 w-full" rounded="xl" />
        </div>
      </div>
    </div>
  );
}

export default function EditProductPage() {
  const { id } = useParams();
  const router = useRouter();
  const productId = typeof id === "string" ? id : "";

  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTabIndex, setSelectedTabIndex] = useState(0);

  const fetchData = useCallback(async () => {
    if (!productId) return;
    try {
      setError(null);
      const [productData, categoryData] = await Promise.all([
        productService.getProductById(productId),
        categoryService.getAdminCategories(),
      ]);
      setProduct(productData);
      setCategories(categoryData);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load product. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    if (productId) {
      setLoading(true);
      fetchData();
    }
  }, [productId, fetchData]);

  const refreshProductOnly = useCallback(async () => {
    if (!productId) return;
    const updated = await productService.getProductById(productId);
    setProduct(updated);
  }, [productId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl">
        <EditProductSkeleton />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load product"
          description={error ?? "This product could not be found."}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <LinkButton
                href="/admin/products"
                variant="secondary"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Back to products
              </LinkButton>
              <Button type="button" onClick={fetchData}>
                Try again
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const imageCount = product.images?.length ?? 0;
  const variantCount = product.variants?.length ?? 0;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Products", href: "/admin/products" },
          { label: product.name },
        ]}
        title={product.name}
        badge={
          <StatusBadge status={product.isActive ? "active" : "inactive"} />
        }
        description={
          product.sku ? `SKU: ${product.sku}` : `Slug: ${product.slug}`
        }
        actions={
          <>
            {product.isActive && (
              <LinkButton
                href={`/products/${product.slug || product.id}`}
                variant="secondary"
                size="sm"
                leftIcon={<ExternalLink className="h-4 w-4" />}
              >
                View in store
              </LinkButton>
            )}
            <LinkButton
              href="/admin/products"
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to products
            </LinkButton>
          </>
        }
      />

      <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
        <Tabs
          variant="underline"
          selectedIndex={selectedTabIndex}
          onChange={setSelectedTabIndex}
          items={[
            {
              id: "details",
              label: "Details",
              content: (
                <ProductForm
                  key={product.updatedAt}
                  mode="edit"
                  initialProduct={product}
                  categories={categories}
                  onSuccess={() => {
                    refreshProductOnly().catch((err) =>
                      toast.error(
                        getErrorMessage(err, "Could not refresh product.")
                      )
                    );
                  }}
                  onCancel={() => router.push("/admin/products")}
                />
              ),
            },
            {
              id: "images",
              label: "Images",
              badge: imageCount,
              content: (
                <ImageManager
                  productId={product.id}
                  images={product.images ?? []}
                  onRefresh={refreshProductOnly}
                />
              ),
            },
            {
              id: "variants",
              label: "Variants",
              badge: variantCount,
              content: (
                <VariantManager
                  productId={product.id}
                  productPrice={product.price}
                  variants={product.variants ?? []}
                  onRefresh={refreshProductOnly}
                />
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
