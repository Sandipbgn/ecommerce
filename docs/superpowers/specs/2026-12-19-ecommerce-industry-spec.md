# E-commerce "industry level" upgrade — Spec

Source of truth for the plan in `docs/superpowers/plans/2026-12-19-ecommerce-industry.md`.
Every agent reads this file before touching code.

## 1. Scope

**In:** TypeScript backend, hardening, refresh-token auth, categories, product images + variants, search/pagination,
cart, orders with line items + stock ledger, coupons, addresses, wishlist, reviews, order lifecycle (cancel/refund/history),
PayPal webhook + refund, full admin tooling for all of these, tests, CI, minimal frontend for all of it.

**Out (deferred, do not build):** shipping rates/carriers/tracking, tax, notifications/email (so also email verification and
password reset — admin resets passwords instead), invoices/PDF, Redis/queues, S3/Cloudinary, Sentry, guest cart, API versioning,
multi-currency, granular permission roles.

**Interpretation to confirm:** "admin has the features to do them all" = admin can manage every module that *is* built
(categories, products/variants/images, inventory, orders/refunds, coupons, reviews, users, payments, audit, reports).
Admin screens for shipping/tax/notifications/invoices are not built because those modules are not built.

**Frontend = minimal:** reuse existing Tailwind + `components/ui` + `react-hot-toast` + `react-icons`. No new UI/chart/state/form
libraries. Plain forms, tables, badges. Loading + error states on every page. Frontend is typecheck/lint/build-gated, no UI test framework.

## 2. Conventions

- Success: `{ "message": string, "data": T, "meta"?: { total, page, limit, pages } }`
- Error: `{ "message": string, "errors"?: [{ "path": string, "message": string }], "stack"?: string }` (stack omitted when `NODE_ENV=production`)
- Status codes: 400 validation, 401 unauthenticated, 403 forbidden/inactive, 404, 409 conflict (stock, duplicate, in use), 429 rate limit.
- Pagination query: `page` (default 1), `limit` (default 10, max 100).
- Money: Postgres `Decimal(10,2)`; computed with Prisma `Decimal` server-side; JSON serialises as **number** (`Prisma.Decimal.prototype.toJSON` patched once in `src/lib/prisma.ts`). Frontend formats via `formatPrice`.
- Auth: `Authorization: Bearer <accessToken>` (15 min). Refresh token = random 48 bytes, stored **sha256-hashed** in `RefreshToken`, sent as
  httpOnly cookie `rt` (`SameSite=Lax`, `Secure` in prod, `Path=/api/auth`, 30 days). Frontend keeps access token **in memory only**.
- All admin mutations write an `AuditLog` row. All stock changes write a `StockMovement` row.
- IDs are uuid strings. Dates ISO strings.
- New route files must keep the existing JSDoc block format (`@route`, `@desc`, `@access`, `@body`) — Swagger is generated from it.

## 3. Data model (Prisma, one migration `*_industry_level`)

Existing: `User`, `Product`, `CartItem`, `Order`, `Payment`. Changes below; everything else is new.

