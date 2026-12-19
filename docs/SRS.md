# Software Requirements Specification (SRS)
## Law Suit Application (Sibary Innovation)

**Version:** 1.0 (Consolidated)  
**Date:** 2026-12-19  
**Status:** Consolidated from supplied SRS sections and confirmed decisions; unresolved items listed in `docs/OPEN_DECISIONS.md`.

## 1. Introduction
### 1.1 Purpose
This SRS defines the functional, security, data, integration, and non-functional requirements for the Law Suit Application, a multi-tenant legal case management platform for institutions, legal officials/staff, clients, and system administrators.

### 1.2 Scope
The platform supports institution onboarding/verification, client and case management, invoicing/payments, meetings/calendar/chat/notifications, documents/eOffice/signatures, legal research, subscription management, audit/security, and administration. Initial release scope excludes Legal Official and Client web applications (Section 16).

### 1.3 Definitions
- **CRN:** Client/case reference number used for case identification/access context; for joint cases the shared case CRN is used.
- **Tenant/Institution:** An approved organization using the platform; data is isolated by institution.
- **Grace period:** 10-day period after subscription expiry (details pending).
- **Working day:** Monday–Friday excluding configured public holidays (holiday calendar pending).

## 2. Product Overview
- **Backend:** FastAPI/SQLAlchemy/PostgreSQL (existing stack).
- **Admin Web:** System Administrator portal.
- **Mobile:** Android (and iOS per deployment plan) for Legal Officials and Clients.
- **Storage:** Private document storage; cloud adapter planned.
- **Integrations:** Banking payment gateways, SMS/email/push, native in-house video, TanzLII/NALIS (live), AI (controlled), secrets/monitoring.

## 3. User Classes and Roles
| Role class | Description |
|---|---|
| System Admin roles | Super Administrator, System Administrator, Institution Verification Officer, Financial Administrator, Subscription/Billing Officer, Technical Support Officer, Security Administrator, Compliance/Audit Officer, Customer Relationship Officer (least-privilege; Section 16 pending matrix). |
| Institution roles | Institution Admin, Managing Partner, Associate Advocate, Legal Officer, Receptionist, Accountant, etc. |
| Client | Registered client with platform identity; may have cases across institutions; joint-case participant. |
| Visitor | Unregistered user; becomes Client after registration/verification. |

## 4. Functional Requirements (Consolidated)

### 4.1 Identity, Registration, Authentication
- **FR-AUTH-001:** Staff/Admin login uses credentials plus MFA.
- **FR-AUTH-002:** Client login uses CRN plus OTP or authorized PIN flow.
- **FR-AUTH-003:** OTPs expire, are single-use, rate-limited, and protected against brute force.
- **FR-AUTH-004:** Sessions/tokens can be revoked; refresh tokens rotate.
- **FR-AUTH-005:** Client identity matching uses mobile number and NIN together; normalize mobile; protect NIN.
- **FR-AUTH-006:** Duplicate client identities must be prevented/detected safely.
- **FR-AUTH-007:** Joint-case clients share one case CRN but each has independent account and OTP.

### 4.2 Institution/Client/Case Management
- **FR-CASE-001:** One client platform identity may be associated with multiple institutions.
- **FR-CASE-002:** Each institution maintains independent case records and sees only its own records.
- **FR-CASE-003:** A case belongs to exactly one institution and has a case number/CRN unique within that institution.
- **FR-CASE-004:** A client may have multiple cases across institutions.
- **FR-CASE-005:** One case may have multiple clients (joint case) via CaseParticipant; each has independent login.
- **FR-CASE-006:** Authorized case sharing/invitations are case-scoped and revocable.
- **FR-CASE-007:** Public access is case-scoped, disabled by default, and limited to explicitly enabled areas; no private docs/notes/payments/personal data.

### 4.3 Invoicing and Payments
- **FR-FIN-001:** Invoices are institution/case scoped and include Pending/Paid/Expired/Reissued/Voided lifecycle.
- **FR-FIN-002:** When invoicing is enabled, unpaid invoice creation must not log/activate case.
- **FR-FIN-003:** Case is logged/activated automatically only after successful verified payment confirmation.
- **FR-FIN-004:** Payment confirmation comes from trusted banking gateway callback/verification or authorized financial verification; frontend success is not confirmation.
- **FR-FIN-005:** Payment callbacks are idempotent; duplicate callbacks must not create duplicate cases/payments.
- **FR-FIN-006:** Expired invoices may be reissued by authorized staff; original history preserved.
- **FR-FIN-007:** Paid invoices cannot be voided.
- **FR-FIN-008:** Financial records are append-only; corrections/reversals are linked records.

