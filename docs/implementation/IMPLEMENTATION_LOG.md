# Implementation Log (Cumulative)

## 2026-12-18 — SRS Page 2 Processing

### Scope
Processed SRS Page 2 only: system overview verification, multi-institution isolation, design principles, legal official registration/authentication workflow.

### Code changes
- `backend/app/models/entities.py`
  - Added Institution registration/applicant fields: `applicant_full_name`, `applicant_phone`, `applicant_email`, `applicant_nin_hash`, `applicant_nin_masked`, `business_licence_details`, `company_registration_details`, `professional_credentials`.
- `backend/app/schemas/__init__.py`
  - Extended `InstitutionCreate`/`InstitutionUpdate`/`InstitutionOut` for SRS 3.1 fields; masked NIN only in output.
- `backend/app/api/v1/institutions.py`
  - Registration now stores applicant/institution details; NIN hashed+masked only (raw NIN not stored/returned/audited).
  - Added secure verification document upload endpoint (`POST /institutions/{id}/documents/upload`) with MIME/size/empty validation and safe server-generated filename in private storage.
  - Added registration submission endpoint (`POST /institutions/{id}/submit`) enforcing required fields + all 3 mandatory docs.
  - Added admin institution review endpoint (`POST /verification/institutions/{id}/review`).
  - Tightened legacy verification-doc metadata endpoint (path traversal guard) and expanded status transitions.
- `backend/app/api/v1/collaboration.py`
  - Added thread access resolver (`_get_accessible_thread`) and enforced it for thread message listing and sending.
  - Restricted client document listing to own-case client-visible documents; case_id filter validates case access.
  - Added calendar availability endpoint (`GET /collaboration/calendar/availability`).
  - Added approval gate on document upload.
- `backend/app/api/v1/cases.py`
  - Added explicit `institution_scope` when filtering clients by `institution_id`.
- `backend/app/api/v1/finance.py`
  - Added append-only ledger reversal endpoint (`POST /finance/ledger/{transaction_id}/reverse`).
  - Added approval gate for invoice creation and payment verification.
- `backend/migrations/versions/b7c1d2e3f4a5_srs_page2_registration_fields.py`
  - Alembic migration adding new Institution registration columns (safe column-existence checks).
- `backend/tests/test_srs_page2.py`
  - Added tests for registration workflow/mandatory docs, cross-tenant chat thread access denial, client document isolation, ledger reversal append-only behavior.

### Tests executed
- `python3 -m py_compile backend/app/models/entities.py backend/app/schemas/__init__.py backend/app/api/v1/institutions.py backend/app/api/v1/collaboration.py backend/app/api/v1/cases.py backend/app/api/v1/finance.py backend/app/core/deps.py backend/tests/test_srs_page2.py` ✅ PASS
- `pytest` (backend tests) ❌ NOT EXECUTED — `pytest` module/deps not installed in `backend/venv` or `./.venv`; system python has pytest but not project deps.

### Assumptions / decisions
- No SRS/SDD v1.0 files found; requirements taken from user-provided SRS page 2.
- "API Gateway" treated as deployment/infrastructure concern; centralized FastAPI `/api/v1` remains the single backend API surface.
- Calendar availability uses simplified weekday 09:00-17:00 UTC slot generation excluding meeting conflicts; staff-specific availability model not yet present.
- Multi-institution client identity (SRS 2.2.6) flagged as model/auth impact requiring clarification.

### Risks / follow-ups
- New tests and existing backend tests must be run in a proper dependency environment.
- Registration endpoint now requires `admin_password` (security hardening); confirm compatibility with existing callers.
- Need dedicated secure admin download endpoint for institution verification documents.

## 2026-12-18 — SRS Page 3 Processing

### Scope
Processed SRS Page 3 only: institution verification workflow, client registry/identity matching/CRN rules, registry corrections/audit, and client login security hardening.

### Code changes
- `backend/app/models/entities.py`
  - Added `Institution.institution_code`, `approved_at`, `approved_by`.
  - Added `DocumentSubmissionVersion` for verification document resubmission history.
  - Added `CaseClient` joint-client association table.
- `backend/app/core/deps.py`
  - `can_access_case` now allows joint clients via `CaseClient`.