```
enum Role { user admin }
enum OrderStatus { pending paid shipped delivered cancelled refunded }      // + refunded
enum PaymentStatus { pending completed failed refunded }                    // unchanged
enum CouponType { percent fixed }
enum ReviewStatus { visible hidden }
enum StockReason { initial restock adjustment order cancel refund }

User        + phone String?, isActive Boolean @default(true), updatedAt; rels: addresses, reviews, wishlist, refreshTokens
RefreshToken  id, userId→User(cascade), tokenHash @unique, expiresAt, revokedAt?, userAgent?, createdAt  @@index(userId)
Address     id, userId→User(cascade), fullName, phone, line1, line2?, city, state, postalCode, country, isDefault @default(false), createdAt

Category    id, name @unique, slug @unique, parentId?→Category, imageUrl?, isActive @default(true), createdAt
Product     price Float→Decimal(10,2); + slug @unique, sku String? @unique, compareAtPrice Decimal(10,2)?, isActive @default(true),
            categoryId→Category (replaces `category String`), ratingAvg Decimal(3,2) @default(0), ratingCount Int @default(0), updatedAt
            stock Int — used only when product has zero active variants
            keep `imageUrl String?` as denormalised cover = images[0].url
ProductImage   id, productId→Product(cascade), url, position Int @default(0)   @@index(productId)
ProductVariant id, productId→Product(cascade), name, sku String? @unique, price Decimal(10,2)? (null = product price),
               stock Int @default(0), attributes Json @default("{}"), isActive @default(true)   @@index(productId)

CartItem    + variantId String?→ProductVariant ; unique(userId, productId, variantId) enforced by raw-SQL partial indexes in the migration:
            UNIQUE(userId,productId,variantId) WHERE variantId IS NOT NULL ; UNIQUE(userId,productId) WHERE variantId IS NULL

Order       totalPrice Float→Decimal(10,2); + orderNumber Int @default(autoincrement()) @unique, subtotal Decimal, discountTotal Decimal @default(0),
            couponCode String?, shippingAddress Json (snapshot of Address fields), updatedAt;  totalPrice = subtotal - discountTotal
OrderItem   id, orderId→Order(cascade), productId→Product, variantId?, name, variantName?, sku?, imageUrl?, unitPrice Decimal, quantity Int, lineTotal Decimal
OrderStatusEvent id, orderId→Order(cascade), fromStatus OrderStatus?, toStatus OrderStatus, note?, actorId?, createdAt  @@index(orderId)
Payment     amount Float→Decimal(10,2); + paypalOrderId String?, captureId String?   (Task B9 decides from payment.controller what transactionId holds today)

Coupon      id, code @unique (stored UPPERCASE), type CouponType, value Decimal, minSubtotal Decimal?, maxDiscount Decimal?, startsAt?, expiresAt?,
            usageLimit Int?, perUserLimit Int?, usedCount Int @default(0), isActive @default(true), createdAt
CouponRedemption id, couponId→Coupon, userId→User, orderId @unique→Order(cascade), amount Decimal, createdAt

Review      id, productId→Product(cascade), userId→User, rating Int (1..5, CHECK in SQL), title?, body?, status ReviewStatus @default(visible), createdAt, updatedAt
            @@unique([productId,userId])
WishlistItem id, userId→User(cascade), productId→Product(cascade), createdAt  @@unique([userId,productId])
StockMovement id, productId→Product, variantId?, delta Int, reason StockReason, refId String?, note?, actorId?, createdAt  @@index([productId,variantId,createdAt])
AuditLog    id, actorId?, action, entity, entityId, meta Json @default("{}"), createdAt  @@index([entity,entityId]) @@index(createdAt)
WebhookEvent id String @id (PayPal event id), type, createdAt
```

**Data migration (in migration SQL, not seed):** insert one `Category` per distinct old `Product.category` string (slugified), set `categoryId`,
backfill `slug` (name-slug + short id suffix on collision), `price` cast `round(price::numeric,2)`. Old orders get no items (dev data; acceptable).

## 4. Business rules

**Stock.** Single entry point `adjustStock(tx, …)` in `src/services/inventory.ts`: conditional `updateMany … WHERE stock >= -delta` on product or variant;
0 rows → `HttpError(409, "Insufficient stock for <name>")`; always inserts `StockMovement`. If a product has ≥1 active variant, `variantId` is required
everywhere (cart add, order) and `Product.stock` is ignored. `PUT /products/:id` and variant `PUT` reject a `stock` field (400) — use inventory adjust.

**Pricing.** unitPrice = `variant.price ?? product.price`, always re-read at order time (cart never stores price). Inactive product/variant/category in cart → order fails 409 naming the item.

**Order creation (`createOrderFromCart`)** — one `$transaction`: load cart → validate items → snapshot items → coupon redeem (if any) → `Order`+`OrderItem`s +
first `OrderStatusEvent(null→pending)` → `adjustStock(-qty, reason:'order')` per item → delete cart. Any failure rolls everything back.

**Order transitions** (`ORDER_TRANSITIONS` in `src/services/orders.ts`, every transition writes an `OrderStatusEvent`):

| from | to | by |
|---|---|---|
| pending | paid | payment capture / webhook only |
| pending | cancelled | owner (`/orders/:id/cancel`), admin (status endpoint), expiry job → restock (`cancel`), release coupon |
| paid | shipped | admin status endpoint |
| shipped | delivered | admin status endpoint |
| paid / shipped / delivered | refunded | admin refund endpoint only (PayPal refund, optional restock) |
| cancelled, refunded | — | terminal |

