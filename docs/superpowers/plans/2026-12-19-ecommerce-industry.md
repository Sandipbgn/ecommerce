# E-commerce Industry-Level Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Execution method chosen by user:** delegate each task to Antigravity (`agy`) per the Delegation Protocol below; Claude verifies every gate itself.

**Goal:** Convert the backend to TypeScript, harden it, add the missing commerce modules (catalog, variants, orders with line items, stock ledger, coupons, addresses, wishlist, reviews, refunds, webhook) with full admin tooling, and build a minimal frontend for all of it.

**Architecture:** Layered Express 5 app (`routes → controllers → services → Prisma`) in `backend/src`, zod validation at the edge, all stock/payment/order state changes in single DB transactions through three services (`inventory`, `orders`, `payments`). Frontend stays Next.js 15 + Tailwind, typed per-domain service modules over one axios client with in-memory access token + cookie refresh.

**Tech Stack:** Node 20, TypeScript 5, Express 5, Prisma 6 (Postgres), zod, pino, helmet, express-rate-limit, vitest + supertest (backend tests), Next 15 / React 19 / Tailwind 4 (frontend).

**Spec:** `docs/superpowers/specs/2026-12-19-ecommerce-industry-spec.md` — **every task's requirements include the whole spec** (data model §3, rules §4, API contract §5, layout §6, frontend §7). Task text below only adds what the spec does not say.

## Global Constraints

