# E-Commerce Platform

Full-stack e-commerce application with customer storefront, account management, PayPal checkout/webhooks, and admin operations. Built with **Node.js 24 / Express 5 / TypeScript / Prisma / PostgreSQL** on the backend and **Next.js 15 / React 19 / Tailwind CSS 4** on the frontend.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system modules, order transitions, stock rules, and auth flow.

---

## Quick Start

### Option 1: Docker Compose

1. Start PostgreSQL, backend, and frontend (runs `prisma migrate deploy` automatically on backend start):

   ```bash
   docker compose up --build
   ```

   The first start migrates the database and fills it with demo data automatically (49 products, 9 users, 30 orders).
   Later starts keep your data. To change ports or keys, copy `.env.example` to `.env` (every value is optional).
   To reset to fresh demo data: `RUN_SEED=true docker compose up --build`.

2. Open the services:
   - Storefront & Admin UI: `http://localhost:3000`
   - Backend API: `http://localhost:3030/api`
   - Swagger API Docs: `http://localhost:3030/api-docs`
   - Health Check: `http://localhost:3030/health`

### Option 2: Local Development (with Compose Postgres)

Requires Docker and Node.js 24 (the version used by the Docker images and CI). Node 20 is not supported by the backend's `vitest` and `helmet` versions.

1. Start only PostgreSQL (creates both `ecommerce` and `ecommerce_test` databases on first init via `docker/initdb/01-test-db.sql`, exposed on `localhost:${POSTGRES_PORT:-54321}`):

   ```bash
   docker compose up -d postgres
   ```

2. Configure and start the backend:

   ```bash
   cd backend
   cp .env.example .env
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npm run seed
   npm run dev
   ```

3. Configure and start the frontend (in another terminal):

   ```bash
   cd frontend
   cp .env.local.example .env.local
   npm install
   npm run dev
   ```

---

## Seeded Accounts

The seed creates 9 accounts, all with password `password123`. The main ones:

| Email | Password | Role |
| --- | --- | --- |
| `admin@example.com` | `password123` | `admin` |
| `john@example.com` | `password123` | `user` |
| `jane@example.com` | `password123` | `user` |

> **Warning:** `npm run seed` and `RUN_SEED=true` delete all existing data before seeding. Compose's default (`RUN_SEED=auto`) only seeds an empty database.

---

## Environment Variables

### Backend (`backend/.env.example`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `3030` | HTTP port for the Express server |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string (`postgresql://postgres:postgres@localhost:54321/ecommerce?schema=public`) |
| `JWT_SECRET` | Yes | — | Access-token signing secret (must be ≥ 32 chars when `NODE_ENV=production`) |
| `ACCESS_TOKEN_TTL` | No | `15m` | JWT access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | No | `30` | Refresh token cookie & DB lifetime in days |
| `FRONTEND_URL` | Yes | — | Allowed CORS origin (e.g. `http://localhost:3000`) |
| `PAYPAL_CLIENT_ID` | Yes | — | PayPal REST app client ID (non-empty placeholder for local dev without PayPal) |
| `PAYPAL_CLIENT_SECRET` | Yes | — | PayPal REST app client secret |
| `PAYPAL_WEBHOOK_ID` | Yes | — | PayPal webhook ID for signature verification |
| `PENDING_ORDER_TTL_MINUTES` | No | `1440` | Age after which pending orders are auto-cancelled |
| `LOG_LEVEL` | No | `info` | Pino log level (`info`, `debug`, `silent`, etc.) |
| `AUTH_RATE_LIMIT_MAX` | No | `10` | Failed login/register requests allowed per IP per 15 minutes |
| `PUBLIC_API_URL` | No | `http://localhost:3030` | Base URL for product image links written by the seed |

For PayPal, create a Sandbox REST app at <https://developer.paypal.com> and register `<public backend URL>/api/webhooks/paypal` as its webhook URL. Without real keys everything works except paying and refunding.

### Frontend (`frontend/.env.local.example`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Yes | `http://localhost:3030/api` | Base URL for backend API requests |

### Docker Compose & Test Overrides

Compose also accepts the backend and frontend variables above (except `AUTH_RATE_LIMIT_MAX`, which it does not pass through); see [.env.example](.env.example) for the full list. `NEXT_PUBLIC_API_URL` is baked in at build time, so rebuild after changing it.

| Variable | Default | Description |
| --- | --- | --- |
| `POSTGRES_PORT` | `54321` | Host port mapped to Postgres container port `5432` |
| `FRONTEND_PORT` | `3000` | Host port mapped to Frontend container port `3000` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `postgres` / `postgres` / `ecommerce` | Database credentials and name |
| `RUN_SEED` | `auto` | `auto` seeds only an empty database, `true` wipes and re-seeds on every start, `false` never seeds |
| `TEST_DATABASE_URL` | `postgresql://postgres:postgres@localhost:54321/ecommerce_test?schema=public` | Isolated test database URL (DB name must start with `ecommerce_test`) |

---

## Scripts

### Backend (`backend/package.json`)

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `tsx watch src/server.ts` | Start dev server with hot reload |
| `build` | `tsc -p tsconfig.build.json` | Compile TypeScript to `dist/` |
| `start` | `node dist/server.js` | Run compiled production server |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking |
| `test` | `vitest run` | Run backend integration/unit tests |
| `seed` | `tsx prisma/seed.ts` | Populate sample catalog, users, coupons, and orders |
| `prisma:migrate` | `prisma migrate deploy` | Apply pending Prisma migrations |

### Frontend (`frontend/package.json`)

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `next dev` | Start Next.js development server |
| `build` | `next build` | Create production Next.js build |
| `start` | `next start` | Run production Next.js server |
| `lint` | `next lint` | Run ESLint checks |

---

## Testing & Verification Gates

Backend tests reset and migrate `TEST_DATABASE_URL` (`ecommerce_test*`) via `backend/tests/setup.ts` and never touch the dev database. Make sure PostgreSQL is running (e.g. `docker compose up -d postgres`) with the `ecommerce_test` database created:

```bash
# Backend gate
cd backend && npm run typecheck && npm test && npm run build

# Frontend gate
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

GitHub Actions runs the same checks on every push and pull request (`.github/workflows/ci.yml`).

---

## Deferred Features (Out of Scope)

Per `docs/superpowers/specs/2026-12-19-ecommerce-industry-spec.md`, the following features are intentionally deferred and not implemented:

- Shipping rates, carriers, and shipment tracking
- Tax calculation
- Email notifications, email verification, and self-service password reset (admins reset passwords instead)
- PDF invoices
- Redis and external job queues
- Object storage (S3 / Cloudinary) — uploads use local `backend/storage/uploads`
- Sentry error monitoring
- Guest shopping cart
- API versioning
- Multi-currency support
- Granular RBAC permissions (roles are `user` and `admin`)