### 4.4 Refunds and Disbursements
- **FR-REF-001:** Refund requests allowed within 5 working days from payment date.
- **FR-REF-002:** Post-window requests do not enter normal refund process; disputes follow policy.
- **FR-REF-003:** Reversal executes only after required institution approval and verified gateway/refund process.
- **FR-DIS-001:** Disbursement requires request + supporting docs + review + receiving-account approval + settlement recording.

### 4.5 Calendar/Meetings
- **FR-CAL-001:** Calendar conflicts checked across whole institution.
- **FR-CAL-002:** Booking/proposal/confirmation validates conflicts transactionally; no double-booking.
- **FR-CAL-003:** Clients see availability/unavailability only; internal blocked reasons hidden.
- **FR-MEET-001:** Native in-house video service for meetings (infrastructure dependent).
- **FR-MEET-002:** Meeting access requires authorization; public/guest access decisions pending.

### 4.6 Notifications
- **FR-NOT-001:** In-app/email/SMS/push channels supported by architecture; SMS/email must not expose confidential details.
- **FR-NOT-002:** Notification preferences per category; security/account-critical notifications cannot be disabled.
- **FR-NOT-003:** Delivery status tracked; retries idempotent.

### 4.7 Documents/Signatures/Legal Search
- **FR-DOC-001:** Documents private, tenant-scoped, authorized access only.
- **FR-DOC-002:** Each verification document has independent verification status, reviewer, timestamp.
- **FR-SIGN-001:** E-signature workflow requires identity/intent/audit/integrity evidence (foundation present).
- **FR-LEGAL-001:** TanzLII and NALIS queried live through authorized integrations (agreements pending).

### 4.8 Subscription
- **FR-SUB-001:** Monthly prepaid billing.
- **FR-SUB-002:** Plans: Free/Compact/Ultimate/Enterprise with SRS 9 matrix values.
- **FR-SUB-003:** Backend-enforced limits/feature gates.
- **FR-SUB-004:** After expiry, 10-day grace period; after grace, read-only restriction per approved policy (grace operations pending).
- **FR-SUB-005:** No automatic data deletion on expiry.

## 5. Business Rules
- **BR-001:** Monthly subscription billing.
- **BR-002:** Grace period is 10 days after expiry.
- **BR-003:** Client identity matching uses mobile number + NIN.
- **BR-004:** Calendar conflicts are institution-wide.
- **BR-005:** Banking gateways used; platform is transaction record.
- **BR-006:** Disbursement = request + supporting docs + account approval.
- **BR-007:** Refund deadline = 5 working days from payment date.
- **BR-008:** Joint-case clients share CRN; each has own OTP/account.
- **BR-009:** Visitors become clients with accounts.
- **BR-010:** TanzLII/NALIS live queries.
- **BR-011:** Native in-house video service.
- **BR-012:** English only at launch.
- **BR-013:** Data retention follows applicable Tanzanian data protection law.
- **BR-014:** Initial release excludes Legal Official and Client web apps.

## 6. Security and Data Protection
- **NFR-SEC-001:** RBAC enforced on every protected backend operation.
- **NFR-SEC-002:** Tenant isolation on every tenant-owned query; tenant from server-side auth context.
- **NFR-SEC-003:** TLS in production; encryption at rest for sensitive data/backups where infrastructure supports.
- **NFR-SEC-004:** Secrets in env/secrets manager; never hardcoded.
- **NFR-SEC-005:** Audit logs capture actor, tenant, action, resource, timestamp, IP, status, metadata; no secrets/OTPs/passwords logged.
- **NFR-SEC-006:** Audit/financial records immutable (no silent overwrite/delete).
- **NFR-SEC-007:** NIN/PII minimized, masked, protected.

## 7. Non-Functional Requirements
- **NFR-PERF-001:** Paginated/filterable APIs; indexed hot queries; background jobs for heavy tasks.
- **NFR-AVAIL-001:** Backups encrypted/retained; RTO/RPO defined and tested (targets proposed, not achieved).
- **NFR-USAB-001:** Simple client UX, clear errors, accessible forms.
- **NFR-LOC-001:** English only; TZS; UTC storage with timezone display.
- **NFR-COMP-001:** Supported browser/mobile versions documented by actual deployment targets.
- **NFR-MAINT-001:** Modular services, v1 APIs, migrations, tests, OpenAPI docs.

## 8. External Integrations
- Payment gateway (provider pending) - webhooks, verification, idempotency, reconciliation.
- SMS/Email/Push providers - configurable adapters.
- Cloud storage - signed/private access.
- Native in-house video - signaling/media infrastructure.
- TanzLII/NALIS - authorized live access.
- AI provider - controlled, no autonomous legal/financial approvals.

## 9. Implementation Phases / Release
- Phase 1: Requirements/architecture.
- Phase 2: Backend foundation/security.
- Phase 3: System Admin portal.
- Phase 4: Legal Official Android app.
- Phase 5: Client Android app.
- Phase 6: Integrations/testing.
- Phase 7: Deployment/maintenance.
**Initial release excludes Legal Official and Client web apps.**

