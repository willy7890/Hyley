# Gap Analysis (Cumulative)

## SRS Page 2 — System Overview, Multi-Institution Isolation, Design Principles, Registration & Authentication

### Evidence inspected
- Backend: `backend/app/main.py`, `core/deps.py`, `core/permissions.py`, `core/security.py`, `api/v1/auth.py`, `api/v1/institutions.py`, `api/v1/cases.py`, `api/v1/collaboration.py`, `api/v1/finance.py`, `api/v1/admin.py`, `models/entities.py`, `schemas/__init__.py`, migrations, tests.
- Docs: `docs/ARCHITECTURE.md`, `docs/GAP_ANALYSIS.md` (legacy), `docs/IMPLEMENTATION_STATUS.md`, `docs/REQUIREMENTS_TRACEABILITY.md` (legacy).

### Gaps found and actions

| Gap | SRS Ref | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|---|
| Legal official registration missing required personal/institution fields and NIN handling | 3.1 | Missing/Partial | Added applicant/institution registration fields to model/schema/register endpoint; NIN hashed+masked only | Implemented (API/model) | `models/entities.py` Institution fields; `schemas/__init__.py` InstitutionCreate/Out; `api/v1/institutions.py` register |
| Mandatory 3 verification docs not enforced before submission | 3.1 | Missing | Added secure multipart upload endpoint and submit endpoint requiring all 3 doc types + required fields | Partially Implemented | `POST /api/v1/institutions/{id}/documents/upload`, `POST /api/v1/institutions/{id}/submit` |
| Verification doc upload endpoint accepted raw storage_key without file validation | 3.1 | Incorrect/unsafe | Kept legacy endpoint for compatibility but added path traversal guard; added validated upload endpoint | Partially Implemented | `institutions.py` register_verification_document + upload_verification_document |
| Registration workflow statuses incomplete / no explicit submit/review transitions | 3.1 | Partial | Expanded VALID_STATUSES; added submit endpoint and admin review endpoint; adjusted verify transitions | Implemented | `institutions.py` VALID_STATUSES, submit_institution_registration, review_institution |
| Admin review of submitted registrations/docs not fully explicit | 3.1 | Partial | Added institution review action endpoint; kept document verification endpoint | Implemented | `POST /api/v1/verification/institutions/{id}/review` |
| Cross-tenant thread message access possible by thread ID | 2.2 / 2.3C | Missing control | Added thread access resolver and enforced in thread messages/send message | Implemented | `collaboration.py` `_get_accessible_thread`, patched endpoints |
| Clients could list client-visible docs across cases in same institution | 2.2 / 2.3C | Partial | Restricted client document listing to own-case documents; case_id filter now validates case access | Implemented | `collaboration.py` list_documents |
| Client list endpoint accepted institution_id without explicit scope call | 2.2 | Partial | Added `institution_scope` when institution_id filter is provided | Implemented | `cases.py` list_clients |
| Financial corrections lacked reversal mechanism | 2.3B | Partial | Added append-only reversal endpoint creating reversal ledger entry | Implemented (minimal) | `POST /api/v1/finance/ledger/{transaction_id}/reverse` |
| Operational endpoints missing approval gate | 3.1 / workflow safety | Partial | Applied `require_approved_institution` to invoice/payment/document upload flows (existing on case/client/meeting/logs) | Partially Implemented | `finance.py`, `collaboration.py` |
| Scheduling availability endpoint missing; client slot visibility not exposed | 2.3D | Missing | Added `/calendar/availability` with busy slots + simple available slots and conflict-aware generation | Partially Implemented | `collaboration.py` calendar_availability |
| Client linked to multiple institutions may be constrained by current identity model | 2.2.6 | Risk/Gap | Documented only; no schema/auth change made | BLOCKED (needs clarification/impact decision) | `entities.py` User.client_profile uselist=False, deps role loading |
| Real API gateway / push-SMS-email providers / S3 / search index | 2.1 | Missing/infra | Not implemented (out of minimal scope / needs infra decisions) | MISSING | repo inspection |

### Remaining high-priority gaps (Page 2 related)
- Execute new/existing tests in an environment with backend dependencies installed (pytest unavailable in venvs here).
- Add secure download endpoint for institution verification documents (admin-only) and tighten registration-document access rules.
- Audit all remaining endpoints for `require_approved_institution` and tenant scoping (signatures, admin operations, support, notifications, finance reads where needed).
- Decide/implement multi-institution client identity model (SRS 2.2.6) without breaking existing auth.
- Add DB-level immutability controls (triggers/policies) for audit_logs/financial_transactions where PostgreSQL is used.
- Expand scheduling to staff-specific availability and timezone normalization policy.
