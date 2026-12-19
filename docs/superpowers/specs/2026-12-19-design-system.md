# Storefront + Admin design system

Subject: a general-purpose online shop (electronics, fashion accessories, home, beauty, sport). Shoppers want to find, compare and buy quickly on a phone or laptop. Staff want dense, fast tables. Product photos are mostly studio shots on white/neutral backgrounds, so the UI stays quiet and lets photos lead.

**Memorable moment (spend boldness only here):** the home page opens on a category mosaic of large product-photo tiles with oversized display type, not a banner. Everything else is calm and disciplined.

## Tokens (Tailwind v4 `@theme` in `src/app/globals.css`)

| Token | Hex | Use |
|---|---|---|
| `ink` | `#0E1A2B` | text, admin sidebar, primary buttons on light |
| `ink-soft` | `#4A5667` | secondary text |
| `paper` | `#F3F5F8` | page background (cool grey, not cream) |
| `tile` | `#FFFFFF` | product image tiles, panels, inputs |
| `line` | `#DDE2EA` | borders, dividers |
| `cobalt` | `#2447E0` | single brand accent: links, focus ring, selected states, primary CTA hover |
| `cobalt-soft` | `#E6EBFC` | selected chip background, info badges |
| `deal` | `#E8590C` | discounts, compare-at price, low stock — never decoration |
| `ok` | `#12805C` / soft `#DDF3EA` | paid, delivered, visible, in stock |
| `warn` | `#B7791F` / soft `#FBF0D5` | pending, low stock |
| `bad` | `#C2321F` / soft `#FBE3DF` | cancelled, failed, errors, destructive |

Dark mode: not in scope. Contrast: text on `paper`/`tile` ≥ 4.5:1 (ink and ink-soft pass), `cobalt` on white passes AA for text.

## Type

- Display: **Bricolage Grotesque** (variable, `@fontsource-variable/bricolage-grotesque`), weights 600–800, tight tracking (-0.02em) for headings ≥ 24px. Used for h1–h3, prices on product detail, category tile names, dashboard numbers.
- Body/UI: **Public Sans** (variable, `@fontsource-variable/public-sans`), 400/500/600.
- Scale (rem): 0.75 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.5 / 4 (home tile numerals only). Body 16px (14px in admin tables). Line-height 1.5 body, 1.15 display. Max line length 68ch for prose (descriptions, reviews).
- Fonts are bundled via `@fontsource-variable/*` imports in `layout.tsx` (Docker has no Google Fonts access). Remove the `NEXT_FONT_GOOGLE_MOCKED` reliance.
- Sentence case everywhere. No ALL-CAPS labels, no tracked-out eyebrows, no "→" suffixes, no middle-dot meta strings.

## Shape, depth, motion

- Radius: tiles and panels `rounded-2xl` (16px); inputs/buttons `rounded-xl` (12px); chips/badges `rounded-full`; tables square-edged inside a `rounded-2xl` bordered wrapper. Different roles, different radii — not one radius for everything.
- Depth: product tiles and panels use a 1px `line` border, **no shadows** except menus/modals (`shadow-xl` + backdrop).
- Motion: only in response to action — drawer/menu/modal open (150–200ms), button press, toast, image swap in gallery (fade 120ms), add-to-cart button confirms ("Added" for 1.5s). Skeleton shimmer for loading. No entrance animations on sections or card hover lifts. Everything wrapped in `motion-safe:`; `prefers-reduced-motion` removes shimmer movement.
- Focus: visible 2px `cobalt` ring with 2px offset on every interactive element (`focus-visible:`); never `outline-none` without replacement.
- Hit targets ≥ 40px on touch.

## Libraries (already installed, use them; add nothing else)

`lucide-react` (all icons; replace `react-icons`), `@headlessui/react` (Dialog, Listbox/Select, Menu, Disclosure, Tab, Transition for accessible overlays), `recharts` (admin dashboard charts only), `clsx` (class merging), `react-hot-toast` (keep; styled to tokens: ink background, white text, 12px radius), `next/image`.

## Components (in `src/components/ui`, restyle existing + add)

Existing API-compatible, restyled: `Button` (variants `primary` ink fill, `accent` cobalt fill, `secondary` outlined, `ghost`, `danger`; sizes sm/md/lg; `loading` prop with spinner; `asChild`-free, accepts `href` via separate `LinkButton`), `Input` (label, hint, error, left icon), `Select` (Headless Listbox), `Modal` (Headless Dialog; on mobile becomes bottom sheet), `ConfirmDialog`, `Table` (sticky header, row hover `paper`, compact density option), `Pagination` (prev/next + page numbers, shows "Showing 11–20 of 134"), `Badge` (status → color map in one place: `StatusBadge` for order/payment/review status), `Spinner`, `EmptyState` (icon, title, one-line direction, optional action), `StarRating`.
New: `Skeleton` (+ `ProductCardSkeleton`, `TableSkeleton`), `PriceTag` (price, optional compare-at struck through in `ink-soft`, "-NN%" in `deal`), `QuantityStepper`, `Tabs`, `PageHeader` (title, description, actions slot), `Toolbar` (filters row for admin), `StatCard`, `Drawer` (mobile nav / filters, Headless Dialog), `Breadcrumbs`, `FormField`, `Toggle` (Headless Switch), `ImageTile` (1:1 tile, `object-contain`, `tile` background, 24px padding, fallback icon).