- `backend/app/api/v1/institutions.py`
  - Registration now creates `Pending Verification` institution, creates inactive registrant staff, notifies superadmins, records security event.
  - Verification document upload preserves prior submissions in `DocumentSubmissionVersion` (no overwrite) and resets current review state.
  - Added document version history endpoint.
  - Review/verify flow supports VERIFIED/REJECTED/MORE_INFORMATION_REQUIRED statuses, approval generates institution code, activates staff, notifies users, audits decisions.
- `backend/app/api/v1/cases.py`
  - Reworked client registration: identifier-based matching (email/phone), ambiguous conflict rejection, existing-user/institution linkage, issue type, court-case-number CRN reuse with joint-client linking, generated CRN for non-court cases, generic registration notification, transaction conflict handling.
  - Added `PATCH /api/v1/clients/{client_id}` for registry corrections with masked before/after audit and notification.
  - Client list supports search; client case queries include joint cases.
- `backend/app/api/v1/admin.py`
  - Dashboard counts scoped by tenant and grouped by litigation/non-litigation.
- `backend/app/api/v1/auth.py`
  - Client login uses generic authentication failures (no CRN account discovery).
  - Added `POST /api/v1/auth/client/otp/request` generic CRN OTP initiation endpoint.
- `backend/app/schemas/__init__.py`
  - Extended `ClientCreate` (optional email, issue/court case fields) and added `ClientUpdate`.
- `backend/migrations/versions/c8d2e3f4a5b6_srs_page3_verification_registry.py`
  - Additive migration for institution approval fields, document version history table, case_clients table.

### Tests executed
- `python3 -m py_compile backend/app/models/entities.py backend/app/api/v1/institutions.py backend/app/api/v1/cases.py backend/app/api/v1/auth.py backend/app/api/v1/admin.py backend/app/core/deps.py backend/app/schemas/__init__.py backend/migrations/versions/c8d2e3f4a5b6_srs_page3_verification_registry.py` ✅ PASS
- `pytest` (backend tests) ❌ NOT EXECUTED — project dependencies/pytest not installed in venvs in this environment.

### Assumptions / risks
- "Institution workspace" treated as approved tenant access to existing platform resources (no separate workspace table).
- Case `case_number` remains globally unique in schema (stricter than institution-unique); code enforces institution-scoped reuse logic.
- SMS/email delivery providers are not integrated; in-app notifications are recorded.
- Multi-institution client selection remains blocked by existing one-client-profile auth model.

## 2026-12-18 — SRS Page 4 Processing

### Scope
Processed SRS Page 4 only: multiple cases/institutions client linkage, case view hide/unhide, account transfer, and case-category/permission groundwork.

### Code changes
- `backend/app/models/entities.py`
  - Added `CaseViewPreference`, `AccountTransferRequest`, `StaffCaseCategory`, `StaffFeaturePermission` models.
- `backend/app/api/v1/cases.py`
  - Filtered hidden case-view preferences from client case lists.
  - Added client endpoints: `GET /clients/me/institutions`, `POST /clients/me/cases/{id}/hide`, `POST /clients/me/cases/{id}/unhide`, `POST /clients/me/link-crn/request`, `POST /clients/me/link-crn/confirm`.
  - Added backend case-category enforcement helper and applied to case create/update/assign.
- `backend/app/api/v1/admin.py`
  - Added staff case-category get/set endpoints.
  - Added minimal account transfer endpoints (request/confirm OTP/accept/reject) with password re-auth, OTP expiry/attempt checks, atomic role swap, audit and in-app notifications.
- `backend/migrations/versions/d9e3f4a5b6c7_srs_page4_transfer_categories_case_view.py`
  - Additive migration for new tables.

### Tests executed
- `python3 -m py_compile backend/app/models/entities.py backend/app/api/v1/cases.py backend/app/api/v1/admin.py backend/app/api/v1/auth.py backend/app/core/deps.py backend/migrations/versions/d9e3f4a5b6c7_srs_page4_transfer_categories_case_view.py` ✅ PASS
- `pytest` ❌ NOT EXECUTED (project deps/pytest unavailable in venvs).

### Assumptions / risks
- Link-CRN OTP is verified against the authenticated user's contact for safety/no-disclosure; SRS wording about "contact registered for that CRN" needs clarification for multi-party cases.
- Account transfer is minimal backend workflow (no external SMS/email delivery, no UI).
- Per-staff feature-permission table added but not yet enforced in permission dependency.

## 2026-12-18 — SRS Page 5 Processing

### Scope
Processed SRS Page 5 only: staff management/deactivation/reassignment basics, subscription gate wiring, case workflow/status transition hardening, and minimal invoice-payment-case linkage.

