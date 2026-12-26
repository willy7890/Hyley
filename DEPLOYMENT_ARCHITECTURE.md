# Deployment Architecture

## Single Vercel deployment

One Vercel project deploys the whole Hyley web surface from the repository root:

**Public domain:** `hyley.vercel.app`

| Route | Application |
|---|---|
| `/` | Main Hyley application (landing, registration, sign-in) |
| `/login`, `/register`, `/forgot-password` | Main application auth pages |
| `/client/*` | Client Portal (role-guarded) |
| `/legal-official/*` | Legal Official Portal (role-guarded) |
| `/admin`, `/admin/*` | System Administrator Portal (admin-only) |
| `/dashboard` | Workspace dispatcher |

Both applications are SPA builds; `vercel.json` rewrites deep links to their
respective `index.html` so refreshing any route never returns a Vercel 404.

## Build pipeline

`npm run build:web` (used by Vercel) performs:

1. `npm run build --workspace=portals/admin` — builds the System Administrator
   portal with Vite `base=/admin/`, so its assets resolve from
   `/admin/assets/...`.
2. `npm run build --workspace=frontend` — builds the main application into
   `frontend/dist`.
3. `node scripts/assemble-web.mjs` — copies the admin build into
   `frontend/dist/admin`.

The deployment output directory is `frontend/dist`:

```
frontend/dist/
├── index.html          # main application
├── assets/             # main application assets
├── images/
└── admin/
    ├── index.html      # System Administrator portal
    ├── assets/         # admin assets (served from /admin/assets)
    └── images/
```

## Routing / SPA behavior

`vercel.json` rewrites (filesystem assets are always served first):

```json
{ "source": "/admin",       "destination": "/admin/index.html" },
{ "source": "/admin/:path*", "destination": "/admin/index.html" },
{ "source": "/(.*)",        "destination": "/index.html" }
```

This keeps `/admin`, `/admin/login`, `/admin/dashboard` and every admin
subroute working on direct navigation and refresh, while all other routes fall
back to the main application.

## Authentication / access control

- All portals use the same backend API (`VITE_API_BASE_URL`, default
  `http://localhost:8000/api/v1`) and the same browser token storage keys
  (`court_access_token` / `court_refresh_token`), giving same-origin SSO.
- Frontend route guards:
  - `/client` requires an authenticated user with the `CLIENT` role.
  - `/legal-official` requires an authenticated staff role.
  - `/admin/*` requires an authenticated system administrator; unauthenticated
    visitors are redirected to `/admin/login` and authenticated non-admins to
    `/admin/unauthorized`.
- **Backend enforcement is the security boundary.** Administrative API routes
  in `backend/app/api/v1/admin.py` require `require_system_admin_account()`
  plus permission checks (`require_permission` / `require_system_permission`).
  A user who manually navigates to an admin URL still gets `403` from the API.

## Repo layout (relevant)

- `frontend/` — main application entry (Vite)
- `portals/admin/` — System Administrator portal source (Vite, base `/admin/`)
- `portals/client/` — client portal source
- `portals/legal-official/` — legal official portal source
- `portals/user-platform/` — user platform source
- `portals/shared/` — shared API/theme/utils
- `scripts/assemble-web.mjs` — combines both builds for deployment
- `vercel.json` — deployment and rewrite configuration

## Optional standalone admin deployment

`portals/admin` can still be deployed on its own (root directory
`portals/admin`). Set `ADMIN_BASE_PATH=/` at build time and use
`portals/admin/vercel.json` for the SPA rewrites. This is optional; the main
deployment already serves the portal at `/admin`.
