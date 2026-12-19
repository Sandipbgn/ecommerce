"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Edit3,
  ExternalLink,
  Package,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/api-error";
import { Category } from "@/types/category";
import { Product } from "@/types/product";
import Badge, { StatusBadge } from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import ImageTile from "@/components/ui/ImageTile";
import Input from "@/components/ui/Input";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import PriceTag from "@/components/ui/PriceTag";
import Select from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 10;

function getProductStockBadge(stock: number) {
  if (stock <= 0) {
    return { status: "out_of_stock", label: "Out of stock" };
  }
  if (stock <= 5) {
    return { status: "low_stock", label: `Low (${stock})` };
  }
  return { status: "in_stock", label: `In stock (${stock})` };
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    categoryService
      .getAdminCategories()
      .then(setCategories)
      .catch((err) => {
        toast.error(
          getErrorMessage(err, "Could not load categories. Try again.")
        );
      });
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await productService.getAdminProducts({
        page,
        limit: PAGE_LIMIT,
        search: search || undefined,
        category: categoryFilter || undefined,
        isActive:
          activeFilter === "" ? undefined : activeFilter === "true",
      });
      setProducts(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load products. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter, activeFilter]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.slug,
        label: c.isActive ? c.name : `${c.name} (Inactive)`,
      })),
    [categories]
  );

  const hasFilters = Boolean(search || categoryFilter || activeFilter);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setCategoryFilter("");
    setActiveFilter("");
    setPage(1);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await productService.deleteProduct(deleteTarget.id);
      toast.success("Product deactivated");
      setDeleteTarget(null);
      await fetchProducts();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not deactivate product. Try again.")
      );
    } finally {
      setDeleting(false);
    }
  };

  const columns: TableColumn<Product>[] = [
    {
      key: "product",
      header: "Product",
      render: (row) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <div className="h-11 w-11 shrink-0">
            <ImageTile
              src={row.imageUrl}
              alt={row.name}
              padding="sm"
              rounded="xl"
              sizes="44px"
              className="border border-line"
            />
          </div>
          <div className="min-w-0">
            <Link
              href={`/admin/products/edit/${row.id}`}
              className="block max-w-[260px] truncate font-medium text-ink hover:text-cobalt"
            >
              {row.name}
            </Link>
            {row.sku ? (
              <p className="mt-0.5 font-mono text-xs text-ink-soft">
                SKU: {row.sku}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-ink-soft truncate max-w-[260px]">
                {row.slug}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (row) => (
        <span className="text-ink-soft">{row.category?.name ?? "—"}</span>
      ),
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      render: (row) => (
        <PriceTag
          price={row.price}
          compareAtPrice={row.compareAtPrice}
          size="sm"
          showDiscount={false}
          className="justify-end"
        />
      ),
    },
    {
      key: "stock",
      header: "Stock",
      align: "right",
      render: (row) => {
        if (row.hasVariants) {
          return <Badge variant="info">Variants</Badge>;
        }
        const stockBadge = getProductStockBadge(row.stock);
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
              label: "Edit product",
              icon: <Edit3 className="h-4 w-4 text-ink-soft" />,
              href: `/admin/products/edit/${row.id}`,
            },
            ...(row.isActive
              ? [
                  {
                    id: "view",
                    label: "View in store",
                    icon: <ExternalLink className="h-4 w-4 text-ink-soft" />,
                    href: `/products/${row.slug || row.id}`,
                  },
                  {
                    id: "deactivate",
                    label: "Deactivate",
                    icon: <Trash2 className="h-4 w-4" />,
                    danger: true,
                    onClick: () => setDeleteTarget(row),
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        count={!loading && !error ? total : undefined}
        description="Manage your catalog, pricing, and storefront visibility."
        actions={
          <LinkButton
            href="/admin/products/new"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add product
          </LinkButton>
        }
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
          <div className="w-full sm:w-64">
            <Input
              label="Search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name, SKU, or description"
              leftIcon={<Search className="h-4 w-4" />}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-48">
            <Select
              label="Category"
              value={categoryFilter}
              onValueChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              placeholder="All categories"
              options={categoryOptions}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-40">
            <Select
              label="Status"
              value={activeFilter}
              onValueChange={(val) => {
                setActiveFilter(val as "" | "true" | "false");
                setPage(1);
              }}
              options={[
                { value: "", label: "All statuses" },
                { value: "true", label: "Active" },
                { value: "false", label: "Inactive" },
              ]}
              wrapperClassName="mb-0"
            />
          </div>
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={6} columns={6} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load products"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchProducts}>
              Try again
            </Button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching products" : "No products yet"}
          description={
            hasFilters
              ? "Clear the active filters or try a different search term."
              : "Add your first product to start selling in the storefront."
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
            ) : (
              <LinkButton
                href="/admin/products/new"
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add product
              </LinkButton>
            )
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={products}
            keyExtractor={(row) => row.id}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Deactivate product"
        message={
          deleteTarget
            ? `Deactivate "${deleteTarget.name}"? It will be hidden from the storefront while preserving order history.`
            : ""
        }
        confirmLabel="Deactivate"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
