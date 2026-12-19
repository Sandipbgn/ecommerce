"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Edit3,
  Plus,
  Search,
  Tags,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/api-error";
import { Category, CreateCategoryInput } from "@/types/category";
import { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import ImageTile from "@/components/ui/ImageTile";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Select from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toggle from "@/components/ui/Toggle";
import Toolbar from "@/components/ui/Toolbar";

interface CategoryFormState {
  name: string;
  slug: string;
  parentId: string;
  imageUrl: string;
  isActive: boolean;
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  slug: "",
  parentId: "",
  imageUrl: "",
  isActive: true,
};

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">(
    ""
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories.filter((c) => {
      if (statusFilter === "active" && !c.isActive) return false;
      if (statusFilter === "inactive" && c.isActive) return false;
      if (q) {
        return (
          c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [categories, searchQuery, statusFilter]);

  const parentOptions = useMemo(() => {
    return categories
      .filter((c) => !editing || c.id !== editing.id)
      .map((c) => ({
        value: c.id,
        label: c.isActive ? c.name : `${c.name} (Inactive)`,
      }));
  }, [categories, editing]);

  const hasFilters = Boolean(searchQuery.trim() || statusFilter);

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("");
  };

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    setEditing(category);
    setForm({
      name: category.name,
      slug: category.slug,
      parentId: category.parentId ?? "",
      imageUrl: category.imageUrl ?? "",
      isActive: category.isActive,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditing(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error("Enter a category name.");
      return;
    }

    const payload: CreateCategoryInput = {
      name: trimmedName,
      parentId: form.parentId ? form.parentId : null,
      imageUrl: form.imageUrl.trim() ? form.imageUrl.trim() : null,
      isActive: form.isActive,
    };
    if (form.slug.trim()) {
      payload.slug = form.slug.trim();
    }

    try {
      setSubmitting(true);
      if (editing) {
        await categoryService.updateCategory(editing.id, payload);
        toast.success("Changes saved");
      } else {
        await categoryService.createCategory(payload);
        toast.success("Category added");
      }
      setModalOpen(false);
      setEditing(null);
      await fetchCategories();
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          "Could not save category. Check your entries and try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await categoryService.deleteCategory(deleteTarget.id);
      toast.success("Category deleted");
      setDeleteTarget(null);
      await fetchCategories();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not delete category. Try again.")
      );
    } finally {
      setDeleting(false);
    }
  };

  const columns: TableColumn<Category>[] = [
    {
      key: "name",
      header: "Category",
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.imageUrl && (
            <div className="h-9 w-9 shrink-0">
              <ImageTile
                src={row.imageUrl}
                alt={row.name}
                padding="sm"
                rounded="xl"
                sizes="36px"
                className="border border-line"
              />
            </div>
          )}
          <span className="font-medium text-ink">{row.name}</span>
        </div>
      ),
    },
    {
      key: "slug",
      header: "Slug",
      render: (row) => (
        <span className="font-mono text-xs text-ink-soft">{row.slug}</span>
      ),
    },
    {
      key: "parent",
      header: "Parent",
      render: (row) => (
        <span className="text-ink-soft">
          {row.parentId ? (categoryMap.get(row.parentId)?.name ?? "—") : "—"}
        </span>
      ),
    },
    {
      key: "products",
      header: "Products",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-ink">
          {typeof row.productCount === "number" ? row.productCount : "—"}
        </span>
      ),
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
              label: "Edit category",
              icon: <Edit3 className="h-4 w-4 text-ink-soft" />,
              onClick: () => openEditModal(row),
            },
            {
              id: "delete",
              label: "Delete category",
              icon: <Trash2 className="h-4 w-4" />,
              danger: true,
              onClick: () => setDeleteTarget(row),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
        count={!loading && !error ? categories.length : undefined}
        description="Organize products into top-level and nested categories."
        actions={
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Add category
          </Button>
        }
      />

      <Toolbar
        actions={
          hasFilters ? (
            <Button type="button" variant="ghost" onClick={handleResetFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      >
        <div className="w-full sm:w-64">
          <Input
            label="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Name or slug"
            leftIcon={<Search className="h-4 w-4" />}
            wrapperClassName="mb-0"
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            label="Status"
            value={statusFilter}
            onValueChange={(val) =>
              setStatusFilter(val as "" | "active" | "inactive")
            }
            options={[
              { value: "", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            wrapperClassName="mb-0"
          />
        </div>
      </Toolbar>

      {loading ? (
        <TableSkeleton rows={5} columns={6} compact />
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
      ) : filteredCategories.length === 0 ? (
        <EmptyState
          icon={<Tags className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching categories" : "No categories yet"}
          description={
            hasFilters
              ? "Clear the active filters or try a different search term."
              : "Create your first category to organize products in the storefront."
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
              <Button
                type="button"
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateModal}
              >
                Add category
              </Button>
            )
          }
        />
      ) : (
        <Table
          columns={columns}
          data={filteredCategories}
          keyExtractor={(row) => row.id}
          compact
        />
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit category" : "Add category"}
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
            <Button type="submit" form="category-form" loading={submitting}>
              {editing ? "Save changes" : "Add category"}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <Input
            label="Category name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Electronics"
            wrapperClassName="mb-0"
            required
          />
          <Input
            label="Slug"
            value={form.slug}
            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
            placeholder="Leave blank to auto-generate"
            hint="Used in storefront category URLs."
            wrapperClassName="mb-0"
          />
          <Select
            label="Parent category"
            value={form.parentId}
            onValueChange={(val) => setForm((f) => ({ ...f, parentId: val }))}
            placeholder="None (top-level)"
            options={parentOptions}
            wrapperClassName="mb-0"
          />
          <Input
            label="Image URL"
            value={form.imageUrl}
            onChange={(e) =>
              setForm((f) => ({ ...f, imageUrl: e.target.value }))
            }
            placeholder="https://... or /storage/uploads/..."
            wrapperClassName="mb-0"
          />
          <div className="rounded-xl border border-line bg-paper px-3.5 py-2.5">
            <Toggle
              label="Active in storefront"
              description="Inactive categories and their products are hidden from shoppers."
              checked={form.isActive}
              onChange={(checked) =>
                setForm((f) => ({ ...f, isActive: checked }))
              }
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete category"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Categories with products or child categories cannot be deleted.`
            : ""
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
