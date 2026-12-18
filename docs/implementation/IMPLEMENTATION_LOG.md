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