- Response/error envelopes, pagination, Decimal→number JSON: spec §2. Do not invent other shapes.
- New dependencies allowed (backend): `typescript tsx vitest supertest @types/* zod pino pino-http helmet express-rate-limit cookie-parser`. Frontend: **none**. Remove `bcrypt`, `express-async-handler`, `express-list-endpoints`, `swagger-autogen` (and `swagger-jsdoc` if unused after the port) from backend.
- Backend scripts (exact names): `dev` (`tsx watch src/server.ts`), `build` (`tsc -p tsconfig.build.json`), `start` (`node dist/server.js`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `seed`, `prisma:migrate`.
- Test DB: `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:54321/ecommerce_test?schema=public` (the project compose `postgres_db` service (`docker compose up -d postgres`), default host port 54321 which may change: always read it from the env var, never hardcode a port; DBs `ecommerce` and `ecommerce_test` exist). Tests never touch the dev DB. Parallel agents must use different DB names (`ecommerce_test_<task>`).
- Gates (must pass, run by Claude, not trusted from agy):
  - Backend: `cd backend && npm run typecheck && npm test && npm run build`
  - Frontend: `cd frontend && npx tsc --noEmit && npm run lint && npm run build`
- `strict: true`, no `any` except at 3rd-party boundaries with a one-line comment. No `ts-ignore`.
- Never edit a test to make it pass; if a test is wrong, say so in the report.
- Never read or write `.env`, `.env.*` (except `.env.example`), or commit secrets.
- **Git:** no commit/push/PR without the user's explicit OK each time (user rule). Every "Checkpoint" step = Claude asks the user, then commits.
- Seed credentials stay: `admin@example.com / password123`, `john@example.com / password123`.

## Review Focus

Likely failure modes the spec implies; each has a pinned test in the owning task.

1. Two simultaneous orders for the last unit → exactly one succeeds, stock = 0, never negative (B7).
2. Coupon with `usageLimit=1` redeemed by two simultaneous orders, expired coupon, per-user limit, cancel releases it (B8).
3. Duplicate PayPal webhook delivery / capture endpoint + webhook both firing → order paid once, no double status event, refund not repeated (B9).
4. Refresh token replay after rotation revokes the whole session family; inactive user's old access token stops working immediately (B5).
5. Item in cart whose product/variant/category was deactivated or re-priced before checkout → order refused (409) or re-priced, never silently wrong; category with products can't be deleted (B6, B7).

## Delegation Protocol (applies to every task)

For each task Claude does, in order:
1. **Brief:** `agy-delegate [--dir <repo root>] [-m <model>|--tier <tier>] [--yolo] "<brief>"`. Brief template (fill from the task):
   > Repo `/Users/sbgn/Developer/project/ecommerce`. Read `docs/superpowers/specs/2026-12-19-ecommerce-industry-spec.md` fully and Task `<id>` in `docs/superpowers/plans/2026-12-19-ecommerce-industry.md`. Implement only that task. Touch only the files listed. Do not edit tests to pass them; do not stub/mock to force green; do not modify installed packages. Write the failing tests first, run them, then implement. Finish with the gate command and report: files changed, gate output tail, anything in the spec you found wrong or ambiguous.
2. **Model choice:** logic/concurrency-heavy tasks (B4, B5, B7, B8, B9, B11) → `-m claude-sonnet-4-6` (fallback order: `claude-opus-4-6-thinking`, then `gpt-oss-120b-medium`, then Gemini `-m gemini-4-hydrogen-high`). Mechanical/bulk tasks (B2, B3, B6, B10, B12, all F*) → `-m gemini-4-hydrogen-high` (fallback `flash`, then the Claude models). Take over directly only after all `agy` models are exhausted.
3. **Permissions:** tasks run commands (`npm install`, tests, prisma) so they need `--yolo`. If my own permission layer blocks passing it, **stop and ask the user**; do not work around it.
4. **Verify:** Claude runs the gate itself from a clean shell, reads `git diff --stat`, confirms the Review-Focus tests named in the task exist and are not skipped (`grep -n "it.skip\|it.todo\|describe.skip"`), spot-reads the riskiest file of the task. Failures go back to agy as a new brief with the failing output; two failed rounds → switch model per the fallback order.
5. **Checkpoint:** ask the user for permission to commit; commit message conventional, no Claude/session attribution lines.
6. Never state a fixed wait time; use the completion notification or check job status.

**Parallel waves** (agents in the same wave never edit the same file; B4 pre-creates all route/controller/service stubs so each wave-2 agent edits only its own files):

| Wave | Tasks (parallel) | Needs |
|---|---|---|
| 1 | B1 → B2 → B3 → B4 (serial) ‖ F1 | spec only for F1 |
| 2 | B5 ‖ B6 ‖ B10 ‖ F2 ‖ F4a | B4 done |
| 3 | B7 → B8 → B9 (serial) ‖ F3 ‖ F5 | B5, B6 done |
| 4 | B11 ‖ F4b ‖ F6 | B7–B10 done |
| 5 | B12 → I1 | all |

---

## Phase A — Backend foundation

### Task B1: Test harness + characterization tests (still JavaScript)

**Files:** Create `backend/app.js` (exports `app` without listening), `backend/vitest.config.mjs`, `backend/tests/setup.js`, `backend/tests/helpers.js`, `backend/tests/characterization.test.js`. Modify `backend/index.js` (imports `app`, calls `listen`), `backend/package.json` (`test` script, dev deps `vitest supertest`).

**Interfaces — Produces:** `helpers.js`: `resetDb(): Promise<void>` (TRUNCATE all tables CASCADE), `createUser({role?}): Promise<{user, token}>`, `createProduct(overrides?): Promise<Product>`, global setup runs `prisma migrate reset --force --skip-seed --skip-generate` against `TEST_DATABASE_URL` (verify it creates the DB when missing).

- [ ] **Step 1:** Split `index.js` → `app.js` + `index.js`; behaviour unchanged. Run the server once manually to confirm it still boots.
- [ ] **Step 2:** Write tests capturing *current* behaviour, `vi.mock('../utils/paypal')` for PayPal. Tests: `register then login returns token`, `GET /api/user/me needs bearer token (401 without)`, `non-admin gets 403 on GET /api/orders`, `GET /api/products paginates with meta`, `cart add → update → remove`, `POST /api/orders from cart creates order, decrements stock, clears cart`, `order with qty > stock is rejected and stock unchanged`, `payment initiate returns approval url (mocked)`, `payment capture marks order paid (mocked)`.
- [ ] **Step 3:** Run `cd backend && npm test` → all PASS on the untouched JS logic. Any test that cannot pass because of a pre-existing bug is written as `it.fails(...)` with a comment naming the bug.
- [ ] **Step 4: Checkpoint** (commit with user OK).

### Task B2: TypeScript port, behaviour-preserving

**Files:** Create `backend/tsconfig.json`, `backend/tsconfig.build.json`, everything under `backend/src/` per spec §6 **except** the not-yet-needed items (no env/zod/pino yet). Move `controllers/ routes/ middleware/ utils/` into `src/` as `.ts` (`utils/prisma.ts → lib/prisma.ts`, `utils/jwt.js → lib/jwt.ts`, `utils/paypal.js → lib/paypal.ts`, parsers → `src/swagger/`). Convert `prisma/seed.js → seed.ts`, tests `*.js → *.ts`. Delete the old JS files. Modify `package.json` scripts/deps per Global Constraints, `Dockerfile`.

**Interfaces — Produces:**
- `src/lib/http-error.ts`: `class HttpError extends Error { constructor(public status: number, message: string, public errors?: {path: string; message: string}[]) }`
- `src/middleware/error.ts`: `errorHandler` maps `HttpError` → `{message, errors?, stack?}` with its status; any other error → 500. `notFound` → `HttpError(404)`.
- `src/types/express.d.ts`: `req.user?: {id: string; name: string; email: string; role: 'user'|'admin'}`
- `src/app.ts` exports `app`; `src/server.ts` calls `listen`.

- [ ] **Step 1:** `npm i -D typescript tsx @types/node @types/express @types/cors @types/jsonwebtoken @types/multer @types/swagger-ui-express @types/bcryptjs`; `npm rm bcrypt express-async-handler express-list-endpoints swagger-autogen`; add tsconfig (`strict`, `module: commonjs`, `outDir: dist`, `rootDir: src`, `esModuleInterop`).
- [ ] **Step 2:** Port file by file. Express 5 forwards rejected promises to the error handler, so drop `asyncHandler`; replace every `res.status(n); throw new Error(m)` with `throw new HttpError(n, m)`. Response bodies unchanged.
- [ ] **Step 3:** Make the Swagger comment parser work for both `src/routes/*.ts` (dev) and `dist/routes/*.js` (prod; confirm `removeComments` is false) and locate `prisma/schema.prisma` in both; add one test `GET /api-docs` → 200 (use the existing mount path).
- [ ] **Step 4:** Dockerfile → multi-stage (`builder`: install + `prisma generate` + `npm run build`; `runner`: prod deps + `dist` + `prisma` dir; `CMD ["sh","-c","npx prisma migrate deploy && node dist/server.js"]`).
- [ ] **Step 5:** Run backend gate. The B1 tests (now `.ts`) must pass **unchanged in assertions**.
- [ ] **Step 6: Checkpoint.**

### Task B3: Foundations — env, security, validation, logging, health

**Files:** Create `src/config/env.ts`, `src/middleware/{validate,rate-limit,request-id}.ts`, `src/lib/{logger,pagination,audit,money}.ts`, `tests/foundations.test.ts`. Modify `src/app.ts`, `src/middleware/auth.ts` (use `env`, check `isActive` later in B5), `.env.example` (placeholders only, add new vars), `docker-compose.yml` (placeholders via `${VAR:-default}`, no PayPal creds).

**Interfaces — Produces:**
```ts
export const env: { NODE_ENV: 'development'|'test'|'production'; PORT: number; DATABASE_URL: string; JWT_SECRET: string; ACCESS_TOKEN_TTL: string; REFRESH_TOKEN_TTL_DAYS: number; FRONTEND_URL: string; PAYPAL_CLIENT_ID: string; PAYPAL_CLIENT_SECRET: string; PAYPAL_WEBHOOK_ID: string; PENDING_ORDER_TTL_MINUTES: number; LOG_LEVEL: string }
export function validate(s: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }): RequestHandler   // fills req.valid, 400 {errors:[{path,message}]}
export function parsePagination(q: unknown): { page: number; limit: number; skip: number; take: number }   // default 1/10, max limit 100
export function pageMeta(total: number, page: number, limit: number): { total: number; page: number; limit: number; pages: number }
export function audit(req: Request, action: string, entity: string, entityId: string, meta?: Record<string, unknown>, tx?: Prisma.TransactionClient): Promise<void>   // no-op stub until B4 adds AuditLog, then real
export const toCents = (d: Prisma.Decimal | number): number   // helper for PayPal/tests
```
- [ ] **Step 1: Tests.** `GET /health returns {status:'ok',db:'up'}`; `unknown route → 404 JSON envelope`; `invalid body via validate() → 400 with errors[].path`; `parsePagination caps limit at 100 and floors page at 1`; `sets helmet headers (x-content-type-options)`; `CORS rejects origin other than FRONTEND_URL`; `env loader throws naming the missing var`; `login rate limit returns 429 on the 11th request` (limit configurable via env in test).
- [ ] **Step 2:** Implement. Order in `app.ts`: `request-id → pino-http → helmet → cors({origin: env.FRONTEND_URL, credentials:true}) → cookie-parser → (webhook raw mount placeholder) → express.json({limit:'1mb'}) → routes → notFound → errorHandler`. Remove the old console logger. `/health` runs `SELECT 1`.
- [ ] **Step 3:** Backend gate. **Step 4: Checkpoint.**

### Task B4: Schema, migration, seed, module skeleton

**Files:** Modify `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/prisma.ts` (Decimal `toJSON` patch), `src/lib/audit.ts` (real impl). Create migration `prisma/migrations/<ts>_industry_level/migration.sql` (via `prisma migrate dev --create-only`, then hand-edit for the data migration + partial indexes + CHECK constraints). Create **empty stubs** for every route/controller/service/schema file the spec §6 lists (each router exports an empty `Router()` and is already mounted in `src/routes/index.ts` at the contract paths), so later tasks edit only their own files. Test: `tests/schema.test.ts`.

**Interfaces — Produces:** Prisma models exactly per spec §3 (names are contract); `lib/prisma.ts` exports `prisma` and re-exports `Prisma`.

- [ ] **Step 1: Tests.** `migration backfills categories and slugs from legacy product.category` (apply old migrations, insert legacy rows via raw SQL, run the new migration — use a throwaway DB `ecommerce_test_mig`); `duplicate cart row (user, product, NULL variant) violates partial unique index`; `rating 6 violates CHECK`; `Decimal price serialises as JSON number`; `deleting a category with products is blocked by FK`.
- [ ] **Step 2:** Write schema + migration SQL (spec §3 and the "Data migration" paragraph). `price`, `totalPrice`, `amount` conversions use `USING round(col::numeric, 2)`.
- [ ] **Step 3:** Rewrite seed: 1 admin, 2 users each with one address, ~6 categories (one child), the 10 existing products with slugs/categories/images (reuse files in `backend/storage/uploads`), 2 products with 3 variants each, 3 coupons (`WELCOME10` 10% min 20, `FLAT5` fixed 5, `EXPIRED` expired), a few reviews, one order per status with items + status events + payments, stock movements `initial`.
- [ ] **Step 4:** Backend gate. **Step 5: Checkpoint.**

---

## Phase B — Backend modules

### Task B5: Auth, sessions, user admin basics

**Files:** Modify `src/routes/{auth,user}.routes.ts`, `src/controllers/{auth,user}.controller.ts`, `src/services/auth.ts`, `src/schemas/auth.schema.ts`, `src/middleware/auth.ts`, `src/lib/jwt.ts`. Test `tests/auth.test.ts`.

**Interfaces — Produces:**
```ts
// services/auth.ts
register(input: {name:string; email:string; password:string}, ua?: string): Promise<{user: PublicUser; accessToken: string; refreshToken: string}>
login(email: string, password: string, ua?: string): Promise<same>
refresh(rawToken: string, ua?: string): Promise<same>                    // rotates; replay ⇒ revokeAll + HttpError(401)
logout(rawToken?: string): Promise<void>
revokeAllForUser(userId: string, tx?: Prisma.TransactionClient): Promise<void>
changePassword(userId: string, current: string, next: string): Promise<void>
// middleware/auth.ts: `auth`, `admin` (same names as today); `auth` selects isActive and 403s if false
```
- [ ] **Step 1: Tests.** `register sets rt cookie httpOnly and returns accessToken`; `login wrong password 401, inactive user 403`; `refresh rotates cookie and old token no longer works`; **`replaying a rotated refresh token revokes every token of that user (second client's refresh then 401)`**; `expired refresh token 401`; `logout revokes and clears cookie`; `change-password revokes all sessions and old password stops working`; **`access token of a user deactivated in DB is rejected on next request`**; `PUT /user/me updates name/phone, ignores role`; `register rejects password < 8 and duplicate email (409)`.
- [ ] **Step 2:** Implement per spec §2/§4. Token hash = sha256 hex. Cookie options from spec §2. Update B1 characterization tests that used `/api/user/login|register` to the new `/api/auth/*` paths and the new response shape (the only permitted test edits in this task).
- [ ] **Step 3:** Backend gate. **Step 4: Checkpoint.**

### Task B6: Catalog — categories, products, images, variants, search

**Files:** Modify `src/routes/{category,product}.routes.ts`, `src/controllers/{category,product}.controller.ts`, `src/schemas/{category,product}.schema.ts`, `src/middleware/upload.ts` (multi-file `images`, delete helper `removeUpload(url)`). Test `tests/catalog.test.ts`.

**Interfaces — Produces:** `slugify(s: string): string` in `src/lib/slug.ts`; `categoryAndDescendantIds(id: string): Promise<string[]>` in `src/controllers/category.controller.ts` or a `services/catalog.ts` (agent's choice, export it). Inventory writes here use `adjustStock` only for the `initial` movement — **if B7 has not landed**, B6 inserts the `StockMovement` row directly via a small local helper that B7 replaces (note it in the report).

- [ ] **Step 1: Tests.** `GET /products filters by category slug including child categories`; `price range + search (name/description, case-insens.) + sort by price/ratingAvg + inStock`; `inactive product hidden from /products, visible in /admin/products`; `GET /products/:slug works as well as :id`; `create product with 2 images sets cover imageUrl to first and stores position`; `reorder images changes cover`; `delete image removes file from disk`; `PUT /products/:id with stock field → 400`; `variant create writes initial StockMovement`; **`DELETE /admin/categories/:id → 409 when it has products or children`**; **`DELETE /products/:id soft-deletes (isActive=false) and the row still exists`**; `non-admin → 403 on every mutating route`; `slug collision gets numeric suffix`; every admin mutation writes an AuditLog row.
- [ ] **Step 2:** Implement per contract §5 Catalog. Product list item includes `category`, `images`, `hasVariants`; detail includes active `variants`. Search = `contains/insensitive` (no tsvector now; `// ponytail: ILIKE, add pg_trgm/tsvector index past ~50k products`).
- [ ] **Step 3:** Backend gate. **Step 4: Checkpoint.**

### Task B7: Cart, inventory ledger, orders, expiry job

**Files:** Modify `src/services/{inventory,pricing,orders}.ts`, `src/routes/{cart,order}.routes.ts`, `src/controllers/{cart,order}.controller.ts`, `src/schemas/{cart,order}.schema.ts`, `src/server.ts` (start expiry job). Tests `tests/{cart,orders,inventory}.test.ts`.

**Interfaces — Produces:**
```ts
// services/inventory.ts
adjustStock(tx: Prisma.TransactionClient, p: { productId: string; variantId?: string | null; delta: number; reason: StockReason; refId?: string; actorId?: string; note?: string }): Promise<void>   // 409 on insufficient
// services/pricing.ts
priceCart(db: Prisma.TransactionClient | PrismaClient, userId: string): Promise<{ lines: PricedLine[]; subtotal: Prisma.Decimal }>   // throws 409 naming any inactive/unavailable line
// services/orders.ts
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]>
createOrderFromCart(userId: string, input: { addressId: string; couponCode?: string }): Promise<OrderWithItems>
transitionOrder(tx: Prisma.TransactionClient, orderId: string, to: OrderStatus, ctx: { actorId?: string; note?: string }): Promise<Order>   // validates table, writes OrderStatusEvent
cancelOrder(orderId: string, actor: { id: string; role: 'user'|'admin' }): Promise<Order>   // restock 'cancel', releases coupon via releaseCoupon (B8 stub no-op until B8)
expirePendingOrders(now?: Date): Promise<number>
```
Coupon hook: `createOrderFromCart` calls `redeemCoupon`/`releaseCoupon` from `services/coupons.ts`; B4 left them as typed stubs (`redeemCoupon` throws `HttpError(400,'Coupons not enabled')` when `couponCode` is given until B8).

- [ ] **Step 1: Tests.** `cart add requires variantId when product has variants (400)`; `cart add merges quantity for the same product+variant`; `cart add beyond stock 409`; `cart subtotal uses variant price override`; `order snapshots name/sku/unitPrice so later price change doesn't alter it`; `order creates first status event null→pending`; `order decrements variant stock and writes StockMovement(order)`; **`two concurrent createOrderFromCart for the last unit: exactly one 201, one 409, stock 0 (Promise.allSettled)`**; **`order whose product was deactivated after add-to-cart → 409 naming the product, nothing changed`**; `order with price changed after add uses new price`; `empty cart 400`; `addressId of another user → 404`; `cancel pending restocks and writes cancel movement`; `user cannot cancel paid order (409)`; `user cannot cancel someone else's order (404)`; `admin status paid→shipped→delivered ok, shipped→pending 409, pending→shipped 409`; `expirePendingOrders cancels only pending orders older than TTL and restocks`; `adjustStock with delta making stock negative → 409 and no movement row`.
- [ ] **Step 2:** Implement per spec §4. Concurrency safety comes from `adjustStock`'s conditional `updateMany`; do **not** use read-then-write. All reads that feed writes happen inside the same `$transaction`.
- [ ] **Step 3:** Start the expiry timer in `server.ts` only (not `app.ts`, so tests don't start it).
- [ ] **Step 4:** Backend gate. **Step 5: Checkpoint.**

### Task B8: Coupons

**Files:** Modify `src/services/coupons.ts`, `src/routes/coupon.routes.ts` (public `/coupons/validate` + admin routes under `/admin/coupons`), controller, schema. Test `tests/coupons.test.ts`.

**Interfaces — Produces:**
```ts
computeDiscount(c: Pick<Coupon,'type'|'value'|'maxDiscount'>, subtotal: Prisma.Decimal): Prisma.Decimal   // pure, 2dp half-up, ≤ subtotal
validateCoupon(db, code: string, userId: string, subtotal: Prisma.Decimal): Promise<{ coupon: Coupon; discount: Prisma.Decimal }>   // throws HttpError(400, reason)
redeemCoupon(tx, p: { code: string; userId: string; subtotal: Prisma.Decimal; orderId: string }): Promise<{ couponId: string; discount: Prisma.Decimal; code: string }>
releaseCoupon(tx, orderId: string): Promise<void>
```
- [ ] **Step 1: Tests.** `computeDiscount percent, percent capped by maxDiscount, fixed larger than subtotal clamps to subtotal, rounding 33.33`; `validate: unknown code, inactive, before startsAt, expired, below minSubtotal, usageLimit reached, perUserLimit reached → each distinct 400 message`; `code is case-insensitive`; `order with WELCOME10 stores couponCode, discountTotal, totalPrice=subtotal-discount and CouponRedemption`; **`usageLimit=1 with two concurrent orders → exactly one succeeds`**; `cancelling a pending order deletes redemption and decrements usedCount`; `refund keeps usedCount`; `admin create rejects percent>100, duplicate code (409)`; `DELETE deactivates, validate then 400`.
- [ ] **Step 2:** Implement; wire into `createOrderFromCart`/`cancelOrder`. **Step 3:** gate. **Step 4: Checkpoint.**

### Task B9: Payments — PayPal fixes, webhook, refund, listings

**Files:** Modify `src/services/payments.ts`, `src/controllers/payment.controller.ts`, `src/routes/{payment,payment-history,webhook,admin-payment}.routes.ts`, `src/lib/paypal.ts`, `src/app.ts` (mount `/api/webhooks/paypal` with `express.raw({type:'*/*'})` **before** `express.json`). Tests `tests/payments.test.ts` (PayPal client mocked with `vi.mock('../src/lib/paypal')`).

**Interfaces — Produces:**
```ts
markOrderPaid(tx, orderId: string, p: { paypalOrderId?: string; captureId?: string; actorId?: string }): Promise<{ changed: boolean }>   // idempotent
refundOrder(orderId: string, actor: { id: string }, opts: { reason?: string; restock: boolean }): Promise<Order>
verifyWebhook(headers: IncomingHttpHeaders, rawBody: Buffer): Promise<boolean>     // PayPal verify-webhook-signature API
handleWebhookEvent(event: { id: string; event_type: string; resource: any }): Promise<void>   // inserts WebhookEvent first; P2002 ⇒ no-op
```
- [ ] **Step 1:** Read `payment.controller` first; document in the report what `transactionId` holds, add `paypalOrderId`/`captureId` columns usage accordingly (migration edit only if B4 missed something — otherwise new migration `*_payment_ids` is **not** allowed; ask Claude).
- [ ] **Step 2: Tests.** `initiate: rejects non-pending order, other user's order (404), existing completed payment`; `capture marks payment completed + order paid + event pending→paid`; **`capture called twice → one status event, payment still completed`**; **`webhook COMPLETED after capture already paid → no new status event`**; **`same webhook event id delivered twice → second is 200 no-op`**; `invalid signature → 400 and no DB writes`; `webhook DENIED sets payment failed, order stays pending`; `webhook REFUNDED for already refunded order is no-op`; `refund: PayPal refund called once with captureId, payment refunded, order refunded, restock writes 'refund' movements when restock=true and none when false`; **`second refund request → 409, PayPal not called again`**; `refund of pending/cancelled order → 409`; `GET /payments/user reaches its handler (route-order bug fixed) and returns only own payments`; `GET /admin/payments filters by status/date, 403 for user`.
- [ ] **Step 3:** Implement. Capture endpoint and webhook both call `markOrderPaid`. Refund calls PayPal **after** local validation but marks local state only on PayPal success; PayPal failure → 502, nothing changed.
- [ ] **Step 4:** gate. **Step 5: Checkpoint.**

### Task B10: Addresses, wishlist, reviews

**Files:** Modify `src/routes/{address,wishlist,review}.routes.ts`, matching controllers/schemas, `src/services/reviews.ts`. Tests `tests/{addresses,wishlist,reviews}.test.ts`.

**Interfaces — Produces:** `recomputeRating(tx, productId: string): Promise<void>` (average of `visible` reviews, 2dp, count).

- [ ] **Step 1: Tests.** `first address becomes default`; `setting default unsets previous (one default only)`; `deleting default promotes newest`; `cannot read/update/delete another user's address (404)`; `wishlist add twice → one row, 200`; `wishlist remove missing → 200`; `review requires a purchased item in paid/shipped/delivered order (403 otherwise; pending order doesn't count)`; `second review by same user → 409`; `rating 0 or 6 → 400`; `ratingAvg/ratingCount update on create, edit, delete`; `admin hide excludes review from public list and from the average`; `public list never shows hidden`; `user cannot edit/delete someone else's review (404)`.
- [ ] **Step 2:** Implement. **Step 3:** gate. **Step 4: Checkpoint.**

### Task B11: Admin operations — inventory, users, audit, dashboard, export

**Files:** Modify `src/routes/admin-*.routes.ts` (`admin-inventory`, `admin-user`, `admin-audit`, `dashboard`, order export in `order.routes.ts`), controllers, schemas, `src/controllers/dashboard.controller.ts`. Tests `tests/admin.test.ts`.

**Interfaces — Consumes:** `adjustStock`, `audit`, `revokeAllForUser`, `parsePagination`. **Produces:** CSV writer `toCsv(rows: Record<string, unknown>[]): string` in `src/lib/csv.ts` (quotes, escapes `"`, neutralises leading `= + - @` for spreadsheet-injection).

- [ ] **Step 1: Tests.** `inventory list shows variants as separate rows and lowStock filter ≤5`; `adjust +10 restock writes movement, -999 → 409`; `adjust requires non-zero integer delta`; `movements list filter by product`; `admin cannot demote or deactivate self (409)`; `cannot demote the last admin (409)`; `deactivating a user revokes their refresh tokens and their next request is 403`; `reset-password revokes sessions and new password works`; `user detail has orderCount and totalSpent from completed payments`; `audit logs record actor/action/entity and filter by entity`; `dashboard has revenueByDay with 30 entries (zeros filled), topSellingProducts ordered by unitsSold desc, excludes cancelled/refunded orders`; `orders CSV neutralises a cell starting with "="`; `every admin route 403 for role=user, 401 anonymous`.
- [ ] **Step 2:** Implement. **Step 3:** gate. **Step 4: Checkpoint.**

### Task B12: Docker, CI, docs

**Files:** Modify `docker-compose.yml`, `backend/Dockerfile`, `.dockerignore`, `README.md`. Create `.github/workflows/ci.yml`, `backend/.env.example` (final), `docs/ARCHITECTURE.md` (≤1 page: modules, order state machine table, stock rule, auth flow).

- [ ] **Step 1:** Compose: backend `command` runs `prisma migrate deploy` then (optionally, env `RUN_SEED=true`) seed; env via `${VAR}` with safe defaults; add `ecommerce_test` DB creation via `docker/initdb/01-test-db.sql` mounted into postgres.
- [ ] **Step 2:** CI jobs: `backend` (postgres service, `npm ci`, `prisma generate`, typecheck, test, build) and `frontend` (`npm ci`, tsc, lint, build) on push/PR. No deploy.
- [ ] **Step 3:** README: quick start, seed accounts, env table, scripts, test instructions, list of deferred features from spec §1.
- [ ] **Step 4:** Run `docker compose config` to validate (Claude runs `docker compose up --build` in I1). **Step 5: Checkpoint.**

---

## Phase C — Frontend (minimal)

Shared rules for F1–F6: App Router client components like the existing pages; one `services/<domain>.service.ts` per backend module returning the `data` payload typed (no `any`); every page has loading, error (toast via `getErrorMessage`) and empty states; no new dependencies; reuse `Button`/`Input`; Tailwind utility classes only; price via `formatPrice`; images via `next/image` (add the production API host to `next.config.ts` `remotePatterns` from `NEXT_PUBLIC_API_URL`). Pages are guarded with existing `ProtectedRoute` / admin layout.

### Task F1: Foundation — types, API client, auth, UI kit

**Files:** Modify `src/lib/axios.ts`, `src/context/AuthContext.tsx`, `src/components/auth/ProtectedRoute.tsx`, `src/components/navbar/Navbar.tsx` (add Wishlist, Addresses under user menu; cart count badge), `src/app/login/page.tsx`, `src/app/register/page.tsx`, `src/app/profile/page.tsx`. Create `src/types/*.ts` (spec §7; delete duplicates), `src/lib/{api-error,money}.ts`, `src/components/ui/{Table,Modal,ConfirmDialog,Pagination,Select,Badge,Spinner,EmptyState,StarRating}.tsx`, `src/services/*.service.ts` for all domains (one per backend module, signatures mirror spec §5).

**Interfaces — Produces:**
```ts
// lib/axios.ts
export const api: AxiosInstance                         // withCredentials:true
export function setAccessToken(t: string | null): void  // in-memory
// 401 interceptor: single in-flight POST /auth/refresh, then retry the original once; on failure setAccessToken(null) + dispatch window event 'auth:logout'
// context/AuthContext.tsx
useAuth(): { user: User | null; loading: boolean; login(e,p): Promise<void>; register(n,e,p): Promise<void>; logout(): Promise<void> }
// on mount: POST /auth/refresh to restore the session (no localStorage anywhere)
```
- [ ] **Step 1:** Write types + services (typecheck only). **Step 2:** axios + AuthContext per above; remove every `localStorage` use. **Step 3:** UI kit components (props documented by TS only; each ≤ ~60 lines). **Step 4:** update login/register/profile (profile: edit name/phone, change password form).
- [ ] **Step 5:** Frontend gate; `grep -R "localStorage" src` returns nothing. **Step 6: Checkpoint.**

### Task F2: Storefront catalog

**Files:** Modify `src/app/page.tsx`, `src/app/products/page.tsx`, `src/app/products/[id]/page.tsx`. Create `src/components/product/{ProductCard,ReviewList,ReviewForm,WishlistButton}.tsx`.

- [ ] **Step 1:** `/products`: URL-synced filters (`search, category, minPrice, maxPrice, sortBy, order, inStock, page`), category `Select` from `/categories`, `Pagination`, 12 per page, price shows `compareAtPrice` struck through when set, `StarRating` from `ratingAvg/ratingCount`.
- [ ] **Step 2:** `/products/[id]` (accepts slug or id): image gallery (thumbs switch main image), variant `Select` (price/stock follow the selection; Add-to-cart disabled until chosen when `variants.length>0`), quantity ≤ stock, `WishlistButton` (login redirect if anonymous), review list (paginated) + `ReviewForm` for logged-in users (shows the server's 403 message when not a buyer).
- [ ] **Step 3:** Home page: latest 8 products + category links. **Step 4:** gate. **Step 5: Checkpoint.**

### Task F3: Cart and checkout

**Files:** Modify `src/app/cart/page.tsx`, `src/app/checkout/page.tsx`, `src/app/payment/**/page.tsx` (only as needed for new order shape), `src/services/cart.service.ts` usage.

- [ ] **Step 1:** Cart shows variant name, unavailable lines flagged and blocking checkout, qty stepper, coupon input (`POST /coupons/validate` → shows discount + total; invalid → inline message), "Proceed" disabled when any line `available:false`.
- [ ] **Step 2:** Checkout: radio list of saved addresses + inline "new address" form (saves via `/addresses`), summary (items, subtotal, discount, total), `POST /orders {addressId, couponCode}`; 409 stock errors shown as toast and cart refetched; on success go to existing payment flow with the order id.
- [ ] **Step 3:** gate. **Step 4: Checkpoint.**

### Task F4a: Account — orders, addresses, wishlist · F4b: (after B9/B10) order detail actions

**Files:** Modify `src/app/orders/page.tsx`, `src/app/orders/[id]/page.tsx`. Create `src/app/addresses/page.tsx`, `src/app/wishlist/page.tsx`.

- [ ] **Step 1 (F4a):** Orders list: order number, date, status `Badge`, total, status filter, pagination. Order detail: items (snapshot names, variant, qty, unit, line), address snapshot, totals with discount, **status timeline** from `statusHistory`, "Cancel order" (pending only, `ConfirmDialog`), "Pay now" (pending only → payment flow).
- [ ] **Step 2 (F4a):** `/addresses`: list, add/edit in `Modal`, delete with confirm, set default. `/wishlist`: grid with remove and add-to-cart (links to product page when it has variants).
- [ ] **Step 3 (F4b):** after B9: payment history section on the order detail. **Step 4:** gate. **Step 5: Checkpoint.**

### Task F5: Admin A — categories, products (images/variants), inventory

**Files:** Modify `src/app/admin/layout.tsx` (nav: Dashboard, Orders, Products, Categories, Inventory, Coupons, Reviews, Users, Payments, Audit log), `src/app/admin/products/{page,new/page,edit/[id]/page}.tsx`. Create `src/app/admin/categories/page.tsx`, `src/app/admin/inventory/page.tsx`, `src/components/admin/{ProductForm,ImageManager,VariantManager}.tsx`.

- [ ] **Step 1:** Categories: table + modal create/edit (name, slug, parent select, active), delete shows server 409 message.
- [ ] **Step 2:** Products list (search, category, active filter, pagination, soft-delete with confirm, "inactive" badge). `ProductForm` (all fields, `categoryId` select). Edit page tabs: **Details · Images · Variants**. `ImageManager`: upload multiple, delete, move up/down (calls reorder). `VariantManager`: table with add/edit modal (name, sku, price override, attributes as key=value rows, initial stock on create only), deactivate.
- [ ] **Step 3:** Inventory: search + low-stock toggle table; row action "Adjust" modal (delta, reason, note); "History" modal listing movements.
- [ ] **Step 4:** gate. **Step 5: Checkpoint.**

### Task F6: Admin B — orders/refund, coupons, reviews, users, payments, audit, dashboard

**Files:** Modify `src/app/admin/orders/page.tsx`, `src/app/admin/orders/[id]/page.tsx`, `src/app/admin/users/page.tsx`, `src/app/admin/dashboard/page.tsx`. Create `src/app/admin/{coupons,reviews,payments,audit-logs}/page.tsx`.

- [ ] **Step 1:** Orders list: filters (status, search, from/to), pagination, **Export CSV** button (authenticated download via axios blob). Detail: only valid next-status buttons per the transition table (cancel/ship/deliver, with optional note), **Refund** button (modal: reason, restock checkbox; hidden unless paid/shipped/delivered), status timeline, payments, address, items.
- [ ] **Step 2:** Coupons: table (code, type/value, usage `used/limit`, window, active) + create/edit modal with all fields; deactivate.
- [ ] **Step 3:** Reviews: filter status/product, hide/unhide, delete with confirm. Payments: table with filters. Audit log: filters entity/action, pagination, meta shown as truncated JSON with expand.
- [ ] **Step 4:** Users: search/role/active filters; detail modal (orders count, total spent); role select + active toggle (server errors via toast); "Reset password" modal.
- [ ] **Step 5:** Dashboard: stat cards (total sales, orders today, new users 30d, products), `revenueByDay` as a simple CSS bar list (no chart lib), top products table, low-stock list linking to inventory, recent orders, sales-by-status.
- [ ] **Step 6:** gate. **Step 7: Checkpoint.**

---

## Phase D — Integration

### Task I1: End-to-end verification (Claude, not delegated)

- [ ] **Step 1:** `docker compose up --build -d`, wait for health, `curl localhost:3030/health` → `{"status":"ok","db":"up"}`.
- [ ] **Step 2:** Seed, then drive the real app (browser skill or curl script): register → browse/filter → variant product → add to cart → coupon → new address → order → PayPal sandbox approve+capture (or simulated capture) → order paid → admin ships → delivers → review → admin refunds another paid order → stock restored → audit log shows entries.
- [ ] **Step 3:** Fix findings (re-delegate if large). Rotate the PayPal sandbox credentials that were committed (user action — tell them).
- [ ] **Step 4:** Final fresh-context review of the whole branch (`code-review` or `antigravity:review`), then ask the user about merging.

---

## Self-review notes

- Spec coverage: §3 models → B4; §4 stock/pricing/order → B7; transitions → B7+B9; coupons → B8; reviews/addresses/users/refresh → B10/B5/B11; webhook/refund → B9; frontend §7 → F1–F6; known problems §8 → #1 B3, #2 B2, #3 B9, #4 B4/B7/B11, #5 B7, #6 B3/B5, #7 B3, #8 left as-is.
- Review Focus 1–5 each map to a bold test above.
- Types used across tasks: `HttpError` (B2), `adjustStock`/`priceCart`/`createOrderFromCart` (B7), `redeemCoupon`/`releaseCoupon` (B8), `markOrderPaid` (B9), `parsePagination`/`pageMeta`/`audit`/`validate` (B3), `revokeAllForUser` (B5) — signatures match across consumers.
- Known risks: B2 Swagger parser path handling in `dist`; B4 data migration is the highest-risk SQL (tested on a legacy-shaped DB); B9 needs the PayPal sandbox only in I1, unit tests mock it; variants (B6/B7/F2/F5) are the biggest scope and can be cut as one unit if time-boxed.
