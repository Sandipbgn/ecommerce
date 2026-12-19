"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { categoryService } from "@/services/category.service";
import { Product } from "@/types/product";
import { Category } from "@/types/category";
import { getErrorMessage } from "@/lib/api-error";
import ProductCard from "@/components/product/ProductCard";
import CategoryMosaic, {
  CategoryMosaicSkeleton,
  MosaicCategoryItem,
} from "@/components/home/CategoryMosaic";
import { Button, EmptyState, LinkButton, ProductCardSkeleton } from "@/components/ui";

function computeRecursiveProductCounts(
  categories: Category[]
): Map<string, number> {
  const childrenByParent = new Map<string, string[]>();
  const directCountById = new Map<string, number>();

  for (const cat of categories) {
    directCountById.set(cat.id, cat.productCount ?? 0);
    if (cat.parentId) {
      const siblings = childrenByParent.get(cat.parentId);
      if (siblings) {
        siblings.push(cat.id);
      } else {
        childrenByParent.set(cat.parentId, [cat.id]);
      }
    }
  }

  const memo = new Map<string, number>();
  const sumDescendants = (id: string, visiting: Set<string>): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;

    visiting.add(id);
    let total = directCountById.get(id) ?? 0;
    const children = childrenByParent.get(id);
    if (children) {
      for (const childId of children) {
        total += sumDescendants(childId, visiting);
      }
    }
    visiting.delete(id);
    memo.set(id, total);
    return total;
  };

  for (const cat of categories) {
    sumDescendants(cat.id, new Set());
  }

  return memo;
}

function selectMosaicCategories(
  categories: Category[],
  recursiveCounts: Map<string, number>
): Category[] {
  const active = categories.filter((c) => c.isActive !== false);
  const byPopularity = (a: Category, b: Category) => {
    const diff =
      (recursiveCounts.get(b.id) ?? 0) - (recursiveCounts.get(a.id) ?? 0);
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  };

  const topLevel = active.filter((c) => !c.parentId).sort(byPopularity);
  if (topLevel.length >= 6) {
    return topLevel.slice(0, 6);
  }

  const selectedIds = new Set(topLevel.map((c) => c.id));
  const subCategories = active
    .filter((c) => c.parentId && !selectedIds.has(c.id))
    .sort(byPopularity);

  return [...topLevel, ...subCategories].slice(0, 6);
}