### Code changes
- `backend/app/api/v1/admin.py`
  - Wired subscription `legal_officers` limit check into staff creation.
  - Added staff deactivation endpoint (soft deactivation, session revocation, last-admin protection, open-case report).
  - Added open-case listing and reassignment endpoints with active/category validation and audit.
- `backend/app/api/v1/cases.py`
  - Wired subscription `clients` limit check into client registration.
  - Added case status transition validation (`ALLOWED_CASE_STATUSES` / `ALLOWED_CASE_TRANSITIONS`).
  - Assignment now transitions eligible cases to `Assigned`.
- `backend/app/api/v1/finance.py`
  - Invoice creation transitions linked Registered case to `Invoiced`.
  - Verified payment transitions linked case to `Open` (idempotent path preserved by transaction_id uniqueness).

### Tests executed
- `python3 -m py_compile backend/app/api/v1/admin.py backend/app/api/v1/cases.py backend/app/api/v1/finance.py backend/app/api/v1/institutions.py backend/app/core/deps.py backend/app/models/entities.py` ✅ PASS
- `pytest` ❌ NOT EXECUTED (project deps/pytest unavailable in venvs).

### Not implemented / blocked
- A4 holiday/emergency requests and automatic suspension/restoration (no scheduler/worker model in repo).
- Full Section 5.3 invoice lifecycle (not provided; intentionally not invented).

## 2026-12-18 — SRS Page 5 Continuation (5.3–5.7)

### Code changes
- `backend/app/api/v1/finance.py`
  - Added invoice expiry refresh helper (30-day/ due_at rule), status/search filtering.
  - Payment now rejects Expired/Voided/Paid invoices and keeps idempotent transaction handling.
  - Added `POST /finance/invoices/{id}/void` (reason required, cannot void Paid, audited).
  - Added `POST /finance/invoices/{id}/reissue` (expired/voided only, new reference, audits old/new reference).
- `backend/app/api/v1/cases.py`
  - Added `POST /cases/{id}/archive` for Closed->Archived transition with audit and in-app client notification.

### Tests executed
- `python3 -m py_compile backend/app/api/v1/finance.py backend/app/api/v1/cases.py backend/app/api/v1/signatures.py` ✅ PASS
- `pytest` ❌ NOT EXECUTED (project deps/pytest unavailable in venvs).

### Not implemented / blocked
- 5.3 background expiry scheduler/job, print/download/share artifacts, strict Accountant-only role gate.
- 5.4 Send Update workflow (model/API/UI/notifications/attachments/response tracking).
- 5.5 full calendar views, weekly timetable, cross-entity institution-wide reservation model, proposal/confirmation workflow.
- 5.6 eOffice folder structure/storage moves and automatic closure notifications in all paths.
- 5.7 legally-compliant cryptographic e-signature (no fake implementation added).

## 2026-12-18 — SRS Continuation (Advanced Electronic Signatures 5.7)

### Code changes
- `backend/app/models/entities.py` — extended `SignatureRequest`; added `SignatureSigner`, `SignatureField`, `SignatureEvent` models.
- `backend/app/api/v1/signatures.py` — rewrote with status machine, subscription gating, send/checksum capture, OTP request/verify, sequential-order check, sign/decline/void, events listing.
- `backend/app/api/v1/finance.py` — added `enforce_feature()` (signatures blocked on Free; allowed on Compact/Ultimate/Enterprise by feature/plan fallback).
- `backend/app/core/seed.py` — corrected plan features so COMPACT includes signatures.
- `backend/migrations/versions/e1f2a3b4c5d6_srs57_signature_foundation.py` — additive migration for signature tables/columns.

### Tests executed
- `python3 -m py_compile backend/app/api/v1/signatures.py backend/app/models/entities.py backend/app/core/seed.py backend/app/api/v1/finance.py backend/migrations/versions/e1f2a3b4c5d6_srs57_signature_foundation.py` ✅ PASS
- `pytest` ❌ NOT EXECUTED (project deps/pytest unavailable in venvs).

### Limitations
- No PDF field placement/rendering UI, no signed PDF/certificate generation, no real SMS/email provider, no external secure signing link endpoints, no reminder scheduler, no in-person signing workflow, no checksum verification endpoint. No legal-compliance claim.

## 2026-12-18 — SRS Section 6 (Legal Official Mobile) Audit

### Scope
Audited Section 6 requirements against existing Legal Official mobile scaffold and backend capabilities.

