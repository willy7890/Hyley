# Vercel Deployment Guide

## Project A: Main App (Client + Legal Official + User Platform)
Create **one** Vercel project.

- **Repository:** this repo
- **Root Directory:** `portals/main`
- **Framework Preset:** Vite
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js:** use a version compatible with Vite/React deps (18+ recommended; 20+ preferred)

### Environment variables (Main App)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes (non-local) | Backend API base URL, e.g. `https://api.example.com/api/v1` |

No secret keys should be placed in frontend env vars.

### SPA rewrite
`portals/main/vercel.json` includes:
```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```
This ensures direct navigation/refresh works for `/client/*`, `/legal-official/*`, `/user-platform/*`.

## Project B: Admin App (System Administrator)
Create a **separate** Vercel project.

- **Repository:** this repo
- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

### Environment variables (Admin App)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes (non-local) | Backend API base URL, e.g. `https://api.example.com/api/v1` |
| `VITE_ENV` | Optional | Environment label (e.g. `production`) |

No secret keys should be placed in frontend env vars.

## Local verification
Main app:
```bash
cd portals/main
npm install
npm run build
npm run preview
```

Admin app:
```bash
cd frontend
npm install
npm run build
npm run preview
```

## Manual Vercel steps (remaining)
1. Create Vercel Project A with root `portals/main`; set `VITE_API_BASE_URL`; assign `app.example.com`.
2. Create Vercel Project B with root `frontend`; set `VITE_API_BASE_URL` (+ optional `VITE_ENV`); assign `admin.example.com`.
3. Confirm backend CORS allows both frontend domains.
4. Verify deep links and auth flows on deployed domains.
