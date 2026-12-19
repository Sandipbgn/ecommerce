"use client";

import { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { categoryService } from "@/services/category.service";
import { Product, ProductQueryParams } from "@/types/product";
import { Category } from "@/types/category";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import ProductCard from "@/components/product/ProductCard";
import ProductFilters from "@/components/product/ProductFilters";
import {
  Breadcrumbs,
  Button,
  Drawer,
  EmptyState,
  Pagination,
  ProductCardSkeleton,
  Select,
  Skeleton,
} from "@/components/ui";

type SortByOption = NonNullable<ProductQueryParams["sortBy"]>;
type OrderOption = NonNullable<ProductQueryParams["order"]>;

const VALID_SORT_BY: SortByOption[] = [
  "createdAt",
  "price",
  "name",
  "ratingAvg",
];

const SORT_PRESETS: Array<{ value: string; label: string }> = [
  { value: "createdAt:desc", label: "Newest arrivals" },
  { value: "ratingAvg:desc", label: "Top rated" },
  { value: "price:asc", label: "Price: low to high" },
  { value: "price:desc", label: "Price: high to low" },
  { value: "name:asc", label: "Name: A to Z" },
  { value: "name:desc", label: "Name: Z to A" },
];

function parseSortBy(val: string | null): SortByOption {
  if (val && VALID_SORT_BY.includes(val as SortByOption)) {
    return val as SortByOption;
  }
  return "createdAt";
}

function parseOrder(val: string | null): OrderOption {
  return val === "asc" ? "asc" : "desc";
}

function parsePage(val: string | null): number {
  const n = Number.parseInt(val || "1", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

function ProductsCatalogSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" rounded="full" />
        <Skeleton className="h-9 w-56" rounded="lg" />
      </div>
      <div className="flex flex-col gap-8 lg:flex-row">
        <aside className="hidden lg:block lg:w-64 shrink-0">
          <div className="rounded-2xl border border-line bg-tile p-5 space-y-4">
            <Skeleton className="h-10 w-full" rounded="xl" />
            <Skeleton className="h-24 w-full" rounded="xl" />
            <Skeleton className="h-48 w-full" rounded="xl" />
          </div>
        </aside>
        <div className="flex-1 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, idx) => (
            <ProductCardSkeleton key={idx} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ProductsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // URL-synced values
  const urlSearch = searchParams.get("search") || "";
  const urlCategory = searchParams.get("category") || "";
  const urlMinPrice = searchParams.get("minPrice") || "";
  const urlMaxPrice = searchParams.get("maxPrice") || "";
  const urlSortBy = parseSortBy(searchParams.get("sortBy"));
  const urlOrder = parseOrder(searchParams.get("order"));
  const urlInStock = searchParams.get("inStock") === "true";
  const urlPage = parsePage(searchParams.get("page"));

  // Draft input values for text/price fields
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [minPriceInput, setMinPriceInput] = useState(urlMinPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(urlMaxPrice);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setSearchInput(urlSearch);
    setMinPriceInput(urlMinPrice);
    setMaxPriceInput(urlMaxPrice);
  }, [urlSearch, urlMinPrice, urlMaxPrice]);

  useEffect(() => {
    let cancelled = false;
    const loadCategories = async () => {
      try {
        setLoadingCategories(true);
        const list = await categoryService.getCategories();
        if (!cancelled) {
          setCategories(list);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(getErrorMessage(err, "Could not load categories"));
        }
      } finally {
        if (!cancelled) {
          setLoadingCategories(false);
        }
      }
    };
    loadCategories();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateUrl = useCallback(
    (updates: Record<string, string | undefined>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value === undefined || value === "") {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      });
      if (resetPage) {
        next.delete("page");
      }
      const qs = next.toString();
      router.push(qs ? `/products?${qs}` : "/products");
    },
    [searchParams, router]
  );

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params: ProductQueryParams = {
        page: urlPage,
        limit: 12,
        sortBy: urlSortBy,
        order: urlOrder,
      };

      if (urlSearch.trim()) params.search = urlSearch.trim();
      if (urlCategory) params.category = urlCategory;

      if (urlMinPrice !== "") {
        const minNum = Number(urlMinPrice);
        if (Number.isFinite(minNum) && minNum >= 0) {
          params.minPrice = minNum;
        }
      }
      if (urlMaxPrice !== "") {
        const maxNum = Number(urlMaxPrice);
        if (Number.isFinite(maxNum) && maxNum >= 0) {
          params.maxPrice = maxNum;
        }
      }
      if (urlInStock) params.inStock = true;

      const res = await productService.getProducts(params);
      setProducts(res.data);
      setTotalPages(Math.max(1, res.meta.pages));
      setTotalCount(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load products");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [
    urlPage,
    urlSearch,
    urlCategory,
    urlMinPrice,
    urlMaxPrice,
    urlSortBy,
    urlOrder,
    urlInStock,
  ]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleApplySearchAndPrice = useCallback(() => {
    updateUrl({
      search: searchInput.trim() || undefined,
      minPrice: minPriceInput.trim() || undefined,
      maxPrice: maxPriceInput.trim() || undefined,
    });
  }, [updateUrl, searchInput, minPriceInput, maxPriceInput]);

  const handleClearFilters = useCallback(() => {
    setSearchInput("");
    setMinPriceInput("");
    setMaxPriceInput("");
    router.push("/products");
  }, [router]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === urlCategory) ?? null,
    [categories, urlCategory]
  );

  const activeFilterChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];

    if (urlCategory) {
      chips.push({
        key: "category",
        label: `Category: ${activeCategoryObj?.name ?? urlCategory}`,
        onRemove: () => updateUrl({ category: undefined }),
      });
    }
    if (urlSearch.trim()) {
      chips.push({
        key: "search",
        label: `Search: "${urlSearch.trim()}"`,
        onRemove: () => {
          setSearchInput("");
          updateUrl({ search: undefined });
        },
      });
    }
    if (urlMinPrice !== "") {
      const num = Number(urlMinPrice);
      chips.push({
        key: "minPrice",
        label: `Min: ${Number.isFinite(num) ? formatPrice(num) : urlMinPrice}`,
        onRemove: () => {
          setMinPriceInput("");
          updateUrl({ minPrice: undefined });
        },
      });
    }
    if (urlMaxPrice !== "") {
      const num = Number(urlMaxPrice);
      chips.push({
        key: "maxPrice",
        label: `Max: ${Number.isFinite(num) ? formatPrice(num) : urlMaxPrice}`,
        onRemove: () => {
          setMaxPriceInput("");
          updateUrl({ maxPrice: undefined });
        },
      });
    }
    if (urlInStock) {
      chips.push({
        key: "inStock",
        label: "In stock only",
        onRemove: () => updateUrl({ inStock: undefined }),
      });
    }

    return chips;
  }, [
    urlCategory,
    activeCategoryObj,
    urlSearch,
    urlMinPrice,
    urlMaxPrice,
    urlInStock,
    updateUrl,
  ]);

  const hasAnyUrlFilter =
    activeFilterChips.length > 0 ||
    urlSortBy !== "createdAt" ||
    urlOrder !== "desc";

  const currentSortKey = `${urlSortBy}:${urlOrder}`;
  const sortOptions = useMemo(() => {
    if (SORT_PRESETS.some((opt) => opt.value === currentSortKey)) {
      return SORT_PRESETS;
    }
    const extraLabel =
      currentSortKey === "createdAt:asc"
        ? "Oldest first"
        : currentSortKey === "ratingAvg:asc"
          ? "Rating: low to high"
          : "Custom order";
    return [...SORT_PRESETS, { value: currentSortKey, label: extraLabel }];
  }, [currentSortKey]);

  const handleSortChange = (combined: string) => {
    const [nextSortBy, nextOrder] = combined.split(":");
    updateUrl({
      sortBy: nextSortBy || "createdAt",
      order: nextOrder === "asc" ? "asc" : "desc",
    });
  };

  const breadcrumbs = useMemo(() => {
    const items: Array<{ label: string; href?: string }> = [
      { label: "Home", href: "/" },
      urlCategory
        ? { label: "Products", href: "/products" }
        : { label: "Products" },
    ];
    if (urlCategory) {
      items.push({ label: activeCategoryObj?.name ?? urlCategory });
    }
    return items;
  }, [urlCategory, activeCategoryObj]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 space-y-2">
        <Breadcrumbs items={breadcrumbs} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.02em] text-ink">
              {activeCategoryObj?.name ?? "Products"}
            </h1>
            {loading ? (
              <Skeleton className="mt-1.5 h-4 w-28" rounded="full" />
            ) : !error ? (
              <p className="mt-1 text-sm tabular-nums text-ink-soft">
                {totalCount} {totalCount === 1 ? "product" : "products"}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden"
            >
              <span>Filters</span>
              {activeFilterChips.length > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-cobalt-soft px-1.5 text-xs font-semibold tabular-nums text-cobalt">
                  {activeFilterChips.length}
                </span>
              )}
            </Button>

            <div className="w-full min-w-[200px] sm:w-52">
              <Select
                aria-label="Sort products"
                value={currentSortKey}
                onValueChange={handleSortChange}
                options={sortOptions}
                wrapperClassName="mb-0"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-column layout: filter sidebar (>=1024px) + results */}
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <aside
          aria-label="Product filters"
          className="hidden lg:block lg:w-64 shrink-0 rounded-2xl border border-line bg-tile p-5"
        >
          <ProductFilters
            categories={categories}
            loadingCategories={loadingCategories}
            activeCategorySlug={urlCategory}
            searchInput={searchInput}
            minPriceInput={minPriceInput}
            maxPriceInput={maxPriceInput}
            inStock={urlInStock}
            hasActiveFilters={activeFilterChips.length > 0}
            onSearchInputChange={setSearchInput}
            onMinPriceInputChange={setMinPriceInput}
            onMaxPriceInputChange={setMaxPriceInput}
            onApplySearchAndPrice={handleApplySearchAndPrice}
            onSelectCategory={(slug) =>
              updateUrl({ category: slug || undefined })
            }
            onToggleInStock={(checked) =>
              updateUrl({ inStock: checked ? "true" : undefined })
            }
            onClearFilters={handleClearFilters}
            idPrefix="desktop-filter"
          />
        </aside>

        <div className="min-w-0 flex-1 space-y-5">
          {/* Removable active filter chips */}
          {activeFilterChips.length > 0 && (
            <div
              aria-label="Active filters"
              className="flex flex-wrap items-center gap-2"
            >
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-full border border-line bg-tile px-3 py-1.5 text-xs font-medium text-ink hover:border-cobalt/50 hover:bg-cobalt-soft/40 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                >
                  <span className="truncate max-w-[220px]">{chip.label}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
                </button>
              ))}

              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[40px] sm:min-h-[34px] items-center rounded-full px-2.5 text-xs font-medium text-cobalt hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              >
                Clear filters
              </button>
            </div>
          )}

          {/* Grid / Skeleton / Error / EmptyState */}
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 12 }, (_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-5 text-sm text-bad">
              <p>{error}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchProducts}
              >
                Retry
              </Button>
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="No matching products"
              description="Clear one or more filters or try a different search term."
              action={
                hasAnyUrlFilter ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleClearFilters}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              <Pagination
                page={urlPage}
                totalPages={totalPages}
                total={totalCount}
                limit={12}
                onPageChange={(nextPage) =>
                  updateUrl(
                    { page: nextPage > 1 ? String(nextPage) : undefined },
                    false
                  )
                }
              />
            </>
          )}
        </div>
      </div>

      {/* Mobile filters Drawer */}
      <Drawer
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filters"
        side="left"
        footer={
          <div className="flex items-center gap-3">
            {activeFilterChips.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  handleClearFilters();
                  setMobileFiltersOpen(false);
                }}
              >
                Clear filters
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              fullWidth
              onClick={() => setMobileFiltersOpen(false)}
            >
              Show {totalCount} {totalCount === 1 ? "result" : "results"}
            </Button>
          </div>
        }
      >
        <ProductFilters
          categories={categories}
          loadingCategories={loadingCategories}
          activeCategorySlug={urlCategory}
          searchInput={searchInput}
          minPriceInput={minPriceInput}
          maxPriceInput={maxPriceInput}
          inStock={urlInStock}
          hasActiveFilters={activeFilterChips.length > 0}
          onSearchInputChange={setSearchInput}
          onMinPriceInputChange={setMinPriceInput}
          onMaxPriceInputChange={setMaxPriceInput}
          onApplySearchAndPrice={() => {
            handleApplySearchAndPrice();
            setMobileFiltersOpen(false);
          }}
          onSelectCategory={(slug) => {
            updateUrl({ category: slug || undefined });
            setMobileFiltersOpen(false);
          }}
          onToggleInStock={(checked) =>
            updateUrl({ inStock: checked ? "true" : undefined })
          }
          onClearFilters={() => {
            handleClearFilters();
            setMobileFiltersOpen(false);
          }}
          idPrefix="mobile-filter"
        />
      </Drawer>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductsCatalogSkeleton />}>
      <ProductsContent />
    </Suspense>
  );
}
