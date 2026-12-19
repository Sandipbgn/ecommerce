"use client";

import React, { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import clsx from "clsx";
import {
  ChevronDown,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  Star,
  Store,
  Tags,
  TicketPercent,
  User as UserIcon,
  Users,
  Warehouse,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import Spinner from "@/components/ui/Spinner";
import Drawer from "@/components/ui/Drawer";
import Breadcrumbs, { BreadcrumbItem } from "@/components/ui/Breadcrumbs";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "Sell",
    items: [
      { name: "Orders", href: "/admin/orders", icon: ShoppingBag },
      { name: "Products", href: "/admin/products", icon: Package },
      { name: "Categories", href: "/admin/categories", icon: Tags },
      { name: "Inventory", href: "/admin/inventory", icon: Warehouse },
      { name: "Coupons", href: "/admin/coupons", icon: TicketPercent },
    ],
  },
  {
    label: "Community",
    items: [
      { name: "Reviews", href: "/admin/reviews", icon: Star },
      { name: "Users", href: "/admin/users", icon: Users },
    ],
  },
  {
    label: "Finance",
    items: [
      { name: "Payments", href: "/admin/payments", icon: CreditCard },
    ],
  },
  {
    label: "System",
    items: [
      { name: "Audit log", href: "/admin/audit-logs", icon: ClipboardList },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

function buildAdminBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const activeNav = ALL_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  if (!activeNav) {
    return [{ label: "Admin", href: "/admin/dashboard" }, { label: "Page" }];
  }

  if (pathname === activeNav.href) {
    return [
      { label: "Admin", href: "/admin/dashboard" },
      { label: activeNav.name },
    ];
  }

  let subLabel = "Details";
  if (pathname.startsWith("/admin/products/new")) {
    subLabel = "New product";
  } else if (pathname.startsWith("/admin/products/edit")) {
    subLabel = "Edit product";
  } else if (pathname.startsWith("/admin/orders/")) {
    subLabel = "Order details";
  }

  return [
    { label: "Admin", href: "/admin/dashboard" },
    { label: activeNav.name, href: activeNav.href },
    { label: subLabel },
  ];
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading: authLoading, logout } = useAuth();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== "admin")) {
      toast.error("You don't have access to the admin area");
      router.push("/");
    }
  }, [user, authLoading, router]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  const breadcrumbs = buildAdminBreadcrumbs(pathname);
  const currentTitle = breadcrumbs[breadcrumbs.length - 1]?.label ?? "Admin";

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label="Admin navigation" className="space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {!collapsed && (
            <p className="mb-1.5 px-3 text-xs font-medium text-white/45">
              {group.label}
            </p>
          )}
          <div className="space-y-1">
            {group.items.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.name : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                  className={clsx(
                    "relative flex min-h-[40px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium motion-safe:transition-colors",
                    collapsed && "justify-center px-0",
                    isActive
                      ? "bg-white/10 text-white"
                      : "text-white/70 hover:bg-white/5 hover:text-white"
                  )}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-cobalt"
                    />
                  )}
                  <Icon
                    className={clsx(
                      "h-[18px] w-[18px] shrink-0",
                      isActive ? "text-white" : "text-white/70"
                    )}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.name}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full min-w-0 bg-paper">
      {/* Desktop / Tablet Sidebar: 72px icon rail on md (<1024px), 248px on lg (>=1024px) */}
      <aside
        className={clsx(
          "hidden md:flex md:sticky md:top-0 md:h-screen shrink-0 flex-col bg-ink text-white border-r border-ink motion-safe:transition-[width] motion-safe:duration-200",
          desktopCollapsed ? "md:w-[72px]" : "md:w-[72px] lg:w-[248px]"
        )}
      >
        <div
          className={clsx(
            "flex h-16 items-center border-b border-white/10 px-4",
            desktopCollapsed
              ? "justify-center"
              : "justify-center lg:justify-between"
          )}
        >
          <Link
            href="/admin/dashboard"
            className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cobalt text-sm font-bold text-white">
              E
            </span>
            {!desktopCollapsed && (
              <span className="hidden lg:inline">E-Shop Admin</span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setDesktopCollapsed((prev) => !prev)}
            aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={clsx(
              "hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt",
              desktopCollapsed && "lg:hidden"
            )}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className={clsx(
            "justify-center pt-3",
            desktopCollapsed ? "flex" : "flex lg:hidden"
          )}
        >
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
          {desktopCollapsed && (
            <button
              type="button"
              onClick={() => setDesktopCollapsed(false)}
              aria-label="Expand sidebar"
              className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          {/* Below lg (<1024px) collapses to icons; on lg+ respects desktopCollapsed */}
          <div className={clsx(desktopCollapsed ? "block" : "block lg:hidden")}>
            {renderNavLinks(true)}
          </div>
          {!desktopCollapsed && (
            <div className="hidden lg:block">{renderNavLinks(false)}</div>
          )}
        </div>

        <div className="border-t border-white/10 p-3">
          <Link
            href="/"
            title="Storefront"
            className={clsx(
              "flex min-h-[40px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white motion-safe:transition-colors",
              desktopCollapsed ? "justify-center px-0" : "justify-center lg:justify-start"
            )}
          >
            <Store className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {!desktopCollapsed && (
              <span className="hidden lg:inline">View storefront</span>
            )}
          </Link>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <Drawer
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="E-Shop Admin"
        side="left"
        size="sm"
        dark
        footer={
          <Link
            href="/"
            onClick={() => setMobileNavOpen(false)}
            className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white"
          >
            <Store className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>View storefront</span>
          </Link>
        }
      >
        {renderNavLinks(false, () => setMobileNavOpen(false))}
      </Drawer>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-tile px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-paper md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              <MenuIcon className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <div className="hidden sm:block">
                <Breadcrumbs items={breadcrumbs} />
              </div>
              <p className="truncate font-display text-base font-semibold text-ink sm:hidden">
                {currentTitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/"
              className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-tile px-3 text-xs font-medium text-ink-soft hover:bg-paper hover:text-ink motion-safe:transition-colors"
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Storefront</span>
            </Link>

            <Menu as="div" className="relative">
              <MenuButton className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-ink hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-cobalt-soft text-xs font-semibold text-cobalt">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[140px] truncate">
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
                className="z-50 w-52 rounded-2xl border border-line bg-tile p-1.5 shadow-xl focus:outline-none motion-safe:transition motion-safe:duration-150 data-[closed]:opacity-0 data-[closed]:scale-[0.98]"
              >
                <div className="mb-1 border-b border-line px-3 py-2">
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
                    <ShoppingBag
                      className="h-4 w-4 text-ink-soft"
                      aria-hidden="true"
                    />
                    <span>Customer orders</span>
                  </Link>
                </MenuItem>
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
          </div>
        </header>

        {/* Main Content */}
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full min-w-0 max-w-[1400px] p-4 sm:p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
