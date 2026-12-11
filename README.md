# NexaBusiness

NexaBusiness is a business operations application for managing sales, products,
inventory, customers, employees, payments, delivery, support, and reporting.
The repository contains a React/Vite frontend and an Express/Prisma API backed
by PostgreSQL.

The application currently models one business per deployment/database. It has
no company or tenant boundary in the schema or data-access layer; do not use a
shared instance for multiple independent companies.

## Features

- JWT sign-in with database-backed permission checks.
- Public registration creates permission-free accounts that require
  administrator approval before sign-in.
- Product, category, inventory, customer, employee, and sales workflows.
- POS, payment, delivery, notification, and support-ticket APIs.
- Dashboard KPIs, sales history chart, recent sales, and low-stock watch.
- Customer purchase history and completed-spend summary.
- Optional AI assistant for general business guidance.

## Project layout

```text
backend/
  prisma/                 Prisma schema and additive migrations
  src/controllers/        HTTP request handlers
  src/middleware/         Authentication, permissions, and validation
  src/routes/             API route definitions
  src/services/           Business and reporting logic
  test/                   Node.js built-in tests
frontend/
  src/components/         Shared UI
  src/context/            Authentication state
  src/pages/              Application pages
  src/services/           API clients
docs/
  demo-data.json          Fictional, non-production sample records
  screenshots/            UI screenshots captured with demo data
```

## Screenshots

These screenshots use fictional demo records and do not contain production
customer data.

![Business dashboard](./docs/screenshots/dashboard-demo.png)

![Customer purchase history](./docs/screenshots/customers-demo.png)

![Business assistant](./docs/screenshots/assistant-demo.png)

The matching safe sample records are in
[docs/demo-data.json](./docs/demo-data.json). They are documentation/test
fixtures only; no database seed or migration is run automatically.

## Local setup

Requirements: Node.js 20.19+ (or a current Node.js 22 LTS release) and a
PostgreSQL database. Use an isolated development database, never a production
connection, for local setup.

1. Install backend dependencies and configure its environment:

   ```powershell
   cd backend
   npm ci
   Copy-Item .env.example .env
   ```

   Set `DATABASE_URL` to the isolated development database and replace
   `JWT_SECRET` with a strong random value. Keep `.env` local and untracked.

2. Validate the schema and generate the Prisma client. These commands do not
   apply migrations or seed the database:

   ```powershell
   npx prisma validate
   npm run prisma:generate
   ```