export default function HomePage() {
  const [mosaicItems, setMosaicItems] = useState<MosaicCategoryItem[]>([]);
  const [topRatedProducts, setTopRatedProducts] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);

  const [loadingMosaic, setLoadingMosaic] = useState(true);
  const [loadingTopRated, setLoadingTopRated] = useState(true);
  const [loadingNewArrivals, setLoadingNewArrivals] = useState(true);

  const [mosaicError, setMosaicError] = useState<string | null>(null);
  const [topRatedError, setTopRatedError] = useState<string | null>(null);
  const [newArrivalsError, setNewArrivalsError] = useState<string | null>(null);

  const loadMosaic = useCallback(async () => {
    setLoadingMosaic(true);
    setMosaicError(null);

    try {
      const categories = await categoryService.getCategories();
      const recursiveCounts = computeRecursiveProductCounts(categories);
      const chosen = selectMosaicCategories(categories, recursiveCounts);

      if (chosen.length === 0) {
        setMosaicItems([]);
        return;
      }

      const productQueries = await Promise.allSettled(
        chosen.map((cat) =>
          productService.getProducts({
            category: cat.slug,
            limit: 4,
            sortBy: "ratingAvg",
            order: "desc",
          })
        )
      );

      const resolvedItems: MosaicCategoryItem[] = chosen.map((cat, idx) => {
        const res = productQueries[idx];
        const fallbackCount = recursiveCounts.get(cat.id) ?? cat.productCount ?? 0;

        if (res && res.status === "fulfilled") {
          const withImage = res.value.data.find((p) =>
            Boolean(p.imageUrl || p.images?.[0]?.url)
          );
          const productImage =
            withImage?.imageUrl ||
            withImage?.images?.[0]?.url ||
            cat.imageUrl ||
            null;
          const totalCount =
            typeof res.value.meta?.total === "number"
              ? res.value.meta.total
              : fallbackCount;
          return {
            category: cat,
            imageUrl: productImage,
            productCount: totalCount,
          };
        }

        return {
          category: cat,
          imageUrl: cat.imageUrl ?? null,
          productCount: fallbackCount,
        };
      });

      setMosaicItems(resolvedItems);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load categories");
      setMosaicError(msg);
      toast.error(msg);
    } finally {
      setLoadingMosaic(false);
    }
  }, []);

  const loadTopRated = useCallback(async () => {
    setLoadingTopRated(true);
    setTopRatedError(null);

    try {
      const res = await productService.getProducts({
        limit: 4,
        sortBy: "ratingAvg",
        order: "desc",
      });
      setTopRatedProducts(res.data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load top rated products");
      setTopRatedError(msg);
      toast.error(msg);
    } finally {
      setLoadingTopRated(false);
    }
  }, []);

  const loadNewArrivals = useCallback(async () => {
    setLoadingNewArrivals(true);
    setNewArrivalsError(null);

    try {
      const res = await productService.getProducts({
        limit: 8,
        sortBy: "createdAt",
        order: "desc",
      });
      setNewArrivals(res.data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load new arrivals");
      setNewArrivalsError(msg);
      toast.error(msg);
    } finally {
      setLoadingNewArrivals(false);
    }
  }, []);

  useEffect(() => {
    void loadMosaic();
    void loadTopRated();
    void loadNewArrivals();
  }, [loadMosaic, loadTopRated, loadNewArrivals]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-12 sm:space-y-14">
      {/* 1. Category mosaic */}
      <section aria-labelledby="home-categories-heading">
        <h1 id="home-categories-heading" className="sr-only">
          Shop by category
        </h1>

        {loadingMosaic ? (
          <CategoryMosaicSkeleton />
        ) : mosaicError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-5 text-sm text-bad">
            <p>{mosaicError}</p>
            <Button type="button" variant="secondary" size="sm" onClick={loadMosaic}>
              Retry
            </Button>
          </div>
        ) : mosaicItems.length === 0 ? (
          <EmptyState
            title="No categories yet"
            description="Browse the full catalog to see available items."
            action={
              <LinkButton href="/products" variant="secondary">
                Browse products
              </LinkButton>
            }
          />
        ) : (
          <CategoryMosaic items={mosaicItems} />
        )}
      </section>

      {/* 2. Top rated row (4 ProductCards) */}
      <section aria-labelledby="top-rated-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="top-rated-heading"
            className="font-display text-2xl font-bold tracking-[-0.02em] text-ink"
          >
            Top rated
          </h2>
          <Link
            href="/products?sortBy=ratingAvg&order=desc"
            className="inline-flex min-h-[40px] items-center text-sm font-medium text-cobalt hover:underline rounded-sm"
          >
            View all
          </Link>
        </div>

        {loadingTopRated ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        ) : topRatedError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-5 text-sm text-bad">
            <p>{topRatedError}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadTopRated}
            >
              Retry
            </Button>
          </div>
        ) : topRatedProducts.length === 0 ? (
          <EmptyState
            title="No rated products yet"
            description="Browse the catalog to explore current items."
            action={
              <LinkButton href="/products" variant="secondary">
                Browse products
              </LinkButton>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {topRatedProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 3. New arrivals grid (8 ProductCards) */}
      <section aria-labelledby="new-arrivals-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="new-arrivals-heading"
            className="font-display text-2xl font-bold tracking-[-0.02em] text-ink"
          >
            New arrivals
          </h2>
          <Link
            href="/products?sortBy=createdAt&order=desc"
            className="inline-flex min-h-[40px] items-center text-sm font-medium text-cobalt hover:underline rounded-sm"
          >
            View all
          </Link>
        </div>

        {loadingNewArrivals ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        ) : newArrivalsError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad-soft p-5 text-sm text-bad">
            <p>{newArrivalsError}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadNewArrivals}
            >
              Retry
            </Button>
          </div>
        ) : newArrivals.length === 0 ? (
          <EmptyState
            title="No new arrivals yet"
            description="Check back soon for new items in the catalog."
            action={
              <LinkButton href="/products" variant="secondary">
                Browse products
              </LinkButton>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 4. Slim factual trust row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
          <span>Secure PayPal checkout</span>
        </span>
        <Link
          href="/products"
          className="font-medium text-ink hover:text-cobalt motion-safe:transition-colors"
        >
          Browse all products
        </Link>
      </div>
    </div>
  );
}