Anything else → 409. **Expiry job:** `setInterval` (unref'd) every 15 min cancels `pending` orders older than `PENDING_ORDER_TTL_MINUTES` (default 1440); `// ponytail: in-process timer, move to a queue if multiple instances run`.

**Coupons.** Code case-insensitive. Valid iff active ∧ now ∈ [startsAt, expiresAt] ∧ subtotal ≥ minSubtotal ∧ (usageLimit null ∨ usedCount < usageLimit) ∧
(perUserLimit null ∨ user's redemptions < perUserLimit). Discount: percent → `subtotal*value/100` capped by `maxDiscount`; fixed → `value`; never exceeds subtotal; rounded 2dp half-up.
Redeem inside the order transaction: `updateMany({where:{id, usedCount:{lt: usageLimit}}, data:{usedCount:{increment:1}}})` (when limited) — 0 rows → 409 "Coupon limit reached". Cancelling a pending order deletes its redemption and decrements `usedCount`. Refund keeps it used.

**Reviews.** Allowed only if the user has an `OrderItem` for that product on an order with status ∈ {paid, shipped, delivered}. One per user/product (409). `ratingAvg/ratingCount` recomputed from `visible` reviews in the same transaction on create/update/delete/hide.

**Addresses.** First address is default; setting a default unsets others in one transaction; deleting the default promotes the newest remaining. Order stores a JSON snapshot, so editing/deleting an address never changes past orders.

**Users (admin).** Cannot deactivate or demote yourself; cannot demote/deactivate the last active admin (409). Deactivate or password reset revokes all refresh tokens; login of inactive user → 403. Auth middleware re-checks `isActive` on every request.

**Refresh rotation.** `/auth/refresh` revokes the presented token and issues a new one. Presenting an already-revoked token = theft signal → revoke **all** that user's tokens, 401.

**Category delete** → 409 if it has products or child categories. **Product delete** → soft (`isActive=false`); hidden from storefront, kept for order history.

**PayPal webhook.** `POST /api/webhooks/paypal`, raw body, verified via PayPal `verify-webhook-signature` using `PAYPAL_WEBHOOK_ID`; invalid → 400. Insert `WebhookEvent(id)` first; unique violation → 200 no-op (idempotent). Handles `PAYMENT.CAPTURE.COMPLETED` (→ paid if still pending), `PAYMENT.CAPTURE.DENIED` (payment failed), `PAYMENT.CAPTURE.REFUNDED` (→ refunded if not already). Capture endpoint and webhook share one `markOrderPaid(tx, orderId)` that is a no-op if already paid.

## 5. API contract

Auth column: `—` public, `U` logged in, `A` admin. Paths are under `/api`. Order matters inside route files: static paths before `/:id`.

### Auth & user
| Method | Path | Auth | Body / query | Returns `data` |
|---|---|---|---|---|
| POST | /auth/register | — | `{name, email, password≥8}` | `{user, accessToken}` + cookie |
| POST | /auth/login | — | `{email, password}` | `{user, accessToken}` + cookie |
| POST | /auth/refresh | cookie | — | `{user, accessToken}` + rotated cookie |
| POST | /auth/logout | — | — | `null`, cookie cleared, token revoked |
| POST | /auth/change-password | U | `{currentPassword, newPassword≥8}` | `null`, all refresh tokens revoked |
| GET | /user/me | U | — | `User` |
| PUT | /user/me | U | `{name?, phone?}` | `User` |

`User` = `{id,name,email,role,phone,isActive,createdAt}`. Login/register rate-limited (10 req / 15 min / IP).

### Addresses (U)
`GET /addresses` → `Address[]` · `POST /addresses` `{fullName,phone,line1,line2?,city,state,postalCode,country,isDefault?}` · `PUT /addresses/:id` (partial) · `DELETE /addresses/:id` · `PUT /addresses/:id/default`. Own addresses only (404 otherwise).

### Catalog
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | /categories | — | active only, flat: `{id,name,slug,parentId,imageUrl,productCount}` |
| GET | /products | — | query `page,limit,category(slug, includes descendants),minPrice,maxPrice,search,sortBy(createdAt\|price\|name\|ratingAvg),order,inStock`; active only. Item = Product + `category{id,name,slug}`, `images[]`, `hasVariants` |
| GET | /products/:idOrSlug | — | Product + `category`, `images[]`, `variants[]` (active) |
| POST | /products | A | multipart: `name,description,price,compareAtPrice?,sku?,categoryId,stock,isActive?`, files `images` (≤6, jpeg/png/webp ≤5MB) |
| PUT | /products/:id | A | same fields partial, no `stock` |
| DELETE | /products/:id | A | soft delete |
| POST | /products/:id/images | A | multipart `images` |
| DELETE | /products/:id/images/:imageId | A | also deletes file |
| PUT | /products/:id/images/order | A | `{imageIds: string[]}` (must be a permutation) |
| POST | /products/:id/variants | A | `{name, sku?, price?, stock, attributes?}` (initial stock writes `initial` movement) |
| PUT | /products/:id/variants/:variantId | A | partial, no `stock` |
| DELETE | /products/:id/variants/:variantId | A | soft |
| GET | /admin/categories | A | all incl. inactive |
| POST/PUT/DELETE | /admin/categories[/:id] | A | `{name, slug?, parentId?, imageUrl?, isActive?}`; 409 rules above |
| GET | /admin/products | A | like `/products` but includes inactive; extra filter `isActive` |

### Cart (U)
`GET /cart` → `{items:[{id,productId,variantId,quantity,unitPrice,lineTotal,available,product:{id,name,imageUrl,slug},variant:{id,name}|null}], subtotal, itemCount}` (`available` = false if inactive/out of stock) ·
`POST /cart/add` `{productId, variantId?, quantity=1}` (merges; 400 if variant required but missing; 409 if quantity > stock) · `PUT /cart/update/:id` `{quantity≥1}` · `DELETE /cart/remove/:id` · `DELETE /cart/clear`.

### Coupons
`POST /coupons/validate` (U) `{code}` → `{code,type,value,subtotal,discount,total}` or 400 with reason ·
Admin: `GET /admin/coupons` (+`usedCount`), `POST /admin/coupons`, `PUT /admin/coupons/:id`, `DELETE /admin/coupons/:id` (sets `isActive=false`).

### Orders
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | /orders | U | `{addressId, couponCode?}` → 201 `Order` (with items) |
| GET | /orders/user | U | own, `page,limit,status`; Order + items |
| GET | /orders/:id | U/A | owner or admin; Order + `items`, `payments`, `statusHistory`, `user{name,email}` |
| POST | /orders/:id/cancel | U | owner, pending only |
| GET | /orders | A | `page,limit,status,search(orderNumber\|email),from,to` |
| PUT | /orders/:id/status | A | `{status: cancelled\|shipped\|delivered, note?}` per transition table |
| POST | /admin/orders/:id/refund | A | `{reason?, restock=true}` |
| GET | /admin/orders/export.csv | A | same filters as list, streams CSV |

### Payments
Existing, behaviour preserved: `POST /checkout/payment {orderId}` · `GET /checkout/payment/status?token=` · `POST /checkout/payment/capture {orderId}`.
New: `POST /webhooks/paypal` (raw, public) · `GET /payments/user` (U) · `GET /payments/:id` (A) · `GET /admin/payments` (A, `page,limit,status,from,to`).
**Fix:** `payment-history.routes` currently registers `/:id` before `/user`, so `/payments/user` never reaches its handler.

### Wishlist (U)
`GET /wishlist` → `[{id,productId,createdAt,product}]` · `POST /wishlist {productId}` (idempotent) · `DELETE /wishlist/:productId`.

### Reviews
`GET /products/:id/reviews` (—, visible only, paginated, includes `user{name}`) · `POST /products/:id/reviews` (U) `{rating 1-5,title?,body?}` ·
`PUT /reviews/:id` (U own) · `DELETE /reviews/:id` (U own) · `GET /admin/reviews` (A, `status,productId,page`) · `PUT /admin/reviews/:id/status` (A) `{status}` · `DELETE /admin/reviews/:id` (A).

### Admin ops
- `GET /admin/inventory` `?search,lowStock(≤ threshold 5),page` → rows `{productId,variantId,name,variantName,sku,stock}` · `POST /admin/inventory/adjust` `{productId,variantId?,delta≠0,reason:'restock'|'adjustment',note?}` · `GET /admin/inventory/movements` `?productId,variantId,page`
- `GET /admin/users` `?search,role,isActive,page` · `GET /admin/users/:id` (+`orderCount`,`totalSpent`) · `PUT /admin/users/:id` `{role?,isActive?}` · `POST /admin/users/:id/reset-password` `{newPassword≥8}`
- `GET /admin/audit-logs` `?actorId,entity,action,page`
- `GET /admin/dashboard` → existing keys **plus** `revenueByDay:[{date,revenue,orders}]` (last 30 days, completed payments), `topSellingProducts:[{productId,name,unitsSold,revenue}]` (top 5 from OrderItem), `ordersToday`, `newUsers30d`
- `GET /health` (not under /api) → `{status:"ok", db:"up"|"down"}`, 503 if DB down

Old routes removed: `/user/register`, `/user/login`, `GET /user` (list) → replaced by `/auth/*` and `/admin/users`.

## 6. Backend layout (`backend/src`)

```
app.ts server.ts
config/env.ts                 zod-validated env, exported `env`
lib/ prisma.ts http-error.ts jwt.ts paypal.ts logger.ts(pino) pagination.ts audit.ts money.ts
middleware/ auth.ts error.ts upload.ts validate.ts rate-limit.ts request-id.ts
routes/*.routes.ts            one per module + index.ts (mounts everything)
controllers/*.controller.ts   thin: parse → service → respond
services/ inventory.ts pricing.ts coupons.ts orders.ts payments.ts reviews.ts auth.ts
schemas/*.schema.ts           zod
swagger/ …                    existing parsers, ported
types/express.d.ts            req.user, req.valid
tests/ helpers.ts setup.ts *.test.ts
prisma/ schema.prisma migrations seed.ts
```

`validate({body?, query?, params?})` parses with zod and stores results in `req.valid` (Express 5 `req.query` is read-only). Controllers read `req.valid`.
Env vars: `NODE_ENV PORT DATABASE_URL JWT_SECRET(≥32 chars in prod) ACCESS_TOKEN_TTL=15m REFRESH_TOKEN_TTL_DAYS=30 FRONTEND_URL PAYPAL_CLIENT_ID PAYPAL_CLIENT_SECRET PAYPAL_WEBHOOK_ID PENDING_ORDER_TTL_MINUTES=1440 LOG_LEVEL=info`.

## 7. Frontend routes (Next app router, `frontend/src/app`)

Storefront: `/` · `/products` (search, category select, price min/max, sort, in-stock, pagination) · `/products/[id]` (gallery, variant select, rating, reviews + form, wishlist toggle, add to cart) ·
`/cart` (coupon box) · `/checkout` (address select/new, order summary) · `/payment/*` (existing) · `/login` `/register`
Account: `/orders` · `/orders/[id]` (items, status timeline, cancel, pay) · `/profile` (details + change password) · `/addresses` · `/wishlist`
Admin (`/admin/*`, existing layout nav extended): `dashboard` · `categories` · `products` (+`new`, `edit/[id]` with images + variants tabs) · `inventory` · `orders` (+`[id]` with status buttons, refund) ·
`coupons` · `reviews` · `users` (+detail modal) · `payments` · `audit-logs`

Shared minimal UI added to `components/ui`: `Table`, `Modal`, `ConfirmDialog`, `Pagination`, `Select`, `Badge`, `Spinner`, `EmptyState`, `StarRating`.
Helpers: `lib/api-error.ts getErrorMessage(e)`, `lib/money.ts formatPrice(n)`, `lib/axios.ts` (in-memory token, `withCredentials`, single-flight refresh on 401 then retry once).
Types: one file per domain in `src/types/` (`user, product, category, cart, order, payment, coupon, review, address, admin`); delete duplicate definitions in `types/index.ts`, `order.ts`, `dashboard.ts`.

## 8. Known problems found in the current code (all addressed by the plan)

1. PayPal sandbox client id/secret are committed in `backend/.env.example` and `docker-compose.yml` → replace with placeholders; **rotate those credentials** (they remain in git history).
2. `bcrypt` and `bcryptjs` both installed → keep `bcryptjs` only.
3. `/api/payments/user` unreachable (route order).
4. Prices stored as Float; orders have no line items; top-selling products hard-coded `[]`.
5. Stock check happens after order row creation and without row-level guarantee → oversell race.
6. No validation, no rate limit, `cors()` open, no helmet, JWT 30 days in localStorage, stack traces depend on status code quirk (`200 → 500`).
7. Request logger prints `req.user` before auth ran (always empty).
8. Uploaded seed images committed under `backend/storage/uploads` (kept; runtime uploads are gitignored — verify).
