# NexaBusiness Backend

The backend is a Node.js/Express API using Prisma and PostgreSQL. It provides
authentication, database-backed permissions, and the business APIs used by the
NexaBusiness frontend.

## Setup and operations

See the repository [README](../README.md) for the verified local setup,
environment variables, database safety checklist, API overview, and test
instructions.

From this directory:

```powershell
npm ci
Copy-Item .env.example .env
npx prisma validate
npm test
```

Set `DATABASE_URL` to a dedicated development database and configure a strong
`JWT_SECRET` before starting the API with `npm run dev`. Never use a production
database for local development or tests. The PostgreSQL integration test runs
only when `TEST_DATABASE_URL` points to the dedicated isolated test database
described in the repository README.

Public registration creates a `PENDING` account with no permissions. An
administrator must assign an approved role before that account can sign in.
The application supports one business per deployment/database; it does not
provide multi-company data isolation.

## Available checks

- `npm test` — backend unit and API tests; the PostgreSQL integration test is
  skipped unless configured.
- `npx prisma validate` — validates the Prisma schema without connecting to a
  database.
- `npm run test:integration` — requires the dedicated isolated PostgreSQL test
  database and refuses to run without `TEST_DATABASE_URL`.
