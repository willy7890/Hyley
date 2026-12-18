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

## SRS Page 3 — Institution Verification, Client Registry, Registry Corrections & Client Login

| Gap | SRS Ref | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|---|
| Registration created Draft and active admin staff immediately | 3.1.1/3.1.4/3.1.9 | Incorrect/partial | Register now sets `Pending Verification`, creates registrant staff as inactive, notifies superadmins, logs security event; approval activates staff and generates institution code | Partially Implemented | `api/v1/institutions.py` register/review |
| No document version/resubmission history | 3.1.2 | Missing | Added `DocumentSubmissionVersion` model and version recording on upload; added versions listing endpoint | Implemented (API/model) | `models/entities.py`, `institutions.py` upload/list versions |
| Document statuses did not match SRS naming | 3.1.2 | Partial | Verify endpoint now sets `VERIFIED/REJECTED/MORE_INFORMATION_REQUIRED`; approval/status checks accept legacy+new | Implemented | `institutions.py` verify_document/review_institution |
| Approval did not generate Institution ID / activate registrant admin role after approval | 3.1.4 | Missing | Approval generates unique `institution_code`, sets approved_at/by, activates staff memberships, sends in-app notifications, audits | Partially Implemented | `institutions.py` review_institution |
| Missing verification notifications for key events | 3.1.5 | Partial | Added in-app notifications for submission/approval/rejection/additional info | Partially Implemented | `institutions.py` |
| Client registry lacked identity matching, issue type, court-case CRN rules, joint client handling | 3.2 | Partial/Missing | Reworked `POST /clients` to match by email/phone only, support existing identities/multi-institution link, enforce ambiguity conflict, create/reuse case by court case number, add joint client, generate CRN when absent, send generic registration notification | Partially Implemented | `api/v1/cases.py` create_client, `models/entities.py` CaseClient |
| Case access didn't include joint clients | 3.2.4 | Missing | Added CaseClient model and included joint-client checks in deps/case listing/my-cases | Implemented | `core/deps.py`, `cases.py` |
| Registry corrections endpoint missing (before/after audit + notification) | 3.3 | Missing | Added `PATCH /api/v1/clients/{client_id}` with tenant/permission checks, masked before/after audit, in-app notification | Partially Implemented | `cases.py` update_client |
| Dashboard not grouped by litigation/non-litigation and leaked global counts | 3.2.6 / 2.2 | Partial | Added tenant-scoped litigation/non-litigation counts and scoped storage/alerts | Implemented | `admin.py` dashboard |
| Client login leaked account existence / weak CRN discovery | 3.4 | Incorrect | Client login now returns generic auth failure; added CRN-based OTP request endpoint with generic response | Partially Implemented | `api/v1/auth.py` |
| OTP/PIN/session hardening incomplete (cooldown, PIN attempt limits, device/session management, recovery) | 3.4.2-3.4.5 | Partial | Kept hashed OTP/PIN, expiry, attempts, rotation/revocation; documented remaining gaps | Partially Implemented | `auth.py`, existing session model |

### Remaining high-priority gaps (Page 3 related)
- Run pytest suite in an environment with dependencies installed.
- Add real SMS/email delivery provider integration and configurable templates; wire NotificationDelivery status updates.
- Implement secure multi-institution client selection (blocked by current one-client-profile auth model).
- Add PIN attempt rate limiting/reset/recovery and device session list/revoke endpoints.
- Persist client address/identification metadata in a secure model (currently not stored / partially accepted).
- Add institution verification officer role/permissions distinct from superadmin.
- Add DB-level RLS/immutability policies for PostgreSQL deployments.

## SRS Page 4 — Multiple Cases/Institutions, Account Transfer, Roles/Permissions

| Gap | SRS Ref | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|---|
| No client case hide/remove-from-view (view-only) | A4 | Missing | Added `CaseViewPreference` model/table and hide/unhide endpoints; filtered hidden cases from client case lists | Implemented (API) | `models/entities.py`, `cases.py` |
| No linked-institution profile listing for client | A3 | Missing | Added `GET /api/v1/clients/me/institutions` | Implemented (API) | `cases.py` |
| No CRN linking workflow | A2 | Missing | Added link request/confirm endpoints with OTP hash/expiry/attempt limits, generic responses, audit/security events | Partially Implemented | `cases.py` |
| Joint-client case access incomplete | A1/A5 | Partial | Existing CaseClient/joint access retained; case lists include joint+hidden filtering | Partially Implemented | `deps.py`, `cases.py` |
| No account transfer workflow | B | Missing | Added `AccountTransferRequest` model/table and request/confirm-otp/accept/reject endpoints with password re-auth, OTP checks, atomic role swap | Partially Implemented | `models/entities.py`, `admin.py` |
| No case-category restrictions on assignments | D2 | Missing | Added `StaffCaseCategory` model/table, admin get/set endpoints, backend enforcement on case create/update/assign | Partially Implemented | `models/entities.py`, `admin.py`, `cases.py` |
| Feature-level per-staff permission config not modeled | D1 | Missing | Added `StaffFeaturePermission` model/table only | Partially Implemented | `models/entities.py` |
| Page 4 tests | E | Missing | Not added/executed due to time/env dependency limits | BLOCKED | test env lacks deps |

