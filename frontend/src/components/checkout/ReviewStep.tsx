"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, MapPin, Package } from "lucide-react";
import Button, { LinkButton } from "@/components/ui/Button";
import ImageTile from "@/components/ui/ImageTile";
import { formatPrice } from "@/lib/money";
import { Address } from "@/types/address";
import { CartItem } from "@/types/cart";

export interface ReviewStepProps {
  selectedAddress: Address | undefined;
  items: CartItem[];
  placingOrder: boolean;
  hasUnavailableItems: boolean;
  onBackToAddress: () => void;
  onPlaceOrder: () => void;
}

export default function ReviewStep({
  selectedAddress,
  items,
  placingOrder,
  hasUnavailableItems,
  onBackToAddress,
  onPlaceOrder,
}: ReviewStepProps) {
  return (
    <div className="space-y-5">
      {/* Selected shipping address */}
      <section
        aria-labelledby="review-address-heading"
        className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-5 w-5 text-ink-soft" aria-hidden="true" />
            <h2
              id="review-address-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              Shipping address
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBackToAddress}
            disabled={placingOrder}
          >
            Change
          </Button>
        </div>

        {selectedAddress ? (
          <div className="mt-3 rounded-xl border border-line bg-paper p-4 text-sm">
            <p className="font-semibold text-ink">{selectedAddress.fullName}</p>
            <p className="mt-1 text-ink-soft">{selectedAddress.line1}</p>
            {selectedAddress.line2 && (
              <p className="text-ink-soft">{selectedAddress.line2}</p>
            )}
            <p className="text-ink-soft">
              {selectedAddress.city}, {selectedAddress.state}{" "}
              {selectedAddress.postalCode}
            </p>
            <p className="text-ink-soft">{selectedAddress.country}</p>
            <p className="mt-1 text-xs text-ink-soft">
              Phone {selectedAddress.phone}
            </p>
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
            No shipping address selected. Go back and choose an address.
          </div>
        )}
      </section>

      {/* Order items */}
      <section
        aria-labelledby="review-items-heading"
        className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-ink-soft" aria-hidden="true" />
            <h2
              id="review-items-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              Items in this order
            </h2>
            <span className="inline-flex items-center rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-soft">
              {items.reduce((acc, item) => acc + item.quantity, 0)}
            </span>
          </div>
          <LinkButton href="/cart" variant="ghost" size="sm">
            Edit cart
          </LinkButton>
        </div>

        <ul className="mt-4 divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="py-4 first:pt-1 last:pb-1">
              <div className="flex items-start gap-3.5">
                <div className="h-16 w-16 shrink-0">
                  <ImageTile
                    src={item.product.imageUrl}
                    alt={item.product.name}
                    padding="sm"
                    rounded="xl"
                    sizes="64px"
                    className="border border-line"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.product.slug || item.product.id}`}
                    className="line-clamp-2 text-sm font-semibold text-ink hover:text-cobalt"
                  >
                    {item.product.name}
                  </Link>
                  {item.variant && (
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {item.variant.name}
                    </p>
                  )}
                  <p className="mt-1 text-xs tabular-nums text-ink-soft">
                    Qty {item.quantity} at {formatPrice(item.unitPrice)}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <span className="text-sm font-semibold tabular-nums text-ink">
                    {formatPrice(item.lineTotal)}
                  </span>
                </div>
              </div>

              {!item.available && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-bad/20 bg-bad-soft px-3 py-2 text-xs text-bad">
                  <AlertCircle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    This item is unavailable or out of stock. Return to your
                    cart to update or remove it.
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            onClick={onBackToAddress}
            disabled={placingOrder}
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          >
            Back to address
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={placingOrder}
            disabled={placingOrder || !selectedAddress || hasUnavailableItems}
            onClick={onPlaceOrder}
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          >
            Continue to payment
          </Button>
        </div>
      </section>
    </div>
  );
}
