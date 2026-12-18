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