## Storefront layout

```
Header (sticky, white, 1px line bottom)
 [wordmark]  [ search ......................... ]   [heart] [account] [cart (n)]
 [All] [Electronics] [Fashion] ... category rail (horizontal scroll, active = ink underline)
Mobile: wordmark | search icon | cart ; hamburger opens Drawer with categories + account links
```

- **Home:** (1) category mosaic: 6 large tiles in an asymmetric 12-col grid (first tile spans 2 rows), each = product photo from that category on `tile`, category name in Bricolage 2.5rem bottom-left, product count small; (2) "Top rated" row of 4 ProductCards; (3) "New arrivals" grid of 8; (4) slim trust row only with facts that exist (secure PayPal checkout, 30-day price history not claimed) — keep to one honest line or omit. No hero banner, no carousel.
- **Product list:** left filter column (≥1024px) / Drawer (mobile): category tree, price range inputs, in-stock toggle, sort Select in the results header; active filters as removable chips above the grid; grid 2/3/4 columns; skeleton cards while loading; empty state with "Clear filters".
- **ProductCard:** `ImageTile` 1:1, name (2 lines, clamp), `StarRating` + count, `PriceTag`, heart button top-right of tile (appears always on touch, on hover/focus on desktop), "Add to cart" full-width small button below price for products without variants, "Choose options" link for variant products; "Only N left" in `deal` when stock ≤ 5; "Sold out" overlay chip.
- **Product detail:** 2 columns: gallery (vertical thumbs left on desktop, horizontal under main on mobile; main image click opens Modal zoom) | sticky buy box: breadcrumbs above, name (display), rating link scrolls to reviews, `PriceTag` large, variant chips (selected = cobalt border + `cobalt-soft`, sold-out chips struck/disabled), `QuantityStepper`, primary "Add to cart", secondary heart "Save", stock line. Below: Tabs "Details" / "Reviews (n)"; reviews with rating histogram bars, review form for eligible users.
- **Cart:** two columns, line items (tile thumb, name, variant, stepper, remove, line total) | sticky summary panel (subtotal, coupon field with applied-chip, discount, total, "Checkout"). Unavailable lines have a `bad-soft` strip with explanation.
- **Checkout:** stepper (this content IS a sequence): 1 Address → 2 Review → 3 Pay (existing PayPal page). Address step: saved address radio cards + "Add a new address" inline form; Review step: items, address, totals; summary panel stays visible.
- **Orders:** list rows with order number, date, item thumbnails (up to 3 + "+n"), `StatusBadge`, total; detail has a vertical status timeline from `statusHistory`.
- **Auth pages:** centered 420px panel on `paper`, wordmark above, inline field errors, "Show password" toggle; demo-account hint box on login (john@example.com / password123) only when `NODE_ENV !== 'production'` … keep it as a small text under the form regardless since this is a demo repo.
- **Footer:** simple 3-column links (Shop categories, Account, API docs link omitted), no newsletter form (not implemented).

## Admin layout

```
Sidebar (ink bg, 248px, collapsible to icons < 1024px)   | Top bar: breadcrumb / page title, user menu
 Overview: Dashboard                                      | Content max-w 1400, padding 24
 Sell: Orders, Products, Categories, Inventory, Coupons   | PageHeader (title, count, primary action)
 Community: Reviews, Users                                | Toolbar (search, filters)
 Finance: Payments                                        | Table (compact) + Pagination
 System: Audit log                                        |
```

- Active nav item: `cobalt` 3px left bar + white text on `ink` lighter tint. Icons lucide, 18px.
- Tables: 14px, sticky header, status via `StatusBadge`, row actions in a kebab `Menu` (Headless) — destructive items in `bad` text with `ConfirmDialog`. Bulk selection not required.
- Edit forms open in `Modal` (≤ 5 fields) or full page with `Tabs` (product edit). Unsaved-change warning not required.
- **Dashboard:** row of 4 `StatCard`s (total sales, orders today, new users 30d, products) each with a delta-free single number (display font); revenue area chart (recharts `AreaChart`, cobalt stroke 2px, fill `cobalt-soft`, no gridline clutter, tooltip with date + revenue + orders); orders-by-status as horizontal bars with `StatusBadge` colors; top products as a ranked list with thumbnail, units, revenue; low-stock list with direct "Adjust" links; recent orders mini-table.
- Order detail: header (number, status badge, actions: next-status buttons + Refund), two-column body: items + timeline | customer, address snapshot, payment, totals.

## Copy rules

Plain active verbs, same verb through a flow ("Add to cart" → toast "Added to cart"; "Save changes" → "Changes saved"; "Cancel order" → "Order cancelled"). Errors say what happened and what to do ("Only 3 left in stock. Lower the quantity or remove the item."). Empty states give a next step. Never "Oops", never apologise, no exclamation marks.

## Quality floor

Responsive from 360px; keyboard-operable everything (Headless handles overlays); every image has `alt` (product name); `aria-label` on icon-only buttons; form fields have associated `<label>`s; status is never colour-only (badge has text); skeletons keep layout stable (no layout shift); `next/image` with `sizes`.
