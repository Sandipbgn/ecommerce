"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import clsx from "clsx";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Package,
  ShoppingBag,
  ZoomIn,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { productService } from "@/services/product.service";
import { cartService } from "@/services/cart.service";
import { Product } from "@/types/product";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import WishlistButton from "@/components/product/WishlistButton";
import ReviewForm from "@/components/product/ReviewForm";
import ReviewList from "@/components/product/ReviewList";
import RatingHistogram from "@/components/product/RatingHistogram";
import {
  Badge,
  Breadcrumbs,
  Button,
  EmptyState,
  LinkButton,
  Modal,
  PriceTag,
  QuantityStepper,
  Skeleton,
  StarRating,
  StatusBadge,
  Tabs,
  resolveImageUrl,
} from "@/components/ui";

function ProductDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      <Skeleton className="h-4 w-64" rounded="full" />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 flex flex-col lg:flex-row gap-3">
          <div className="order-2 lg:order-1 flex flex-row lg:flex-col gap-2.5">
            {Array.from({ length: 4 }, (_, idx) => (
              <Skeleton
                key={idx}
                className="h-16 w-16 shrink-0"
                rounded="xl"
              />
            ))}
          </div>
          <div className="order-1 lg:order-2 flex-1 rounded-2xl border border-line bg-tile p-6 aspect-square">
            <Skeleton className="h-full w-full" rounded="xl" />
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-line bg-tile p-6 space-y-5">
            <Skeleton className="h-4 w-24" rounded="full" />
            <Skeleton className="h-9 w-4/5" rounded="lg" />
            <Skeleton className="h-4 w-36" rounded="full" />
            <Skeleton className="h-9 w-32" rounded="lg" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-10 w-24" rounded="full" />
              <Skeleton className="h-10 w-24" rounded="full" />
              <Skeleton className="h-10 w-24" rounded="full" />
            </div>
            <Skeleton className="h-6 w-28" rounded="full" />
            <div className="flex gap-3 pt-2">
              <Skeleton className="h-10 w-32" rounded="xl" />
              <Skeleton className="h-11 flex-1" rounded="xl" />
              <Skeleton className="h-10 w-24" rounded="xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductDetailContent() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();

  const idOrSlug = typeof params.id === "string" ? params.id : "";

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const [zoomOpen, setZoomOpen] = useState(false);

  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [reviewsVersion, setReviewsVersion] = useState(0);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const fetchProduct = useCallback(
    async (silent = false) => {
      if (!idOrSlug) return;
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const data = await productService.getProductById(idOrSlug);
        setProduct(data);
        if (!silent) {
          setSelectedImageIndex(0);
          setFailedImages(new Set());
          setSelectedVariantId("");
          setQuantity(1);
        }
      } catch (err) {
        const msg = getErrorMessage(err, "Could not load product");
        if (!silent) {
          setError(msg);
          toast.error(msg);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [idOrSlug]
  );

  useEffect(() => {
    fetchProduct(false);
  }, [fetchProduct]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const sorted = [...(product.images ?? [])].sort(
      (a, b) => a.position - b.position
    );
    const urls = sorted
      .map((img) => ({
        id: img.id,
        url: resolveImageUrl(img.url),
      }))
      .filter((img): img is { id: string; url: string } => Boolean(img.url));

    if (urls.length > 0) return urls;

    const fallback = resolveImageUrl(product.imageUrl);
    return fallback ? [{ id: "cover", url: fallback }] : [];
  }, [product]);

  const activeVariants = useMemo(() => {
    if (!product?.variants) return [];
    return product.variants.filter((v) => v.isActive !== false);
  }, [product]);

  const hasVariants = activeVariants.length > 0;
  const selectedVariant = useMemo(
    () => activeVariants.find((v) => v.id === selectedVariantId) ?? null,
    [activeVariants, selectedVariantId]
  );

  const effectivePrice = useMemo(() => {
    if (!product) return 0;
    if (selectedVariant && selectedVariant.price !== null) {
      return Number(selectedVariant.price);
    }
    return Number(product.price);
  }, [product, selectedVariant]);

  const availableStock = useMemo(() => {
    if (!product) return 0;
    if (hasVariants) {
      return selectedVariant ? selectedVariant.stock : 0;
    }
    return product.stock;
  }, [product, hasVariants, selectedVariant]);

  useEffect(() => {
    if (availableStock <= 0) {
      setQuantity(1);
    } else if (quantity > availableStock) {
      setQuantity(availableStock);
    } else if (quantity < 1) {
      setQuantity(1);
    }
  }, [availableStock, quantity]);

  const handleVariantChange = (variantId: string) => {
    setSelectedVariantId(variantId);
    setQuantity(1);
  };

  const triggerAddedConfirmation = () => {
    setJustAdded(true);
    if (addedTimerRef.current) {
      clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  const handleAddToCart = async () => {
    if (!product) return;

    if (!user) {
      toast.error("Sign in to add items to your cart");
      router.push(
        `/login?redirect=${encodeURIComponent(`/products/${idOrSlug}`)}`
      );
      return;
    }

    if (hasVariants && !selectedVariant) {
      toast.error("Select an option before adding to cart");
      return;
    }

    if (availableStock <= 0 || quantity < 1 || quantity > availableStock) {
      toast.error("Requested quantity is not available");
      return;
    }

    try {
      setAddingToCart(true);
      await cartService.addToCart({
        productId: product.id,
        ...(selectedVariant ? { variantId: selectedVariant.id } : {}),
        quantity,
      });
      window.dispatchEvent(new Event("cart:updated"));
      triggerAddedConfirmation();
      toast.success("Added to cart");

      const redirect = searchParams.get("redirect");
      if (redirect) {
        router.push(redirect);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add item to cart"));
    } finally {
      setAddingToCart(false);
    }
  };

  const handleReviewsChanged = useCallback(() => {
    setReviewsVersion((v) => v + 1);
    fetchProduct(true);
  }, [fetchProduct]);

  const handleScrollToReviews = () => {
    setActiveTabIndex(1);
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const markImageFailed = (url: string) => {
    setFailedImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="Product unavailable"
          description={
            error || "This product may have been removed or is no longer active."
          }
          action={
            <LinkButton href="/products" variant="secondary">
              Back to products
            </LinkButton>
          }
        />
      </div>
    );
  }

  const currentMainImage =
    galleryImages[selectedImageIndex] ?? galleryImages[0] ?? null;
  const mainImageReady = Boolean(
    currentMainImage && !failedImages.has(currentMainImage.url)
  );
  const mainIsInline = Boolean(
    currentMainImage &&
      (currentMainImage.url.startsWith("data:") ||
        currentMainImage.url.startsWith("blob:"))
  );

  const compareAtNum =
    product.compareAtPrice !== null && product.compareAtPrice !== undefined
      ? Number(product.compareAtPrice)
      : null;

  const canAddToCart =
    !addingToCart &&
    (!hasVariants || Boolean(selectedVariant)) &&
    availableStock > 0 &&
    quantity >= 1 &&
    quantity <= availableStock;

  const displaySku = selectedVariant?.sku ?? product.sku;
  const allVariantsSoldOut =
    hasVariants && activeVariants.every((v) => v.stock <= 0);

  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/products" },
    ...(product.category
      ? [
          {
            label: product.category.name,
            href: `/products?category=${encodeURIComponent(product.category.slug)}`,
          },
        ]
      : []),
    { label: product.name },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-10 sm:space-y-12">
      <Breadcrumbs items={breadcrumbItems} />

      {/* 2-Column Product Section */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Gallery (vertical thumbs on desktop, horizontal below on mobile) */}
        <div className="lg:col-span-7 flex flex-col lg:flex-row gap-3">
          {galleryImages.length > 1 && (
            <div
              role="region"
              aria-label="Product gallery thumbnails"
              className="order-2 lg:order-1 flex flex-row lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto lg:max-h-[540px] pb-1 lg:pb-0 lg:w-20 shrink-0 no-scrollbar"
            >
              {galleryImages.map((img, idx) => {
                const isSelected = idx === selectedImageIndex;
                const thumbFailed = failedImages.has(img.url);
                const thumbInline =
                  img.url.startsWith("data:") || img.url.startsWith("blob:");
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    aria-label={`View image ${idx + 1} of ${galleryImages.length}`}
                    aria-pressed={isSelected}
                    className={clsx(
                      "relative h-16 w-16 lg:h-20 lg:w-20 shrink-0 overflow-hidden rounded-xl border bg-tile p-1.5 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
                      isSelected
                        ? "border-cobalt ring-2 ring-cobalt/25"
                        : "border-line hover:border-ink-soft/45"
                    )}
                  >
                    {!thumbFailed ? (
                      <Image
                        src={img.url}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        fill
                        sizes="80px"
                        unoptimized={thumbInline}
                        onError={() => markImageFailed(img.url)}
                        className="object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-paper/70 text-ink-soft/50">
                        <Package className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Main Image Tile */}
          <div className="order-1 lg:order-2 flex-1 overflow-hidden rounded-2xl border border-line bg-tile">
            <div className="relative aspect-square w-full p-5 sm:p-8">
              {currentMainImage && mainImageReady ? (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label={`Zoom image for ${product.name}`}
                  className="group relative block h-full w-full cursor-zoom-in rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                >
                  <Image
                    key={currentMainImage.url}
                    src={currentMainImage.url}
                    alt={product.name}
                    fill
                    priority
                    unoptimized={mainIsInline}
                    sizes="(max-width: 1024px) 100vw, 55vw"
                    onError={() => markImageFailed(currentMainImage.url)}
                    className="object-contain motion-safe:transition-opacity motion-safe:duration-150"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-1 bottom-1 inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-tile/95 text-ink-soft group-hover:border-cobalt/50 group-hover:text-cobalt motion-safe:transition-colors"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </span>
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-xl bg-paper/70 text-ink-soft/45">
                  <Package className="h-14 w-14 stroke-[1.5]" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Sticky Buy Box */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              {product.category && (
                <Link
                  href={`/products?category=${encodeURIComponent(product.category.slug)}`}
                  className="inline-block text-sm font-medium text-cobalt hover:underline rounded-sm"
                >
                  {product.category.name}
                </Link>
              )}

              <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.02em] leading-tight text-ink">
                {product.name}
              </h1>

              {displaySku && (
                <p className="text-xs tabular-nums text-ink-soft">
                  SKU {displaySku}
                </p>
              )}
            </div>

            {/* Rating anchor link */}
            <div>
              <button
                type="button"
                onClick={handleScrollToReviews}
                className="inline-flex min-h-[40px] items-center gap-2.5 rounded-xl px-1.5 -ml-1.5 text-left hover:bg-paper motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              >
                {(product.ratingCount ?? 0) > 0 && (
                  <StarRating
                    rating={Number(product.ratingAvg ?? 0)}
                    count={product.ratingCount ?? 0}
                    size="sm"
                  />
                )}
                <span className="text-sm font-medium text-cobalt hover:underline">
                  {(product.ratingCount ?? 0) > 0
                    ? "Read reviews"
                    : "Write a review"}
                </span>
              </button>
            </div>

            {/* Price */}
            <PriceTag
              price={effectivePrice}
              compareAtPrice={compareAtNum}
              size="lg"
            />

            {/* Variant chips */}
            {hasVariants && (
              <div className="space-y-2.5 border-t border-line pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-ink">Options</span>
                  <span className="text-xs text-ink-soft">
                    {selectedVariant
                      ? selectedVariant.name
                      : allVariantsSoldOut
                        ? "All options sold out"
                        : "Choose an option"}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Product options"
                  className="flex flex-wrap gap-2"
                >
                  {activeVariants.map((variant) => {
                    const isSelected = variant.id === selectedVariantId;
                    const isSoldOut = variant.stock <= 0;
                    const hasCustomPrice =
                      variant.price !== null &&
                      Number(variant.price) !== Number(product.price);

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isSoldOut}
                        onClick={() => handleVariantChange(variant.id)}
                        className={clsx(
                          "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2",
                          isSoldOut
                            ? "cursor-not-allowed border-line bg-paper text-ink-soft/60 line-through opacity-75"
                            : isSelected
                              ? "border-cobalt bg-cobalt-soft font-semibold text-cobalt"
                              : "border-line bg-tile text-ink hover:border-ink-soft/45 hover:bg-paper"
                        )}
                      >
                        <span>{variant.name}</span>
                        {hasCustomPrice && (
                          <span className="text-xs tabular-nums opacity-85">
                            ({formatPrice(variant.price)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedVariant?.attributes &&
                  Object.keys(selectedVariant.attributes).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {Object.entries(selectedVariant.attributes).map(
                        ([key, val]) => (
                          <Badge key={key} variant="default">
                            {key}: {String(val)}
                          </Badge>
                        )
                      )}
                    </div>
                  )}
              </div>
            )}

            {/* Stock line */}
            <div className="border-t border-line pt-4">
              {hasVariants && !selectedVariant ? (
                <p className="text-sm text-ink-soft">
                  {allVariantsSoldOut
                    ? "All options are currently out of stock."
                    : "Select an option to check availability."}
                </p>
              ) : availableStock <= 0 ? (
                <StatusBadge status="out_of_stock" />
              ) : availableStock <= 5 ? (
                <div className="flex items-center gap-2">
                  <StatusBadge status="low_stock" />
                  <span className="text-sm font-medium tabular-nums text-deal">
                    Only {availableStock} left
                  </span>
                </div>
              ) : (
                <StatusBadge
                  status="in_stock"
                  label={`${availableStock} in stock`}
                />
              )}
            </div>

            {/* QuantityStepper + Add to cart + Save */}
            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <QuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                  min={1}
                  max={Math.max(1, availableStock)}
                  disabled={
                    (hasVariants && !selectedVariant) || availableStock <= 0
                  }
                />

                <Button
                  type="button"
                  variant={justAdded ? "accent" : "primary"}
                  size="lg"
                  className="flex-1 min-w-[160px]"
                  loading={addingToCart}
                  disabled={!canAddToCart}
                  onClick={handleAddToCart}
                  leftIcon={
                    justAdded ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    )
                  }
                >
                  {justAdded
                    ? "Added"
                    : hasVariants && !selectedVariant
                      ? "Select an option"
                      : availableStock <= 0
                        ? "Out of stock"
                        : "Add to cart"}
                </Button>

                <WishlistButton
                  productId={product.id}
                  redirectPath={`/products/${idOrSlug}`}
                  variant="button"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs: Details / Reviews */}
      <div id="product-tabs" ref={tabsRef} className="scroll-mt-24 pt-2">
        <Tabs
          variant="underline"
          selectedIndex={activeTabIndex}
          onChange={setActiveTabIndex}
          items={[
            {
              id: "details",
              label: "Details",
              content: (
                <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6 space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">
                      Product description
                    </h2>
                    <p className="mt-2 max-w-[68ch] text-base leading-relaxed text-ink-soft whitespace-pre-line">
                      {product.description}
                    </p>
                  </div>

                  <dl className="grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-3 text-sm">
                    {product.category && (
                      <div>
                        <dt className="text-ink-soft">Category</dt>
                        <dd className="mt-0.5 font-medium text-ink">
                          <Link
                            href={`/products?category=${encodeURIComponent(product.category.slug)}`}
                            className="hover:text-cobalt"
                          >
                            {product.category.name}
                          </Link>
                        </dd>
                      </div>
                    )}
                    {displaySku && (
                      <div>
                        <dt className="text-ink-soft">SKU</dt>
                        <dd className="mt-0.5 font-medium tabular-nums text-ink">
                          {displaySku}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-ink-soft">Options</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {hasVariants
                          ? `${activeVariants.length} available options`
                          : "Standard edition"}
                      </dd>
                    </div>
                  </dl>
                </div>
              ),
            },
            {
              id: "reviews",
              label: "Reviews",
              badge: product.ratingCount ?? 0,
              content: (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
                  <div className="lg:col-span-5 space-y-6">
                    <RatingHistogram
                      productId={product.id}
                      ratingAvg={Number(product.ratingAvg ?? 0)}
                      ratingCount={product.ratingCount ?? 0}
                      refreshTrigger={reviewsVersion}
                    />
                    <ReviewForm
                      productId={product.id}
                      redirectPath={`/products/${idOrSlug}`}
                      onSubmitted={handleReviewsChanged}
                    />
                  </div>
                  <div className="lg:col-span-7">
                    <ReviewList
                      productId={product.id}
                      refreshTrigger={reviewsVersion}
                      onReviewsChanged={handleReviewsChanged}
                    />
                  </div>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Image Zoom Modal */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={product.name}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="relative aspect-square sm:aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-tile">
            {currentMainImage && mainImageReady ? (
              <Image
                src={currentMainImage.url}
                alt={product.name}
                fill
                unoptimized={mainIsInline}
                sizes="(max-width: 768px) 100vw, 720px"
                className="object-contain p-4"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-paper/70 text-ink-soft/45">
                <Package className="h-14 w-14" aria-hidden="true" />
              </div>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<ChevronLeft className="h-4 w-4" />}
                onClick={() =>
                  setSelectedImageIndex((prev) =>
                    prev === 0 ? galleryImages.length - 1 : prev - 1
                  )
                }
              >
                Previous
              </Button>
              <span className="text-sm tabular-nums text-ink-soft">
                {selectedImageIndex + 1} of {galleryImages.length}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                rightIcon={<ChevronRight className="h-4 w-4" />}
                onClick={() =>
                  setSelectedImageIndex((prev) =>
                    prev === galleryImages.length - 1 ? 0 : prev + 1
                  )
                }
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <ProductDetailContent />
    </Suspense>
  );
}
