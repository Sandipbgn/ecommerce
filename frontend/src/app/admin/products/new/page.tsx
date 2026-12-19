"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Tags } from "lucide-react";
import { toast } from "react-hot-toast";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/api-error";
import { Category } from "@/types/category";
import ProductForm from "@/components/admin/ProductForm";
import Button, { LinkButton } from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";

function NewProductSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-5"
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" rounded="md" />
        <Skeleton className="h-10 w-full" rounded="xl" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" rounded="md" />
        <Skeleton className="h-24 w-full" rounded="xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-10 w-full" rounded="xl" />
        <Skeleton className="h-10 w-full" rounded="xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-10 w-full" rounded="xl" />
        <Skeleton className="h-10 w-full" rounded="xl" />
      </div>
      <Skeleton className="h-28 w-full" rounded="2xl" />
    </div>
  );
}

export default function AddProductPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await categoryService.getAdminCategories();
      setCategories(data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load categories. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Products", href: "/admin/products" },
          { label: "New product" },
        ]}
        title="New product"
        description="Add product details, pricing, stock, and photos."
        actions={
          <LinkButton
            href="/admin/products"
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to products
          </LinkButton>
        }
      />

      {loading ? (
        <NewProductSkeleton />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load categories"
          description={error}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={fetchCategories}
            >
              Try again
            </Button>
          }
        />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<Tags className="h-5 w-5" aria-hidden="true" />}
          title="No categories available"
          description="Create at least one category before adding a product."
          action={
            <LinkButton href="/admin/categories" variant="primary">
              Manage categories
            </LinkButton>
          }
        />
      ) : (
        <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
          <ProductForm
            mode="create"
            categories={categories}
            onSuccess={(created) =>
              router.push(`/admin/products/edit/${created.id}`)
            }
            onCancel={() => router.push("/admin/products")}
          />
        </div>
      )}
    </div>
  );
}
