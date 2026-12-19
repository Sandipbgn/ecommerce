"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { Heart, LogOut, MapPin, Package, User as UserIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

interface AccountNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  match: (pathname: string) => boolean;
}

const ACCOUNT_NAV_ITEMS: AccountNavItem[] = [
  {
    href: "/orders",
    label: "Orders",
    icon: Package,
    match: (p) => p === "/orders" || p.startsWith("/orders/"),
  },
  {
    href: "/addresses",
    label: "Addresses",
    icon: MapPin,
    match: (p) => p === "/addresses",
  },
  {
    href: "/wishlist",
    label: "Wishlist",
    icon: Heart,
    match: (p) => p === "/wishlist",
  },
  {
    href: "/profile",
    label: "Profile",
    icon: UserIcon,
    match: (p) => p === "/profile",
  },
];

export interface AccountShellProps {
  children: React.ReactNode;
}

/**
 * Shared storefront account container providing responsive section navigation
 * (horizontal pill rail on mobile/tablet, sticky sidebar on desktop).
 */
export default function AccountShell({ children }: AccountShellProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleSignOut = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Mobile / tablet horizontal account navigation */}
      <nav
        aria-label="Account sections"
        className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar lg:hidden"
      >
        {ACCOUNT_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap motion-safe:transition-colors",
                active
                  ? "border-cobalt/25 bg-cobalt-soft font-semibold text-cobalt"
                  : "border-line bg-tile text-ink-soft hover:bg-paper hover:text-ink"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* Desktop account sidebar */}
        <aside className="hidden lg:block lg:sticky lg:top-28">
          <div className="rounded-2xl border border-line bg-tile p-2">
            {user && (
              <div className="mb-1.5 border-b border-line px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-ink">
                  {user.name}
                </p>
                <p className="truncate text-xs text-ink-soft">{user.email}</p>
              </div>
            )}

            <nav aria-label="Account sections" className="space-y-1">
              {ACCOUNT_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium motion-safe:transition-colors",
                      active
                        ? "bg-cobalt-soft font-semibold text-cobalt"
                        : "text-ink-soft hover:bg-paper hover:text-ink"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-1.5 border-t border-line pt-1.5">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-bad hover:bg-bad-soft/60 motion-safe:transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main page content */}
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
