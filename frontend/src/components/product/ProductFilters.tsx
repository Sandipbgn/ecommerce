"use client";

import React, { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronDown, Search } from "lucide-react";
import { Category } from "@/types/category";
import { Button, Input, Skeleton, Toggle } from "@/components/ui";

interface CategoryBranch {
  category: Category;
  children: Category[];
  totalCount: number;
}

function buildCategoryTree(categories: Category[]): CategoryBranch[] {
  const active = categories.filter((c) => c.isActive !== false);
  const byId = new Map(active.map((c) => [c.id, c]));
  const childrenMap = new Map<string, Category[]>();

  for (const cat of active) {
    if (cat.parentId && byId.has(cat.parentId)) {
      const list = childrenMap.get(cat.parentId);
      if (list) {
        list.push(cat);
      } else {
        childrenMap.set(cat.parentId, [cat]);
      }
    }
  }

  const countMemo = new Map<string, number>();
  const computeCount = (id: string, visiting: Set<string>): number => {
    const cached = countMemo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;

    visiting.add(id);
    let total = byId.get(id)?.productCount ?? 0;
    const kids = childrenMap.get(id) ?? [];
    for (const child of kids) {
      total += computeCount(child.id, visiting);
    }
    visiting.delete(id);
    countMemo.set(id, total);
    return total;
  };

  const roots = active
    .filter((c) => !c.parentId || !byId.has(c.parentId))
    .sort((a, b) => a.name.localeCompare(b.name));

  return roots.map((root) => {
    const children = [...(childrenMap.get(root.id) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return {
      category: root,
      children,
      totalCount: computeCount(root.id, new Set()),
    };
  });
}

export interface ProductFiltersProps {
  categories: Category[];
  loadingCategories?: boolean;
  activeCategorySlug: string;
  searchInput: string;
  minPriceInput: string;
  maxPriceInput: string;
  inStock: boolean;
  hasActiveFilters: boolean;
  onSearchInputChange: (val: string) => void;
  onMinPriceInputChange: (val: string) => void;
  onMaxPriceInputChange: (val: string) => void;
  onApplySearchAndPrice: () => void;
  onSelectCategory: (slug: string) => void;
  onToggleInStock: (checked: boolean) => void;
  onClearFilters: () => void;
  idPrefix?: string;
}

export default function ProductFilters({
  categories,
  loadingCategories = false,
  activeCategorySlug,
  searchInput,
  minPriceInput,
  maxPriceInput,
  inStock,
  hasActiveFilters,
  onSearchInputChange,
  onMinPriceInputChange,
  onMaxPriceInputChange,
  onApplySearchAndPrice,
  onSelectCategory,
  onToggleInStock,
  onClearFilters,
  idPrefix = "filters",
}: ProductFiltersProps) {
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [priceError, setPriceError] = useState<string | null>(null);

  // Auto-expand the branch matching the active category slug
  useEffect(() => {
    if (!activeCategorySlug) return;
    const matchBranch = tree.find(
      (b) =>
        b.category.slug === activeCategorySlug ||
        b.children.some((c) => c.slug === activeCategorySlug)
    );
    if (matchBranch && matchBranch.children.length > 0) {
      setExpandedIds((prev) => {
        if (prev.has(matchBranch.category.id)) return prev;
        const next = new Set(prev);
        next.add(matchBranch.category.id);
        return next;
      });
    }
  }, [activeCategorySlug, tree]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const minStr = minPriceInput.trim();
    const maxStr = maxPriceInput.trim();
    if (minStr !== "" && maxStr !== "") {
      const minNum = Number(minStr);
      const maxNum = Number(maxStr);
      if (Number.isFinite(minNum) && Number.isFinite(maxNum) && minNum > maxNum) {
        setPriceError("Min price must be less than or equal to max price.");
        return;
      }
    }
    setPriceError(null);
    onApplySearchAndPrice();
  };

  const totalCategoryProducts = useMemo(
    () => tree.reduce((sum, b) => sum + b.totalCount, 0),
    [tree]
  );

  return (
    <div className="space-y-6">
      {/* Search + Price range form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          id={`${idPrefix}-search`}
          label="Search"
          type="search"
          placeholder="Search products..."
          leftIcon={<Search className="h-4 w-4" />}
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          wrapperClassName="mb-0"
        />

        <div className="border-t border-line pt-5">
          <p className="mb-2.5 text-sm font-medium text-ink">Price range</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Input
              id={`${idPrefix}-min-price`}
              label="Min price"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={minPriceInput}
              onChange={(e) => {
                setPriceError(null);
                onMinPriceInputChange(e.target.value);
              }}
              wrapperClassName="mb-0"
            />
            <Input
              id={`${idPrefix}-max-price`}
              label="Max price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Any"
              value={maxPriceInput}
              onChange={(e) => {
                setPriceError(null);
                onMaxPriceInputChange(e.target.value);
              }}
              wrapperClassName="mb-0"
            />
          </div>
          {priceError && (
            <p role="alert" className="mt-2 text-xs font-medium text-bad">
              {priceError}
            </p>
          )}
          <div className="mt-3">
            <Button type="submit" variant="secondary" size="sm" fullWidth>
              Apply filters
            </Button>
          </div>
        </div>
      </form>

      {/* Availability toggle */}
      <div className="border-t border-line pt-5">
        <Toggle
          label="In stock only"
          description="Hide sold-out items"
          checked={inStock}
          onChange={onToggleInStock}
        />
      </div>

      {/* Category tree */}
      <div className="border-t border-line pt-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-ink">
            Categories
          </h2>
          {activeCategorySlug && (
            <button
              type="button"
              onClick={() => onSelectCategory("")}
              className="text-xs font-medium text-cobalt hover:underline rounded-sm"
            >
              Reset
            </button>
          )}
        </div>

        {loadingCategories ? (
          <div className="space-y-2" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" rounded="xl" />
            ))}
          </div>
        ) : (
          <nav aria-label="Category filters" className="space-y-1">
            <button
              type="button"
              onClick={() => onSelectCategory("")}
              aria-current={!activeCategorySlug ? "true" : undefined}
              className={clsx(
                "flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                !activeCategorySlug
                  ? "bg-cobalt-soft font-semibold text-cobalt"
                  : "text-ink hover:bg-paper"
              )}
            >
              <span>All categories</span>
              {totalCategoryProducts > 0 && (
                <span className="text-xs tabular-nums text-ink-soft">
                  {totalCategoryProducts}
                </span>
              )}
            </button>

            {tree.map((branch) => {
              const { category, children, totalCount } = branch;
              const isSelected = activeCategorySlug === category.slug;
              const hasActiveChild = children.some(
                (c) => c.slug === activeCategorySlug
              );
              const isExpanded =
                expandedIds.has(category.id) || isSelected || hasActiveChild;

              return (
                <div key={category.id} className="space-y-0.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectCategory(category.slug)}
                      aria-current={isSelected ? "true" : undefined}
                      className={clsx(
                        "flex min-h-[40px] flex-1 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                        isSelected
                          ? "bg-cobalt-soft font-semibold text-cobalt"
                          : hasActiveChild
                            ? "font-medium text-cobalt hover:bg-paper"
                            : "text-ink hover:bg-paper"
                      )}
                    >
                      <span className="truncate">{category.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                        {totalCount}
                      </span>
                    </button>

                    {children.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleExpanded(category.id)}
                        aria-expanded={isExpanded}
                        aria-label={`Toggle ${category.name} subcategories`}
                        className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                      >
                        <ChevronDown
                          className={clsx(
                            "h-4 w-4 motion-safe:transition-transform motion-safe:duration-150",
                            isExpanded ? "rotate-0" : "-rotate-90"
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>

                  {children.length > 0 && isExpanded && (
                    <div className="ml-3 space-y-0.5 border-l border-line pl-2.5">
                      {children.map((child) => {
                        const childSelected =
                          activeCategorySlug === child.slug;
                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => onSelectCategory(child.slug)}
                            aria-current={childSelected ? "true" : undefined}
                            className={clsx(
                              "flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                              childSelected
                                ? "bg-cobalt-soft font-semibold text-cobalt"
                                : "text-ink-soft hover:bg-paper hover:text-ink"
                            )}
                          >
                            <span className="truncate">{child.name}</span>
                            {child.productCount !== undefined && (
                              <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                                {child.productCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        )}
      </div>

      {hasActiveFilters && (
        <div className="border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            fullWidth
            onClick={onClearFilters}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