3. Before applying database changes, confirm `DATABASE_URL` points to the
   intended development database and review the pending migration SQL. The
   exact migration and permission setup sequence is in
   [Database setup and deployment checklist](#database-setup-and-deployment-checklist).

4. Start the API:

   ```powershell
   npm run dev
   ```

   The default port is `5000`; health check: `http://localhost:5000/api/health`.
   Interactive API documentation is served at `http://localhost:5000/docs`.

5. In a second terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm ci
   Copy-Item .env.example .env
   npm run dev
   ```

   The frontend uses `VITE_API_URL` when provided and otherwise targets the
   local API in development. Set `VITE_API_URL` explicitly for production
   builds so the bundle targets the intended API.

## Demo mode and sample data

There is no built-in demo login, demo account, or runtime mode that bypasses
authentication or connects the UI to mock data. The screenshots use a
temporary, isolated mock API; [docs/demo-data.json](./docs/demo-data.json)
contains fictional records for documentation and tests only. It is not a
database seed, and no demo credentials are provided. To run the application,
configure a dedicated development database and follow the setup steps above.

## Environment variables

Backend variables are documented in
[backend/.env.example](./backend/.env.example); frontend configuration is in
[frontend/.env.example](./frontend/.env.example).

### Backend

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Signs and verifies access tokens; use a strong random value |
| `PORT` | No | API port; defaults to `5000` |
| `CORS_ORIGIN` | Yes for production browser clients | Comma-separated frontend origins allowed to call the API |
| `GEMINI_API_KEY` | No | Enables the AI assistant; keep this server-side only |
| `GEMINI_MODEL` | No | Gemini model name; defaults to `gemini-3.8-flash` |

### Frontend

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Recommended in production | Public API base URL, including `/api` |

`VITE_*` values are compiled into the browser bundle and are public; never put
API keys, passwords, or other secrets in frontend environment variables. The
assistant is unavailable until `GEMINI_API_KEY` is configured on the backend.

The assistant endpoint requires the `assistant.use` permission. The provided
permission assignment script grants it to `ADMIN`, but deployments may assign
it to other roles deliberately. It sends only conversation messages to Gemini;
it does not query or attach NexaBusiness customer, sales, or inventory records.
User-entered messages are transmitted to the configured provider, so do not
include passwords, payment credentials, or unnecessary personal information.
For local use, set `GEMINI_API_KEY` in `backend/.env` and restart the backend.
The key must stay server-side; the checked-in `.env.example` contains only a
placeholder, and `GEMINI_MODEL` defaults to `gemini-3.8-flash`. Google currently
marks Gemini 2.5 Flash as deprecated, with access limited to existing API users
until December 1, 2026. Check the
[model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-2.5-flash)
and use a model available to your API key that supports `generateContent`.

## API and database

The API is grouped under `/api`:

| Area | Route |
| --- | --- |
| Authentication | `/api/auth` |
| Users | `/api/users` |
| Products and categories | `/api/products`, `/api/categories` |
| Inventory | `/api/inventory` |
| Customers | `/api/customers` |
| Sales, POS, and payments | `/api/sales`, `/api/pos`, `/api/payments` |
| Employees and departments | `/api/employees`, `/api/departments` |
| Dashboard and reports | `/api/dashboard`, `/api/reports` |
| Delivery | `/api/delivery-orders`, `/api/delivery-drivers` |
| Notifications and support | `/api/notifications`, `/api/support-tickets` |
| AI assistant | `/api/assistant/chat` |

Key endpoints:

- `GET /api/dashboard` returns current business totals, month-to-date
  comparisons, today's sales, and low-stock products. Requires `sales.read`.
- `GET /api/reports/sales/trend?from=YYYY-MM-DD&to=YYYY-MM-DD` returns
  completed-sale totals grouped by UTC date. The inclusive range is limited
  to 366 days and requires `sales.read`.
- `GET /api/customers/:id` returns customer details, completed-purchase
  totals, and the 20 most recent sales with their items to users who have both
  `customers.read` and `sales.read`. Users with only `customers.read` receive
  customer details without sales data.
- Support-ticket routes use the dedicated `support.read`, `support.create`,
  and `support.update` permissions. Message authors are taken from the
  authenticated account, not the request body.
- `POST /api/assistant/chat` accepts up to eight messages (up to 2,000
  characters each) and requires `assistant.use`. Configure the server-side
  `GEMINI_API_KEY` to enable it.

The Prisma schema in [backend/prisma/schema.prisma](./backend/prisma/schema.prisma)
defines users, roles, permissions, products, inventory transactions, customers,
sales, sale items, payments, delivery, notifications, and support records.
Schema changes are tracked in `backend/prisma/migrations`.

Protected API requests use `Authorization: Bearer <token>`. Route permissions
are seeded by the scripts above; do not bypass the backend checks by relying
only on frontend navigation. Login and registration requests are rate-limited
using an in-memory store; multi-instance deployments need a shared rate-limit
store. If the API runs behind a reverse proxy, configure Express to trust only
the actual proxy hops so limits use client addresses without allowing spoofed
forwarded headers.

Public registration assigns the `PENDING` role, which has no permissions.
An administrator must change an account to `USER` or `ADMIN` from User
Management before it can sign in. Accounts registered before this change may
already have the `USER` role and its read permissions; review existing accounts
and reassign roles as appropriate before exposing the API.

## Checks

Run commands from the relevant project directory:

```powershell
# frontend/
npm run lint
npm test
npm run build

# backend/
npm test
npx prisma validate
npm run prisma:generate
```

Frontend helper tests and backend API tests use Node.js's built-in test runner.
Backend API tests use an in-memory Prisma mock and do not connect to a database.
Running the application requires a configured PostgreSQL database. By default,
the backend test suite skips its PostgreSQL integration test. To run it, first
create a fresh, isolated local PostgreSQL cluster that listens only on
`127.0.0.1:55432`, apply migrations and role/permission seeds to the dedicated
`nexabusiness_isolated_test` database, then set `TEST_DATABASE_URL` and run:

```powershell
# Choose an unused location with sufficient free space, and update this path
# if PostgreSQL is installed elsewhere.
$pgBin = "C:\Program Files\PostgreSQL\18\bin"
$testRoot = "D:\Temp\NexaBusinessPgIsolated"
if (Test-Path $testRoot) { throw "Choose a new, empty test directory." }
$testData = Join-Path $testRoot "data"
$testTemp = Join-Path $testRoot "tmp"
New-Item -ItemType Directory -Path $testRoot | Out-Null
New-Item -ItemType Directory -Path $testData, $testTemp | Out-Null
$env:TEMP = $testTemp
$env:TMP = $testTemp
& "$pgBin\initdb.exe" -D $testData -U postgres --no-locale --encoding=UTF8 --auth-local=trust --auth-host=trust --no-instructions
& "$pgBin\pg_ctl.exe" -D $testData -o "-h 127.0.0.1 -p 55432 -c listen_addresses=127.0.0.1" -l "$testRoot\server.log" start
& "$pgBin\createdb.exe" -h 127.0.0.1 -p 55432 -U postgres nexabusiness_isolated_test

# backend/
$env:TEST_DATABASE_URL = "postgresql://postgres@127.0.0.1:55432/nexabusiness_isolated_test?schema=public"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npx prisma migrate deploy
npm run roles:seed
npm run permissions:seed
npm run permissions:assign
npm run test:integration
Remove-Item Env:DATABASE_URL, Env:TEST_DATABASE_URL
& "$pgBin\pg_ctl.exe" -D $testData -m fast stop
```

The integration test rejects a different host, port, or database name. It
creates fictional test accounts and business records only in that isolated
database, and forces the AI provider key to be unset so no external request is
made. Tests never apply migrations; review and apply them separately to the
isolated database before running integration tests. Never point
`TEST_DATABASE_URL` or `DATABASE_URL` at a production or existing application
database.

The dedicated `test:integration` command fails if `TEST_DATABASE_URL` is
missing. Running `npm test` without that variable skips only the database
integration case.

## Database setup and deployment checklist

The following are release steps, not commands run by the project checks. Run
them against a reviewed staging database first, with a verified backup and an
explicitly checked `DATABASE_URL`.

1. **Validate and review:** from `backend/`, run `npx prisma validate` and
   inspect all unapplied SQL under `prisma/migrations`. The current release
   includes an index on `Sale(status, createdAt)` and adds
   `User.tokenVersion` (default `0`) for revoking existing sessions after
   password or role changes.
2. **Apply migrations:** after confirming the target database and backup, run
   `npm run prisma:deploy`. This applies all pending migrations for the
   configured database; it does not seed permissions. Do not use
   `prisma:migrate` against a production database.
3. **Create the base roles:** run `npm run roles:seed`. This upserts the
   `ADMIN`, `USER`, and `PENDING` role records without changing existing
   permissions.
4. **Create/update permission records:** run `npm run permissions:seed`.
   This upserts the declared permission names and descriptions; it does not
   delete existing permission records.
5. **Assign role permissions:** run `npm run permissions:assign`. It connects
   every seeded permission to `ADMIN` and replaces `USER`'s permission set with
   the configured read-only allowlist. This intentionally removes any
   unlisted permission from `USER`; review this effect before running it on an
   existing database.
6. **Provision the first administrator:** after seeding and assigning roles
   and permissions, provide `ADMIN_NAME`, `ADMIN_EMAIL`, and
   `ADMIN_PASSWORD` as temporary environment variables from a secure local
   shell or secret manager, then run `npm run admin:provision`. The password
   must be 14-72 UTF-8 bytes. The command refuses to proceed unless the
   `ADMIN` role has `users.manage`, and it refuses to create a second
   administrator. Remove the temporary variables afterward. Public
   registration creates `PENDING` accounts with no permissions; approve each
   account by assigning its intended role through User Management.
7. **Configure deployment secrets:** store `DATABASE_URL` and a strong
   `JWT_SECRET` in the backend hosting secret manager. Configure
   `CORS_ORIGIN` with the exact HTTPS frontend origin(s), comma-separated.
   `GEMINI_API_KEY` there only if enabling the assistant; never expose it in
   the frontend bundle or source control.
8. **Build and verify:** set the frontend `VITE_API_URL` to the deployed API
   base ending in `/api`, run `npm run build` in `frontend/`, deploy the
   frontend and API using the hosting platform's supported procedures, then
   verify health, sign-in, role permissions, and critical workflows against
   staging before promoting a release.

This audit did not connect to or alter any existing or production database.
The isolated PostgreSQL integration test was not run because no dedicated
`TEST_DATABASE_URL` was configured. Do not deploy or alter production data
without a separate release approval, backup, and rollback plan.
