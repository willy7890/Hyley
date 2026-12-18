# Project Progress

## Overall
- Project inspected (SRS Page 2 pass): 2026-12-18
- Stack: FastAPI/SQLAlchemy/PostgreSQL backend + React/Vite web portals + Flutter mobile scaffolds.
- Approach: incremental SRS-page compliance; no rebuild.

## SRS Page 2 Status
- Requirements extracted: 30 tracked requirements (see `docs/requirements/REQUIREMENTS_TRACEABILITY.md`).
- Implemented/fixed in this pass:
  - Legal official registration data model/API fields (personal + institutional + NIN hash/mask).
  - Secure verification-document upload (type/size/safe filename/private storage) + submission workflow requiring all 3 mandatory docs.
  - Admin review endpoint for institution registration.
  - Tenant-isolation fixes (chat thread access, client document scoping, explicit institution scope on client list filter).
  - Ledger reversal endpoint (append-only correction pattern).
  - Approval gate applied to additional operational endpoints (invoice/payment/document upload).
  - Basic calendar availability endpoint.
  - SRS page 2 tests added.
- Partially implemented / needs follow-up:
  - Multi-institution client identity model (SRS 2.2.6) — clarification/impact decision needed.
  - Full endpoint audit for approval-gate and tenant scoping.
  - Real object storage (S3), real SMS/email/push providers, search index, API gateway deployment.
  - Staff-specific availability/timezone normalization.
  - UI updates for new registration/review fields and flows.
- Verification:
  - Python syntax compile check: PASS.
  - Pytest: NOT EXECUTED (backend deps/pytest not installed in project venvs).

## Next
- Await next SRS page. Do not implement unrelated features.

## SRS Page 3 Status (2026-12-18)
- Requirements extracted: 24 tracked requirements (see SRS Page 3 section in `docs/requirements/REQUIREMENTS_TRACEABILITY.md`).
- Implemented/fixed in this pass:
  - Institution registration now enters `Pending Verification`, creates inactive registrant staff, and notifies superadmins.
  - Verification document resubmission history added (`DocumentSubmissionVersion`) with versions endpoint; verify statuses aligned to VERIFIED/REJECTED/MORE_INFORMATION_REQUIRED.
  - Institution approval flow now generates unique institution code, activates staff, records approval metadata, and sends in-app notifications.
  - Client registry creation hardened: identity matching by email/phone, ambiguity conflict, existing identity reuse across institutions, court-case-number CRN reuse with joint-client linking, generated CRN when absent, registration notification (no confidential case details).
  - Joint-client case access/listing support added.
  - Client registry correction endpoint added with masked before/after audit and notification.
  - Dashboard litigation/non-litigation counts added and tenant-scoped.
  - Client login hardened against CRN account discovery (generic errors) and CRN OTP initiation endpoint added.
- Verification:
  - Python syntax compile check: PASS.
  - Pytest: NOT EXECUTED (backend deps/pytest not installed in project venvs).
- Remaining blockers/gaps:
  - Real SMS/email delivery + configurable templates + delivery status wiring.
  - Multi-institution client selection + identity-model change (needs approval).
  - PIN attempt limits/recovery/reset and device session management endpoints.
  - Verification officer role separation and full approval-gate audit across all endpoints.

## SRS Page 4 Status (2026-12-18)
- Requirements extracted: 13 tracked requirement groups (A1-A5, B1-B3, C1-C5, D1-D3, E).
- Implemented/fixed in this pass:
  - Client view-level case hide/unhide endpoints + `CaseViewPreference` model (official records unaffected).
  - Client linked-institution profiles endpoint.
  - CRN link request/confirm endpoints (generic responses, OTP hash/expiry/attempt limits, audit/security events).
  - Case-category restriction model + admin get/set endpoints + backend enforcement on case create/update/assign.
  - Minimal account transfer workflow endpoints (request/confirm OTP/accept/reject) with password re-auth and atomic role swap.
  - Additive migration for new tables.
- Verification:
  - Python syntax compile check: PASS.
  - Pytest: NOT EXECUTED (backend deps/pytest not installed in project venvs).
- Remaining gaps:
  - Full SRS-exact joint-client OTP semantics for shared case CRN and multi-institution client identity model.
  - Frontend/UI for link/hide/transfer/category configuration.
  - Per-feature staff permission enforcement wiring.
  - Bulk assignment category enforcement where endpoint exists.
  - Automated tests for all SRS 4 scenarios.

## SRS Page 5 Status (2026-12-18)
- Requirements extracted: 18 tracked requirements (A1-A4, B, C1-C9, D, D1, 5.3 pending).
- Implemented/fixed in this pass:
  - Subscription limit enforcement wired for staff creation (`legal_officers`) and client registration (`clients`).
  - Staff deactivation endpoint (soft deactivation, session revocation, last-admin protection, returns open cases).
  - Open-case listing and reassignment endpoints (active/category validation, audit).
  - Case status transition validation added; assignment transitions to Assigned.
  - Invoice creation links Registered->Invoiced; verified payment links case->Open (idempotent by transaction_id).
- Verification:
  - Python syntax compile check: PASS.
  - Pytest: NOT EXECUTED (backend deps/pytest not installed in project venvs).
- Remaining gaps / blocked:
  - A4 holiday/emergency request workflow + scheduled auto suspension/restoration (no scheduler/worker).
  - Full invitation lifecycle, to-do/return/archival workflows, notifications, and UI wiring.
  - Section 5.3 detailed invoice lifecycle pending next SRS page (not invented).

