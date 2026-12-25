# Vercel Deployment Guide

## Project: Hyley Web (main app + System Administrator portal)

Create **one** Vercel project pointing at this repository.

- **Repository:** this repo
- **Root Directory:** repository root (required — the admin portal lives in
  `portals/admin` and is assembled into the main build)
- **Framework Preset:** Vite
- **Install Command:** `npm install`
- **Build Command:** `npm run build:web`
- **Output Directory:** `frontend/dist`
- **Node.js:** 20+ (Vite 8 / React 19)

These settings are also declared in the root `vercel.json`.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes (non-local) | Backend API base URL, e.g. `https://hyley.onrender.com/api/v1` |
| `VITE_ADMIN_URL` | No | Only for an external admin deployment. Leave unset so `/admin` is used. |

No secret keys should be placed in frontend env vars.

### Routing

The root `vercel.json` rewrites:

- `/admin` and `/admin/*` → `/admin/index.html`
- everything else → `/index.html`

This makes `/admin`, `/admin/login`, `/admin/dashboard` and every admin
subroute refresh-safe, and keeps `/client/*`, `/legal-official/*` and the rest
of the main application working.

## Local verification

Full production build:

```bash
npm install
npm run build:web
```

Development servers:

```bash
npm run dev        # main app  -> http://localhost:3000
npm run dev:admin  # admin app -> http://localhost:3010/admin/
```

## Optional standalone admin project

The admin portal can still be deployed separately:

- **Root Directory:** `portals/admin`
- **Install Command:** `npm install`
- **Build Command:** `ADMIN_BASE_PATH=/ npm run build`
- **Output Directory:** `dist`

Use `portals/admin/vercel.json` for its SPA rewrites. This is optional; the
main deployment serves the admin portal at `/admin`.

## Manual Vercel steps (remaining)

1. Set the project Root Directory to the repository root (not `frontend`).
2. Set `VITE_API_BASE_URL` for the production backend.
3. Confirm the backend `CORS_ORIGINS` includes `https://hyley.vercel.app`.
4. Redeploy and verify `/admin`, `/admin/login`, `/admin/dashboard` (refresh on
   each) plus `/`, `/login`, `/client`, `/legal-official`.
5. Ensure `BOOTSTRAP_ADMIN_EMAIL` / `SYSTEM_ADMIN_EMAIL` on the backend identify
   the authorized administrator account (credentials stay backend-only).
