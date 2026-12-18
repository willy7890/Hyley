# Implementation Status (incremental)

## Phase 1 — Audit
- Completed. See `docs/GAP_ANALYSIS.md`.
- **SRS v1.0 / SDD v1.0 were not found** in the repository/Desktop. Work is based on the master prompt + existing derived docs.

## Phase 2–3 — Gaps / contracts
- Gap report created.
- Centralized API contract extended in code (`/api/v1/*`) and reflected by FastAPI OpenAPI.
- RBAC matrix implemented in `backend/app/core/permissions.py`.
- Tenant/case isolation implemented in `backend/app/core/deps.py`.

## Phase 4 — Centralized FastAPI backend (foundation, real)
Implemented (working, tests passing):
- Auth: email/password login, CRN+OTP client login, OTP rate limiting, refresh-token rotation, logout, `/me`, PIN set.
- RBAC + tenant isolation + case-level access checks.
- Institutions: register/list/get/update, verification documents, verification actions.
- Clients/cases: client registry, case create/list/get/update, logs (internal vs published), assignment, sharing, case tracker (published-only).
- Finance: invoices, payment verification (idempotent transaction_id), append-only financial ledger, subscription plans/mine/upgrade with plan-limit helper.
- Collaboration: secure document upload/download (private storage, authorized access), chat messages/threads, meetings, calendar, notifications (read/mark read).
- Admin/support/search: dashboard stats, users, roles, audit logs, security events, support tickets/messages, law search (authorized scope).
- Seed: roles/permissions/subscription plans on startup.
- Migration: initial Alembic migration creates full schema from metadata.
- Tests: `backend/tests` (10 passed) covering auth, refresh rotation, OTP rate limit, tenant isolation, case access, client visibility of internal notes.

Not yet complete (next):
- Full staff management endpoints/UI for every role workflow.
- Real SMS/email OTP delivery provider (dev returns code in development only).
- S3/object-storage adapter (local private storage used now; interface-ready).
- Full eOffice/signature/law-search AI integrations (endpoints/placeholders present where appropriate).
- More endpoint/integration tests and Postgres-backed CI run.

## Phase 5 — Legal Official Web Portal (new)
- Created `portals/legal-official/` (Vite+React+TS).
- Upwork-inspired shared theme (`portals/shared/src/theme.css`).
- Real API integration via shared client (`@shared/api/client`).
- Pages: login, dashboard, clients, cases, tracker, records/documents, invoices, calendar/meetings, messages, staff/roles, law search, subscription, notifications, support, settings.
- Build passes (`npm run build`).

## Phase 6 — Client Web Portal (new)
- Created `portals/client/` (Vite+React+TS).
- CRN + OTP login (+ optional PIN) wired to backend.
- Pages: dashboard, my cases, case tracker (published only), invoices, messages, meetings, documents (authorized), notifications, support, settings.
- Build passes (`npm run build`).

## Phase 7 — Admin Portal
- Existing `frontend/` preserved; build passes.
- Still uses some mock/placeholder data in parts; needs wiring to new backend endpoints.

## Phase 8 — Legal Official Flutter Android App (scaffolded)
- Created `mobile/legal_official_app/` + shared `mobile/packages/court_api/`.
- Real Dart API client, theme, login, dashboard/cases/clients/messages/more screens wired to backend endpoints.
- Flutter SDK was not installed in this environment; run `flutter create .` then `flutter pub get` / `flutter run` (see `mobile/README.md`).

## Phase 9 — Client Flutter Android App (scaffolded)
- Created `mobile/client_app/`.
- CRN+OTP+PIN login, dashboard, my cases/tracker, messages, invoices/meetings/notifications/documents/support screens.
- Same backend and same account identity as web.

## Phase 10–11 — Integration / release
- Pending. Next: run all services together, add Postgres migration run, add CI, generate Flutter platform files on a machine with Flutter SDK, produce release builds.