## SRS Page 5 Continuation (5.3–5.7) Status (2026-12-18)
- Implemented (backend, partial): invoice expiry guard, void/reissue endpoints with audit/permission checks, payment guards for expired/voided/paid invoices, case archive endpoint.
- Not implemented: Send Update workflow (5.4), full calendar/timetable/proposal workflow (5.5), eOffice folder archiving mechanics (5.6), legally-compliant e-signature flow (5.7).
- Verification: Python syntax compile PASS for touched files; pytest NOT EXECUTED (deps unavailable).

## SRS Continuation (5.7 Advanced E-Signatures) Status (2026-12-18)
- Implemented foundation (partial): signature request/signer/field/event models + migration; status machine; subscription gate (Compact/Ultimate/Enterprise, not Free); send captures original SHA-256 checksum; OTP request/verify; sign/decline/void endpoints; append-only event records.
- Not implemented: field placement UI/API workflow, external secure link, signed PDF+certificate generation, reminders/scheduler, in-person signing, real SMS/email delivery, checksum verification endpoint.
- Verification: Python syntax compile PASS; pytest NOT EXECUTED (deps unavailable).
- Dependency: SRS 3.18 branding/seal details not provided.

## SRS Section 7 / 7.1 Status (2026-12-18)
- Audited client mobile scaffold (`mobile/client_app/lib/main.dart`) and backend client-facing endpoints.
- Implemented backend foundations:
  - Case team access invitations (model+migration+endpoints) for SRS 7.1A (secure hashed token, expiry, revoke/disable, audit).
  - Session/device management endpoints for SRS 7.9 (list/revoke/revoke-all, no secrets exposed).
- Not implemented/blocked: most client mobile module UIs, payment checkout/download/share, meeting proposal workflow, notification deep links, channel preferences, refund/ratings, real SMS/email delivery, 7.1B public access (specs missing).
- Verification: Python compile PASS for touched files; pytest and Flutter tests NOT EXECUTED (deps/SDK unavailable).

## SRS 7.1 Continuation + Section 8 (8.1, 8.2) Status (2026-12-18)
- **7.1 Team invitations (hardened):** owner-only management, configurable expiry, single-use token, OTP email verification before access grant (OTP stored hashed; dev OTP only in DEBUG), bulk revoke, institution in-app notifications on add/remove, audit events.
- **7.1 Public access (implemented per supplied SRS):** per-case 5 independent switches default OFF (`updates/chats/calendar/notifications/meetings`), backend read-only public token endpoints with strict filtering; invoices/payments/docs/personal/internal notes/minutes/assignments never exposed. Meeting start requires public-participation warning acknowledgement when enabled.
- **8.1 Admin roles:** 9 system admin roles added to RBAC catalog/seed with least-privilege mappings; `require_system_permission` enforces system-role separation; admin role change requires password re-auth + OTP and is audited.
- **8.2 Dashboard/User Approvals:** dashboard endpoint returns real institutions-by-status/users/clients/cases/subscriptions/revenue-confirmed/system-health/alerts; revenue restricted to authorized financial roles. Verification endpoints system-gated; suspend/restore endpoints + admin UI actions added; document verification workflow preserved.
- **Verification:** `python3 -m py_compile` PASS for touched backend files. Pytest/frontend build not executed (env constraints).
- **Pending/blocked:** Section 16 full permission matrix; real SMS/email delivery; public-access expiry/link UX specs not provided (no duration invented); mobile/web UI for sharing controls; real storage/notification health probes.

## SRS 8.2 Remaining / 8.3 / 8.4 / 9 Status (2026-12-18, targeted)
- **Section 9 (supplied):** plan values updated to SRS 9 (TZS 0/200,000/350,000/custom; legal officials 1/10/50/unlimited; registered clients 1/100/500/custom). Backend limit enforcement supports unlimited/custom sentinel; plan admin create/patch endpoints added (system-gated, audited). Capability matrix beyond supplied fields still incomplete.
- **8.4/financial workflow foundations:** refund request endpoint enforces 5-working-day (Mon-Fri) window and rejects post-window normal refund; institution decision required before reversal authorization; disbursement request/review/settle workflow added with approval + settlement reference checks and audit. No fake gateway/banking settlement.
- **8.3 confidentiality foundation:** `ExceptionalCaseAccessGrant` model/migration/endpoints added (purpose required, audited, metadata scope only).
- **Still blocked/partial:** live gateway integration/callback verification/reconciliation, holiday calendar config, backup/restore evidence, APM/latency/error monitoring, notification templates/delivery provider status, secrets manager integration, full admin UI modules, full privileged-content hardening across all endpoints.
- **Verification:** Python compile PASS for touched backend files; pytest/frontend/Flutter not executed.

## SRS 9 (Complete) / Section 10 (Data Model) Status (2026-12-18)
- **Section 9 matrix:** backend-enforced entitlements added for meetings, invoices (including Compact no-reissue), chat (Free none/Compact internal/Ultimate internal+external/Enterprise full), eOffice library storage (Free none/100MB/1GB/custom), law search, and signatures. Structured upgrade/limit errors returned.
- **Grace/read-only:** 10-day grace after `current_period_end`; after grace, gated write operations blocked as read-only (`SUBSCRIPTION_READ_ONLY`). Existing data preserved.
- **Subscription history:** plan changes preserve old subscription rows (`is_current=false`, superseded) and insert new current row.
- **Section 10 audit/fixes:** no duplicate entity set created; Case CRN scoped unique within institution (`institution_id + case_number`) via model/migration; subscription history constraint relaxed (best-effort migration).
- **Verification:** Python compile PASS on touched files. Pytest/frontend/Flutter not executed.
- **Pending:** gateway-verified activation/renewal payments, concurrency locks for limits, full read-only hardening on every write endpoint, holiday calendar, full 31-entity field-level audit/migrations, identity-match (mobile+NIN) automated tests.