## SRS Page 5 — Staff Management, Subscription Gates & Case Workflows

| Gap | SRS Ref | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|---|
| Staff deactivation not implemented; sessions not revoked | A2 | Missing | Added deactivate endpoint (soft inactive, revoke sessions, block last admin, audit, return open cases) | Partially Implemented | `admin.py` |
| Open case reassignment flow missing | A3 | Missing | Added open-cases listing and bulk reassignment endpoint with category/active validation + audit | Partially Implemented | `admin.py` |
| Subscription limits not enforced on staff/client creation | B | Partial | Wired `enforce_limit` into admin user creation and client registration | Partially Implemented | `admin.py`, `cases.py`, `finance.py` |
| Case status transition validation missing | D | Missing | Added allowed status set + transition map validation in case update/assignment | Partially Implemented | `cases.py` |
| Invoice/payment workflow lacked status linkage | C2-C4 | Partial | Invoice creation moves Registered->Invoiced; verified payment moves case to Open (idempotent by tx id) | Partially Implemented | `finance.py` |
| Holiday/emergency requests + auto suspension/restoration | A4 | Missing | Not implemented (no scheduler/job runner) | NOT IMPLEMENTED | repo inspection |
| Section 5.3 detailed invoice lifecycle | 5.3 | Not provided | No invention; marked pending | BLOCKED | SRS page text |

## SRS Page 5 Continuation (5.3–5.7)

| Gap | SRS Ref | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|---|
| Invoice void/reissue/expiry enforcement missing | 5.3 | Partial | Added expiry refresh helper, invoice search/status filter, payment guards for Expired/Voided/Paid, void and reissue endpoints with audit | Partially Implemented | `finance.py` |
| Automatic background expiration job missing | 5.3 A4 | Missing | Not implemented (no scheduler) | Missing | repo inspection |
| Send Update workflow missing | 5.4 | Missing | Not implemented | Missing | no case-update model/API |
| Full calendar scheduling/visibility workflow gaps | 5.5 | Partial | Existing meeting conflict/availability retained | Partially Implemented | `collaboration.py` |
| Case archive endpoint missing | 5.6 | Partial | Added `POST /api/v1/cases/{id}/archive` (Closed->Archived, audit, in-app notification) | Partially Implemented | `cases.py` |
| E-signature is basic placeholder | 5.7 | Partial | Existing endpoints audited; no fake external provider added | Partially Implemented / Blocked for legal compliance | `signatures.py` |

## SRS Continuation — Advanced Electronic Signatures (5.7)

| Gap | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|
| SignatureRequest had only basic fields/statuses | Partial | Extended model with case/requested_by/mode/expiry/checksums/void_reason; added Signer/Field/Event models and migration | Partially Implemented | `models/entities.py`, migration `e1f2a3b4c5d6_*` |
| No status machine / void / send / OTP flow | Partial | Rewrote signatures API with status transitions, send, OTP request/verify, sign, decline, void, events endpoint | Partially Implemented | `api/v1/signatures.py` |
| No subscription gate for signatures | Missing/incorrect | Added `enforce_feature` and plan-code fallback; seed updated (COMPACT includes signatures) | Implemented (foundation) | `finance.py`, `core/seed.py`, `signatures.py` |
| No append-only event/checksum evidence | Missing | Added SignatureEvent table and checksum capture on send/completion placeholders | Partially Implemented | `entities.py`, `signatures.py` |
| Field placement, external links, PDF/certificate generation, reminders, in-person flow | Missing | Not implemented | Missing/Blocked | documented |

## SRS Section 6 — Legal Official Environment (Mobile)

| Gap | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|
| Mobile app is scaffold only (login + 5 basic screens) | Partial | Audited module-by-module; created Section 6 checklist | Partially Implemented | `mobile/legal_official_app/lib/main.dart`, `docs/requirements/SECTION_6_MOBILE_MODULE_CHECKLIST.md` |
| Required modules missing (Invoices, Case Register actions, Case Logs, Meetings, Chat, Staff, Notifications, Calendar, Law Search, Subscription, eOffice, Case Tracker, Support) | Missing | No fake UI/integration added; documented gaps/dependencies | Not Implemented/Blocked | code inspection |
| Android/iOS runtime verification | Unknown | Could not run (Flutter SDK not installed) | Blocked | `flutter` not found |

## SRS Section 7 — Client Environment (Mobile) / 7.1

| Gap | Status Before | Action Taken | Status After | Evidence |
|---|---|---|---|---|
| Team case-access invitation workflow missing | Missing | Added `CaseAccessInvitation` model, migration, and backend endpoints (create/list/accept/revoke/disable) with audit and token hash/expiry | Partially Implemented | `models/entities.py`, `migrations/versions/f2a3b4c5d6e7_*`, `cases.py` |
| Session/device management endpoints missing | Partial | Added `/auth/sessions` list, revoke one, revoke all (no secrets) | Partially Implemented | `auth.py` |
| Client mobile modules mostly scaffold-only | Partial/Missing | Audited and documented; no fake Flutter features added | Partial/Missing | `mobile/client_app/lib/main.dart`, Section 7 checklist |
| Limited public access (7.1B) specs missing | Unknown | Inspected; no public endpoint added | Blocked/Pending | no public case route |