## 10. Acceptance Criteria (Summary)
Acceptance tests must cover: multi-institution client access; tenant isolation; joint cases with independent auth; unpaid invoice does not log case; verified payment logs case; duplicate callback idempotency; reissue preserves history; paid invoice not voidable; category authorization; staff deactivation immediate; blocked-reason privacy; institution-wide calendar conflict/race safety; subscription grace 10 days/read-only after grace; plan limit enforcement; financial/audit immutability; refund 5 working days from payment date; disbursement approval workflow; visitor registration; mobile+NIN matching; release scope exclusions.

## 11. Outstanding Decisions
See `docs/OPEN_DECISIONS.md` (payment provider, grace-period permissions, meeting limits/recording, invitee permissions, public access, holiday calendar, retention/consent details, external agreements).

## 12. Assumptions and Dependencies
- External provider credentials/agreements unavailable in repo.
- Existing repo is authoritative codebase; this SRS consolidates supplied requirements.
- Some implementation gaps remain (see traceability/progress docs).

## 13. Requirements Register (Additional / Clarified)
Status labels: **CONFIRMED** (stakeholder-confirmed), **PROPOSED** (engineering recommendation), **PENDING** (stakeholder decision needed).

| ID | Requirement | Status | Acceptance Test |
|---|---|---|---|
| NFR-SEC-010 | All protected APIs must enforce server-side RBAC and tenant scoping; no UI-only enforcement. | CONFIRMED/PROPOSED control | AT-AUTHZ-001, AT-TENANT-001 |
| NFR-SEC-011 | Privileged admin access to case content requires documented exceptional access grant, purpose, time scope, and audit. | CONFIRMED | AT-AUTHZ-002 |
| FR-DATA-001 | Client identity model must support one client across multiple institutions without duplicate identity records. | CONFIRMED need / PROPOSED design | AT-ID-001, AT-CASE-001 |
| FR-DATA-002 | Case, invoice, payment, refund, disbursement, audit, and signature records must be immutable; corrections are linked reversal/adjustment records. | CONFIRMED | AT-FIN-INT-001 |
| FR-PAY-010 | Payment gateway webhooks/callbacks must be signature-verified, idempotent, and reconciled. | PROPOSED (provider PENDING) | AT-PAY-003, AT-PAY-006 |
| FR-SUB-010 | Grace-period permissions matrix (allowed/blocked operations during 10 days) must be stakeholder-approved and centrally enforced. | PENDING | AT-SUB-002 |
| FR-MEET-010 | Meeting participant limits, recording policy/consent/retention/access must be stakeholder-approved before implementation. | PENDING | AT-MEET-002 |
| FR-MEET-011 | Invitee permissions (invite others/change settings/remove client) must be explicitly approved and backend-enforced. | PENDING | AT-MEET-003 |
| FR-PUB-010 | Public access model (shareable link/case lookup/guest identity verification) and security controls must be approved before enablement. | PENDING | AT-PUB-001 |
| FR-OPS-001 | Backups must be encrypted and restore-tested; RTO/RPO targets documented and evidenced. | PROPOSED | AT-OPS-001 |
| FR-REL-001 | Initial release artifacts must exclude Legal Official and Client web apps; admin web + mobile apps only. | CONFIRMED | AT-REL-001 |
| FR-NOT-010 | SMS/email must not contain confidential case/financial details; use generic secure notifications. | CONFIRMED | AT-NOT-001 |

## 14. Contradictions and Ambiguities (to resolve)
- **Client identity vs CRN:** CRN is case/reference access context; client identity is a person account. Joint cases share case CRN but each participant has independent user identity/OTP (CONFIRMED). Data model must reflect this.
- **Invoice vs case logging:** Unpaid invoice does not log case when invoicing enabled; verified payment logs case (CONFIRMED).
- **Subscription grace period:** 10 days confirmed; permissions during grace not confirmed (PENDING).
- **Public access vs confidentiality:** public access must be default-off, case-scoped, and exclude private/confidential data; mechanism pending.
- **Admin visibility vs lawyer-client confidentiality:** admins do not get automatic privileged content access (CONFIRMED).
- **Portal prototypes vs release scope:** repo contains client/legal web portals but initial release excludes them (CONFIRMED scope).

## 15. Data Model Gaps (Summary)
- Add/normalize: `ClientProfile`, `InstitutionClient`, consent/retention records, webhook event store, background jobs, holiday calendar, meeting recording metadata (only if approved), integration configs, notification templates/deliveries operational fields.
- Enforce constraints: case number unique per institution, one current subscription per institution, idempotent payment provider reference/event IDs, immutable audit/financial rows.
