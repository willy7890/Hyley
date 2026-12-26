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
npm run dev        # main app + admin portal -> http://localhost:3000
                   # admin portal at http://localhost:3000/admin/
                   # (the frontend dev server auto-starts the admin app
                   # internally and proxies /admin to it — no second
                   # terminal, and no other port in the browser URL)
```

If the Vercel project's Root Directory is set to `frontend` instead of the
repository root, use `frontend/vercel.json`: it runs the same full
`build:web` from the repo root, outputs `dist`, and rewrites `/admin/*` to
the assembled admin build. Building only the `frontend` package produces a
main-app-only deployment where `/admin` shows the main app's
"not available at this address" notice.

## Optional standalone admin project

The admin portal can still be deployed separately:

- **Root Directory:** `portals/admin`
- **Install Command:** `npm install`
- **Build Command:** `ADMIN_BASE_PATH=/ npm run build`
- **Output Directory:** `dist`

Use `portals/admin/vercel.json` for its SPA rewrites. This is optional; the
main deployment serves the admin portal at `/admin`. For a standalone admin
deployment, also set `VITE_PUBLIC_URL` to the main app origin (for
"back to site" links) and set `VITE_ADMIN_URL` on the *main* project to the
admin origin so its System Administration link points there.

## Manual Vercel steps (remaining)

1. Set the project Root Directory to the repository root (not `frontend`).
2. Set `VITE_API_BASE_URL` for the production backend.
3. Confirm the backend `CORS_ORIGINS` includes `https://hyley.vercel.app`.
4. Redeploy and verify `/admin`, `/admin/login`, `/admin/dashboard` (refresh on
   each) plus `/`, `/login`, `/client`, `/legal-official`.
5. Ensure `SUPER_ADMIN_EMAIL` on the backend identifies the authorized
   administrator account (credentials stay backend-only; never hardcode it).
