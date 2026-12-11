# NexaBusiness Frontend

The frontend is a React application built with Vite. It uses the NexaBusiness
API for authentication and business data.

## Setup and checks

See the repository [README](../README.md) for environment configuration,
development setup, API details, screenshots, and database safety guidance.

From this directory:

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` in `.env` to the API base URL, including `/api`, when it
differs from the local development default. `VITE_*` values are public and
must not contain secrets.

Run the frontend checks with:

```powershell
npm test
npm run lint
npm run build
```
