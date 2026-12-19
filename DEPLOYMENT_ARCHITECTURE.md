# Deployment Architecture

## Target (2 frontend deployments)

### 1) Main Application (single Vercel project)
One Vercel project deploys the consolidated Vite app in `portals/main`.

**Public domain (example):** `app.example.com`

**Routes (same domain):**
- `/user-platform` — User Platform (landing, registration, sign-in, embedded workspaces)
- `/legal-official` — Legal Official Portal
- `/client` — Client Portal
- `/` — redirects to `/user-platform`

This consolidates:
- `portals/client`
- `portals/legal-official`
- `portals/user-platform`

Shared code remains in `portals/shared` and is bundled by the main app.

### 2) Admin Application (separate Vercel project)
System Administrator portal remains independent.

**Source:** `frontend/`  
**Public domain (example):** `admin.example.com`  
**Vercel project:** separate project, separate build, separate env vars.

Admin is NOT merged into the main app and not exposed by main-app routes.

## Routing / SPA behavior
- `portals/main/vercel.json` rewrites all paths to `/index.html` (SPA fallback).
- `frontend/vercel.json` rewrites all paths to `/index.html`.
- Main app dispatches by pathname and mounts the selected portal with its own React Router `basename` (`/client`, `/legal-official`, `/user-platform`), preserving deep links/refresh.

## Authentication / access control
- All portals use the same backend API (`VITE_API_BASE_URL`, default `http://localhost:8000/api/v1`) and the same browser token storage keys (shared domain SSO behavior).
- Frontend route guards:
  - `/client` requires authenticated user with `CLIENT` role.
  - `/legal-official` requires authenticated staff role (`INSTITUTION_ADMIN`, `MANAGING_PARTNER`, `ASSOCIATE_ADVOCATE`, `LEGAL_OFFICER`, `RECEPTIONIST`, `ACCOUNTANT`).
  - `/user-platform` workspace routes require matching staff/client role; admin-only users are blocked from user platform login.
- **Backend enforcement is mandatory** (real security boundary): RBAC/tenant checks must reject unauthorized API actions even if a user manually navigates to a route.

## Repo layout (relevant)
- `portals/main/` — consolidated deployment entry (Vercel Project #1)
- `portals/client/` — client portal source (preserved)
- `portals/legal-official/` — legal official portal source (preserved)
- `portals/user-platform/` — user platform source (preserved)
- `portals/shared/` — shared API/theme/utils
- `frontend/` — admin portal (Vercel Project #2)
