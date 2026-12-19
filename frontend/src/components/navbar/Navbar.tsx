"use client";

import React, {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import clsx from "clsx";
import {
  ChevronDown,
  Heart,
  LogOut,
  MapPin,
  Menu as MenuIcon,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cartService } from "@/services/cart.service";
import { categoryService } from "@/services/category.service";
import { Category } from "@/types/category";
import Drawer from "@/components/ui/Drawer";
import Disclosure from "@/components/ui/Disclosure";

function SearchParamsSync({
  onSync,
}: {
  onSync: (search: string, category: string) => void;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  useEffect(() => {
    const search = searchParams.get("search") ?? "";
    const category =
      pathname === "/products" ? (searchParams.get("category") ?? "") : "";
    onSync(search, category);
  }, [searchParams, pathname, onSync]);

  return null;
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);

  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const handleParamSync = useCallback((search: string, category: string) => {
    setSearchQuery(search);
    setActiveCategory(category);
  }, []);

  useEffect(() => {
    let active = true;
    const loadCategories = async () => {
      try {
        const list = await categoryService.getCategories();
        if (active) {
          setCategories(list.filter((c) => c.isActive !== false));
        }
      } catch {
        // Degrade gracefully when backend is unavailable
      }
    };
    loadCategories();
    return () => {
      active = false;
    };
  }, []);

  const loadCartCount = useCallback(async () => {
    if (!user) {
      setCartCount(0);
      return;
    }
    try {
      const cart = await cartService.getCart();
      setCartCount(cart.itemCount ?? cart.items.length);
    } catch {
      setCartCount(0);
    }
  }, [user]);

  useEffect(() => {
    loadCartCount();
  }, [loadCartCount, pathname]);

  useEffect(() => {
    const handleCartUpdated = () => {
      loadCartCount();
    };
    const handleAuthLogout = () => {
      setCartCount(0);
    };
    window.addEventListener("cart:updated", handleCartUpdated);
    window.addEventListener("auth:logout", handleAuthLogout);
    return () => {
      window.removeEventListener("cart:updated", handleCartUpdated);
      window.removeEventListener("auth:logout", handleAuthLogout);
    };
  }, [loadCartCount]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setMobileSearchOpen(false);
    setMobileDrawerOpen(false);
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/products");
    }
  };

  const handleLogout = async () => {
    await logout();
    setCartCount(0);
    setMobileDrawerOpen(false);
    router.push("/");
  };

  const topLevelCategories = categories.filter((c) => !c.parentId);
  const railCategories =
    topLevelCategories.length > 0 ? topLevelCategories : categories;

  const isAllProductsActive =
    pathname === "/products" && !activeCategory;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-tile">
      <Suspense fallback={null}>
        <SearchParamsSync onSync={handleParamSync} />
      </Suspense>

      {/* Top row */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: mobile hamburger + wordmark */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open menu"
            className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-paper md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            <MenuIcon className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-1 font-display text-xl font-bold tracking-tight text-ink hover:text-cobalt motion-safe:transition-colors"
          >
            <span>E-Shop</span>
          </Link>
        </div>

        {/* Center: desktop search box */}
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="hidden md:flex flex-1 max-w-xl mx-4"
        >
          <div className="relative flex w-full items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-soft"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
              className="h-10 w-full rounded-xl border border-line bg-paper/75 pl-10 pr-20 text-sm text-ink placeholder:text-ink-soft/75 focus:bg-tile focus:border-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/30 motion-safe:transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-14 inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-paper hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1.5 inline-flex h-7 items-center rounded-lg bg-ink px-2.5 text-xs font-medium text-white hover:bg-cobalt motion-safe:transition-colors"
            >
              Search
            </button>
          </div>
        </form>

        {/* Right: actions */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          {/* Mobile search toggle */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label={mobileSearchOpen ? "Close search" : "Open search"}
            aria-expanded={mobileSearchOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-paper md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            {mobileSearchOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Search className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {/* Admin shortcut for admins */}
          {user && user.role === "admin" && (
            <Link
              href="/admin/dashboard"
              className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink hover:border-cobalt/40 hover:text-cobalt motion-safe:transition-colors"
            >
              <ShieldCheck className="h-4 w-4 text-cobalt" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}

          {/* Wishlist link */}
          <Link
            href="/wishlist"
            aria-label="Wishlist"
            className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-paper hover:text-ink motion-safe:transition-colors"
          >
            <Heart className="h-5 w-5" aria-hidden="true" />
          </Link>

          {/* Account Menu or Login/Register */}
          {user ? (
            <Menu as="div" className="relative hidden sm:block">
              <MenuButton className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-ink hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt motion-safe:transition-colors">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-cobalt-soft text-xs font-semibold text-cobalt">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden lg:inline max-w-[120px] truncate">
                  {user.name}
                </span>
                <ChevronDown
                  className="h-4 w-4 text-ink-soft"
                  aria-hidden="true"
                />
              </MenuButton>

              <MenuItems
                anchor={{ to: "bottom end", gap: 8 }}
                transition
                portal
                className="z-50 w-56 rounded-2xl border border-line bg-tile p-1.5 shadow-xl focus:outline-none motion-safe:transition motion-safe:duration-150 data-[closed]:opacity-0 data-[closed]:scale-[0.98]"
              >
                <div className="border-b border-line px-3 py-2 mb-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-ink-soft">{user.email}</p>
                </div>

                <MenuItem>
                  <Link
                    href="/profile"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink data-[focus]:bg-paper"
                  >
                    <UserIcon
                      className="h-4 w-4 text-ink-soft"
                      aria-hidden="true"
                    />
                    <span>Profile</span>
                  </Link>
                </MenuItem>
                <MenuItem>
                  <Link
                    href="/orders"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink data-[focus]:bg-paper"
                  >
                    <Package
                      className="h-4 w-4 text-ink-soft"
                      aria-hidden="true"
                    />
                    <span>My orders</span>
                  </Link>
                </MenuItem>
                <MenuItem>
                  <Link
                    href="/wishlist"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink data-[focus]:bg-paper"
                  >
                    <Heart
                      className="h-4 w-4 text-ink-soft"
                      aria-hidden="true"
                    />
                    <span>Wishlist</span>
                  </Link>
                </MenuItem>
                <MenuItem>
                  <Link
                    href="/addresses"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink data-[focus]:bg-paper"
                  >
                    <MapPin
                      className="h-4 w-4 text-ink-soft"
                      aria-hidden="true"
                    />
                    <span>Addresses</span>
                  </Link>
                </MenuItem>

                {user.role === "admin" && (
                  <MenuItem>
                    <Link
                      href="/admin/dashboard"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-cobalt data-[focus]:bg-cobalt-soft/60"
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Admin dashboard</span>
                    </Link>
                  </MenuItem>
                )}

                <div className="my-1 border-t border-line" />

                <MenuItem>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-bad data-[focus]:bg-bad-soft/60"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                </MenuItem>
              </MenuItems>
            </Menu>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                href="/login"
                className="inline-flex min-h-[40px] items-center rounded-xl px-3 text-sm font-medium text-ink hover:bg-paper motion-safe:transition-colors"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-ink px-3.5 text-sm font-medium text-white hover:bg-cobalt motion-safe:transition-colors"
              >
                Register
              </Link>
            </div>
          )}

          {/* Cart link with live count badge */}
          <Link
            href="/cart"
            aria-label={`Shopping cart${cartCount > 0 ? `, ${cartCount} items` : ""}`}
            className="relative inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-ink hover:bg-paper motion-safe:transition-colors"
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-cobalt px-1.5 text-[11px] font-semibold tabular-nums text-white">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Mobile expandable search row */}
      {mobileSearchOpen && (
        <div className="border-t border-line bg-tile px-4 py-3 md:hidden">
          <form onSubmit={handleSearchSubmit} role="search" className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
                aria-hidden="true"
              />
              <input
                ref={mobileSearchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                aria-label="Search products"
                className="h-10 w-full rounded-xl border border-line bg-paper/75 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft/75 focus:bg-tile focus:border-cobalt focus-visible:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-cobalt"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {/* Desktop category rail */}
      <nav
        aria-label="Product categories"
        className="hidden border-t border-line/70 bg-tile md:block"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-4 sm:px-6 no-scrollbar">
          <Link
            href="/products"
            className={clsx(
              "shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap motion-safe:transition-colors",
              isAllProductsActive
                ? "border-ink font-semibold text-ink"
                : "border-transparent font-medium text-ink-soft hover:text-ink"
            )}
          >
            All
          </Link>

          {railCategories.map((category) => {
            const isSelected =
              pathname === "/products" && activeCategory === category.slug;
            return (
              <Link
                key={category.id}
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                className={clsx(
                  "shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap motion-safe:transition-colors",
                  isSelected
                    ? "border-ink font-semibold text-ink"
                    : "border-transparent font-medium text-ink-soft hover:text-ink"
                )}
              >
                {category.name}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Drawer navigation */}
      <Drawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        title="Menu"
        side="left"
        size="sm"
      >
        <div className="space-y-5">
          <form onSubmit={handleSearchSubmit} role="search" className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
              className="h-10 w-full rounded-xl border border-line bg-paper/75 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft/75 focus:bg-tile focus:border-cobalt focus-visible:outline-none"
            />
          </form>

          <div className="space-y-1">
            <Link
              href="/"
              onClick={() => setMobileDrawerOpen(false)}
              className={clsx(
                "flex min-h-[40px] items-center rounded-xl px-3 text-sm font-medium",
                pathname === "/"
                  ? "bg-cobalt-soft text-cobalt font-semibold"
                  : "text-ink hover:bg-paper"
              )}
            >
              Home
            </Link>
            <Link
              href="/products"
              onClick={() => setMobileDrawerOpen(false)}
              className={clsx(
                "flex min-h-[40px] items-center rounded-xl px-3 text-sm font-medium",
                isAllProductsActive
                  ? "bg-cobalt-soft text-cobalt font-semibold"
                  : "text-ink hover:bg-paper"
              )}
            >
              All products
            </Link>
          </div>

          {railCategories.length > 0 && (
            <Disclosure title="Categories" defaultOpen>
              <div className="space-y-1 pt-1">
                {railCategories.map((category) => (
                  <Link
                    key={category.id}
                    href={`/products?category=${encodeURIComponent(category.slug)}`}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={clsx(
                      "flex min-h-[40px] items-center rounded-xl px-2.5 text-sm",
                      activeCategory === category.slug
                        ? "bg-cobalt-soft font-semibold text-cobalt"
                        : "text-ink-soft hover:bg-paper hover:text-ink"
                    )}
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </Disclosure>
          )}

          <div className="border-t border-line pt-4">
            <p className="px-3 pb-2 text-xs font-medium text-ink-soft">
              Account
            </p>
            {user ? (
              <div className="space-y-1">
                <div className="px-3 py-1.5">
                  <p className="text-sm font-semibold text-ink">{user.name}</p>
                  <p className="text-xs text-ink-soft">{user.email}</p>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm text-ink hover:bg-paper"
                >
                  <UserIcon className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  <span>Profile</span>
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm text-ink hover:bg-paper"
                >
                  <Package className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  <span>My orders</span>
                </Link>
                <Link
                  href="/wishlist"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm text-ink hover:bg-paper"
                >
                  <Heart className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  <span>Wishlist</span>
                </Link>
                <Link
                  href="/addresses"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm text-ink hover:bg-paper"
                >
                  <MapPin className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  <span>Addresses</span>
                </Link>
                {user.role === "admin" && (
                  <Link
                    href="/admin/dashboard"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-cobalt hover:bg-cobalt-soft/60"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Admin dashboard</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-bad hover:bg-bad-soft/60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 px-1">
                <Link
                  href="/login"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-line bg-tile px-3 text-sm font-medium text-ink hover:bg-paper"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-ink px-3 text-sm font-medium text-white hover:bg-cobalt"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </Drawer>
    </header>
  );
}