### Code changes
- No mobile/backend production code changed in this pass (no Flutter SDK available to build/test; avoiding fake/non-functional UI claims).

### Evidence inspected
- `mobile/legal_official_app/lib/main.dart` (only Dart source present): login, home shell, dashboard, cases list, clients list, messages placeholder, more/logout/theme.
- Backend endpoint inventory from prior passes (auth/cases/finance/collaboration/admin etc.).

### Tests executed
- `flutter --version` ❌ NOT EXECUTED (Flutter not installed in environment).
- No mobile unit/widget/integration tests run.

### Outcome
- Created module-by-module checklist: `docs/requirements/SECTION_6_MOBILE_MODULE_CHECKLIST.md`.
- Documented Section 6 as largely not implemented/blocked for mobile runtime and external integrations.

## 2026-12-18 — SRS Section 7 (Client Environment Mobile) / 7.1

### Code changes
- `backend/app/models/entities.py` — added `CaseAccessInvitation` model.
- `backend/app/api/v1/cases.py` — added case team-invite endpoints (list/create/accept/revoke/disable) with hashed token, expiry, case scoping, audit records.
- `backend/app/api/v1/auth.py` — added session/device management endpoints (`GET /auth/sessions`, revoke one, revoke all).
- `backend/migrations/versions/f2a3b4c5d6e7_srs71_case_access_invites.py` — additive migration for case access invitations.

### Tests executed
- `python3 -m py_compile backend/app/models/entities.py backend/app/api/v1/cases.py backend/app/api/v1/auth.py backend/migrations/versions/f2a3b4c5d6e7_srs71_case_access_invites.py` ✅ PASS
- `pytest` ❌ NOT EXECUTED (project deps/pytest unavailable in venvs).
- Flutter tests/build ❌ NOT EXECUTED (Flutter SDK not installed).

### Notes
- Email delivery for invitations is not integrated; API returns token for controlled/testing use but does not claim email sent.
- 7.1B limited public access intentionally not implemented (specs missing).
- Client mobile app remains scaffold-level for most Section 7 modules.

## 2026-12-18 — SRS 7.1 Continuation + Section 8 (8.1, 8.2 Dashboard/User Approvals)

### Scope
- Implemented only requested SRS continuation: Section 7.1 additions (invite management/security/default restrictions + public access controls) and Section 8.1/8.2 (Dashboard + User Approvals/Institution Verification). Did not implement other 8.2 modules.

### Code changes
- `backend/app/models/entities.py` — extended `CaseAccessInvitation` with OTP/token-used fields; added `CasePublicAccess` (5 independent default-OFF switches + public token); added `User.system_admin_role_code`.
- `backend/app/core/config.py` — added `CASE_INVITE_EXPIRY_HOURS` (configurable invite expiry).
- `backend/app/core/permissions.py` — added 9 SRS 8.1 system administrative role codes and least-privilege mappings; added `is_system_admin_role` helper.
- `backend/app/core/deps.py` — loaded `system_admin_role_code` into principals; added `require_system_permission` to prevent institution-role escalation into system admin actions.
- `backend/app/api/v1/cases.py` — hardened team invites (owner-only management, configurable expiry, single-use token, OTP issuance/verification before access, bulk revoke, institution notifications, masked emails, audit). Added case public-access config endpoints and read-only public token endpoints with strict field filtering.
- `backend/app/api/v1/collaboration.py` — added meeting public-participation warning/start acknowledgement endpoints.
- `backend/app/api/v1/admin.py` — upgraded dashboard to real metrics (institutions by status/users/clients/cases/subscriptions/revenue confirmed-only/system health/alerts); added protected admin role-change request/confirm (password reauth + OTP + audit); blocked system-role assignment via normal create-user flow.
- `backend/app/api/v1/institutions.py` — added suspend/restore endpoints (system-permission gated, audit+notification); tightened verification/review endpoints to system permission.
- `backend/app/api/v1/router.py` — registered public case-access router.
- `backend/migrations/versions/g3b4c5d6e7f8_srs71b_public_access_and_invite_security.py` — additive migration for invite security fields, `case_public_access`, and `users.system_admin_role_code`.
- `frontend/src/pages/Dashboard.tsx` — displays SRS 8.2 dashboard metrics (including clients/subscriptions/revenue/health/alerts).
- `frontend/src/pages/Verification.tsx` — added suspend/restore actions.

