"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { categoryService } from "@/services/category.service";
import { Category } from "@/types/category";

export default function Footer() {
  const [categories, setCategories] = useState<Category[]>([]);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const list = await categoryService.getCategories();
        if (active) {
          const activeTop = list.filter(
            (c) => c.isActive !== false && !c.parentId
          );
          setCategories(
            (activeTop.length > 0
              ? activeTop
              : list.filter((c) => c.isActive !== false)
            ).slice(0, 6)
          );
        }
      } catch {
        // Degrade gracefully when backend is unavailable
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="border-t border-line bg-tile text-ink">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
          {/* Column 1: Brand & Contact */}
          <div>
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight text-ink hover:text-cobalt"
            >
              E-Shop
            </Link>
            <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-ink-soft">
              Everyday electronics, fashion accessories, home goods, beauty, and
              sport essentials with straightforward PayPal checkout.
            </p>
            <address className="mt-4 space-y-1 text-sm not-italic text-ink-soft">
              <p>123 Commerce Street, Suite 400</p>
              <p>support@eshop.local</p>
            </address>
          </div>

          {/* Column 2: Shop Categories */}
          <div>
            <h3 className="font-display text-sm font-semibold text-ink">
              Shop categories
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href="/products"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  All products
                </Link>
              </li>
              <li>
                <Link
                  href="/products?sortBy=ratingAvg&order=desc"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  Top rated
                </Link>
              </li>
              <li>
                <Link
                  href="/products?sortBy=createdAt&order=desc"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  New arrivals
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/products?category=${encodeURIComponent(category.slug)}`}
                    className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Account */}
          <div>
            <h3 className="font-display text-sm font-semibold text-ink">
              Account
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href="/profile"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  Profile
                </Link>
              </li>
              <li>
                <Link
                  href="/orders"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  My orders
                </Link>
              </li>
              <li>
                <Link
                  href="/wishlist"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  Wishlist
                </Link>
              </li>
              <li>
                <Link
                  href="/addresses"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  Saved addresses
                </Link>
              </li>
              <li>
                <Link
                  href="/cart"
                  className="text-ink-soft hover:text-cobalt motion-safe:transition-colors"
                >
                  Shopping cart
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-line pt-6 text-xs text-ink-soft sm:flex-row sm:items-center">
          <p>&copy; {currentYear} E-Shop. All rights reserved.</p>
          <p>Secure PayPal checkout</p>
        </div>
      </div>
    </footer>
  );
}
