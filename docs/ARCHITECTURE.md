# Architecture Overview

## 1. System & Modules

- **Backend (`backend/src`)**: Layered Express 5 + TypeScript + Prisma + PostgreSQL service (`routes → controllers → services → Prisma`). Requests pass through `request-id`, `pino-http`, `helmet`, `cors` (`FRONTEND_URL`), `cookie-parser`, and Zod `validate()` middleware (parsed inputs live on `req.valid`). Errors map via `HttpError` to `{ message, errors?, stack? }`.
  - **Core modules**: Auth & Sessions, Users & Addresses, Catalog (Categories, Products, Images, Variants), Cart & Pricing, Coupons, Orders & Expiry Job, Inventory Ledger, Payments & PayPal Webhook, Wishlist, Reviews, and Admin Ops (`inventory`, `users`, `audit-logs`, `dashboard`, CSV export).
  - **Observability & Docs**: `GET /health` checks DB connectivity (`SELECT 1`); Swagger UI is generated from route JSDoc blocks at `/api-docs`.
- **Frontend (`frontend/src`)**: Next.js 15 App Router client pages using Tailwind CSS 4, shared UI primitives (`components/ui`), and typed domain services (`services/*.service.ts`) over a single Axios instance (`withCredentials: true`).

## 2. Order State Machine

Every transition is validated against `ORDER_TRANSITIONS` (`services/orders.ts`) and appends an `OrderStatusEvent` row inside the same DB transaction (`cancelled` and `refunded` are terminal; invalid transitions return `409`).

| From | To | Trigger / Actor | Side Effects |
| --- | --- | --- | --- |
| `—` | `pending` | Customer `POST /orders` | Re-prices cart, redeems coupon, decrements stock (`order`), clears cart |
| `pending` | `paid` | PayPal capture or `PAYMENT.CAPTURE.COMPLETED` webhook | Idempotent `markOrderPaid(tx, orderId)`; marks payment `completed` |
| `pending` | `cancelled` | Owner `/orders/:id/cancel`, Admin status, or 15m expiry timer (`PENDING_ORDER_TTL_MINUTES`) | Restocks items (`cancel`), deletes `CouponRedemption` & decrements `usedCount` |
| `paid` | `shipped` | Admin `PUT /orders/:id/status` | Records status event |
| `shipped` | `delivered` | Admin `PUT /orders/:id/status` | Records status event |
| `paid` / `shipped` / `delivered` | `refunded` | Admin `POST /admin/orders/:id/refund` or `PAYMENT.CAPTURE.REFUNDED` webhook | PayPal refund, optional restock (`refund`); coupon remains redeemed |

## 3. Stock & Pricing Rules

- **Atomic inventory (`services/inventory.ts`)**: All stock mutations go through `adjustStock(tx, ...)`, which executes a conditional `updateMany ... WHERE stock >= -delta` and writes a `StockMovement` row in the same transaction. Zero updated rows throws `HttpError(409, "Insufficient stock for ...")`.
- **Variants & edits**: Products with ≥ 1 active `ProductVariant` require `variantId` on cart/order operations (`Product.stock` is ignored). Product/variant `PUT` endpoints reject `stock` (`400`); adjustments must go through `/admin/inventory/adjust`.
- **Server-side pricing**: Cart never stores prices. Checkout recomputes `unitPrice = variant.price ?? product.price` from Postgres (`Decimal(10,2)`) and rejects inactive products/variants/categories with `409`.

## 4. Auth & Session Flow

1. **Tokens**: Login/register returns a short-lived JWT access token (`ACCESS_TOKEN_TTL=15m`) and sets a 48-byte opaque refresh token (`REFRESH_TOKEN_TTL_DAYS=30`) as an `httpOnly` cookie (`rt`, `SameSite=Lax`, `Secure` in prod, `Path=/api/auth`). Only the `sha256` hash is stored in `RefreshToken`.
2. **In-memory client state**: Frontend stores the access token in memory only (no `localStorage`), restores sessions on load via `POST /auth/refresh`, and uses single-flight Axios 401 refresh + one retry.
3. **Rotation & revocation**: `POST /auth/refresh` revokes the presented token and issues a new pair; presenting an already-revoked token revokes **all** refresh tokens for that user (`401`). `auth` middleware re-checks `user.isActive` on every request (`403` if deactivated); password change/reset revokes all sessions.