### Tests / verification
- `python3 -m py_compile backend/app/core/config.py backend/app/core/permissions.py backend/app/core/deps.py backend/app/models/entities.py backend/app/api/v1/admin.py backend/app/api/v1/cases.py backend/app/api/v1/collaboration.py backend/app/api/v1/institutions.py backend/app/api/v1/router.py backend/migrations/versions/g3b4c5d6e7f8_srs71b_public_access_and_invite_security.py` — PASS.
- Pytest / frontend build / Flutter tests — NOT EXECUTED (pytest deps unavailable in env; frontend build not run in this pass).

### Limitations / pending
- Section 16 permission matrix details remain pending; least-privilege defaults applied.
- No real SMS/email delivery for OTP/invite links (dev OTP/token only in DEBUG+development; no fake delivery).
- Public access has no expiry/duration because SRS did not specify; token-based access implemented minimally.
- No mobile/web UI for team-invite management or public-access toggles.
- System health probes only DB directly; storage/notification probes reported as unknown.

## 2026-12-18 — SRS 8.2 Remaining / 8.3 / 8.4 / 9 (targeted backend foundations)

### Code changes
- `backend/app/core/seed.py` — updated plan seed to SRS 9 supplied values (TZS monthly price 0/200000/350000/custom sentinel; legal officials 1/10/50/unlimited; registered clients 1/100/500/custom). Existing feature rows preserved (capability matrix otherwise incomplete).
- `backend/app/api/v1/finance.py` — updated DEFAULT_LIMITS/enforce_limit (SRS 9, custom/unlimited handling); added system-gated/audited subscription plan create/patch endpoints; added refund request/decision/reversal workflow endpoints (5 Mon-Fri working-day window, holiday calendar dependency documented, no fake gateway execution) and disbursement request/review/settle workflow endpoints (approval + settlement reference required).
- `backend/app/models/entities.py` — added `ExceptionalCaseAccessGrant`; extended `Refund` and `DisbursementRequest` workflow fields.
- `backend/app/api/v1/admin.py` — added exceptional-access grant/list/revoke endpoints (purpose required, audited, metadata scope only).
- `backend/migrations/versions/h4c5d6e7f8g9_srs83_84_refund_disbursement_exceptional_access.py` — additive migration for exceptional access and refund/disbursement workflow fields.

### Tests / verification
- `python3 -m py_compile backend/app/models/entities.py backend/app/api/v1/finance.py backend/app/api/v1/admin.py backend/app/api/v1/cases.py backend/app/api/v1/collaboration.py backend/app/core/permissions.py backend/app/core/deps.py backend/app/core/seed.py backend/app/core/config.py backend/migrations/versions/g3b4c5d6e7f8_srs71b_public_access_and_invite_security.py backend/migrations/versions/h4c5d6e7f8g9_srs83_84_refund_disbursement_exceptional_access.py` — PASS.
- Pytest/frontend/Flutter — NOT EXECUTED.

### Blocked / not implemented
- No live banking gateway, reconciliation jobs, or real refund/disbursement settlement confirmation.
- Holiday calendar not configured; working-day calculation excludes weekends only (documented).
- No full performance/APM/backup/notification-template/secrets-manager/admin UI modules.
- SRS 9 capability matrix beyond supplied fields remains incomplete.

## 2026-12-18 — SRS 9 (Complete) / Section 10 (Data Model) targeted pass

### Code changes
- `backend/app/api/v1/finance.py` — completed SRS 9 backend entitlements: plan feature matrix (meetings/invoices/invoice_reissue/chat internal+external/law_search/signatures/eOffice), eOffice storage byte limits, subscription grace-period/read-only state (`get_subscription_state`, `enforce_subscription_writable`), structured limit/feature errors, invoice feature gates, subscription history preservation on plan change (`is_current`).
- `backend/app/api/v1/collaboration.py` — enforced meetings entitlement, chat internal/external mode, and eOffice storage limit on uploads.
- `backend/app/api/v1/admin.py` — enforced law-search feature gate for institution context.
- `backend/app/models/entities.py` — Case CRN uniqueness scoped to institution (`institution_id`,`case_number`); InstitutionSubscription `is_current` and non-unique institution_id for historical rows.
- `backend/migrations/versions/i5d6e7f8g9h0_srs10_case_subscription_integrity.py` — best-effort migration for subscription history/CRN uniqueness scope.

### Tests / verification
- `python3 -m py_compile backend/app/api/v1/finance.py backend/app/api/v1/collaboration.py backend/app/api/v1/admin.py backend/app/models/entities.py backend/migrations/versions/i5d6e7f8g9h0_srs10_case_subscription_integrity.py` — PASS.
- Pytest/frontend/Flutter — NOT EXECUTED.

### Notes / gaps
- Paid-plan activation is not tied to verified gateway payment confirmation (no gateway integration).
- Read-only enforcement is applied on gated feature/limit paths; a full write-endpoint audit is still needed.
- External chat classification uses a conservative heuristic (client/published context).
- CRN constraint migration is best-effort due cross-DB constraint-name differences.

## 2026-12-19 — Environment recovery, migration correctness, and executable acceptance tests

### Context
The local PostgreSQL instance was down (stale `postmaster.pid` for PID 3402, now reused by an unrelated
shell) and the database was only at the initial Alembic revision, so backend login/registration could not
be exercised end to end.

### Environment / data changes
- Recovered PostgreSQL (`~/Library/Application Support/Postgres/var-18`, port **5434**) by removing the
  stale `postmaster.pid` after confirming no postmaster owned that data directory, then starting with
  `pg_ctl ... -o "-p 5434"`. `/health/` now reports `{"status":"healthy","checks":{"database":"ok"}}`.
- Applied the outstanding migration chain: `9248ace0362f -> j6e7f8g9h0i1` (head). DB was previously
  missing `users.system_admin_role_code` and all SRS page 2/3/4, signature, invite, refund/disbursement,
  SRS 10 and SRS 11/12 objects.

### Code fixes
- `backend/app/models/entities.py` — `Document.signature_requests` now declares
  `foreign_keys="SignatureRequest.document_id"` (two FK paths to `documents` made mapper configuration
  fail, which turned every request into a 500).
- `backend/migrations/versions/i5d6e7f8g9h0_srs10_case_subscription_integrity.py` — constraint drops are
  now existence-checked (`pg_constraint` lookup / inspector fallback) instead of `try/except: pass`.
  Dropping a non-existent constraint aborts a Postgres transaction, so the swallowed error previously
  made `alembic upgrade` fail with a misleading `InFailedSqlTransaction`; also removed a `::regclass`
  bind that SQLAlchemy's `text()` parser mis-read (now `to_regclass(:tbl)`).
- `backend/tests/conftest.py` — autouse fixture clears the module-level login/OTP rate limiter state
  between tests. The limiter is a process-wide singleton, so earlier tests' attempts caused later tests
  to fail with 429 (a test-isolation defect, not a product defect); production limits are unchanged.
- `backend/tests/test_srs_page2.py` — registration now asserts `Pending Verification` (SRS 3.1.1, the
  behaviour set in a later pass) instead of the superseded `Draft`; error-shape assertion no longer
  dereferences a non-existent `error.details` key.
- `backend/tests/test_auth.py` — added `test_login_rate_limit` (10 attempts/5 min → 429) so the throttle
  is verified rather than only suppressed in tests.

### Verification (executed)
- `python3 -m pytest backend/tests -q` → **15 passed** (repeat run: 15 passed). Previously the suite was
  blocked by the mapper error.
- Live API acceptance sweep against `localhost:8000` with the recovered DB:
  wrong password → **401**; valid login → **200 + MFA challenge**; MFA step → **200 token**;
  `/auth/me` → **200 `["INSTITUTION_ADMIN"]`**; malformed registration → **422 with field details**;
  duplicate CRN → **409**; OTP request → **200 `dev_code`**; client OTP login → **200**;
  client `/auth/me` → **200 `["CLIENT"]` / `client_web`** (role data required for portal routing);
  CORS preflight **and** real POST from `http://localhost:3005` → `access-control-allow-origin` present;
  `/health/` → **200 healthy**.
- `portals/main` and `frontend`: `npx tsc --noEmit` → exit 0; `npx vite build` → success.

### Notes / gaps
- Flutter tests still blocked (no Flutter SDK); no Vercel deployment performed.
- `docs/API_CONTRACT.md` documents an `{"error":{...}}` envelope, but FastAPI `HTTPException` responses
  still return `{"detail":...}` (both frontends read `detail`). Left unchanged to avoid a breaking API
  change; flagged as a contract cleanup item.
- Institution status after registration is `Pending Verification` while formal document submission moves
  it to `Submitted`; if stakeholders want a true `Draft` draft-then-submit step, that is a decision to
  record in `docs/OPEN_DECISIONS.md`.
