# System Overview (Baseline)

## 1. Purpose
HYMAZON CHARTER – Online Law Maker Office (Law Suit Application) is a multi-tenant legal operations platform for Tanzanian legal-service workflows: institution onboarding, client/case management, invoicing/payments, scheduling/meetings, communication, documents/e-signatures, legal research, and administration.

## 2. Intended Users
- **System administrators** (9 roles): platform verification, finance, subscriptions, support, security, compliance/audit, operations.
- **Institution staff/legal officials:** admins, managing partners, advocates, legal officers, receptionists, accountants.
- **Clients:** registered platform users with case access across authorized institutions; may be joint-case participants.
- **Visitors:** become clients after registration.

## 3. Platforms (Confirmed Scope)
- **Included (initial release):** System Administrator web portal; Legal Official Android app; Client Android app; iOS per deployment plan.
- **Excluded (initial release):** Legal Official web application; Client web application. (Note: repo contains portal prototypes; release packaging/access must enforce exclusion.)

## 4. Major Modules
Identity/auth/MFA, institution onboarding/verification, staff/HR workflows, client registry, case management, finance (invoice/payment/refund/disbursement), subscriptions/plans, calendar/meetings, chat/notifications, eOffice/documents, e-signatures, legal research/AI, admin portal, audit/security/compliance, integrations/ops.

## 5. Main Business Workflows
1. Institution registers -> uploads required docs -> system verifies per-document -> approval activates institution.
2. Staff/admin manages clients/cases within institution; category/assignment restrictions enforced.
3. Invoice created (if enabled) -> unpaid does not log case -> verified payment confirms/logs case -> receipt/ledger/audit.
4. Refund requested within 5 working days from payment date -> eligibility/routing/approval -> reversal/record.
5. Client logs in via CRN+OTP/PIN -> views authorized cases across institutions -> participates in meetings/chat/documents.
6. Joint case: multiple clients share case CRN, each has own account/OTP; access scoped to participants.
7. Subscription monthly; expiry -> 10-day grace -> post-grace read-only (detailed grace permissions pending).
8. Calendar booking checks whole-institution conflicts; clients see availability only.

## 6. Existing Architectural Decisions (Verified/Documented)
- FastAPI + SQLAlchemy + Alembic + PostgreSQL target; React/Vite admin frontend; Flutter mobile scaffolds.
- API v1 (`/api/v1`); JWT sessions with revocation; Argon2 passwords; OTP/PIN.
- RBAC permission matrix; tenant/case scoping helpers.
- Local private storage currently; integration adapters planned.
- Audit/security event models and append-only convention.

## 7. Confirmed Requirements
See `docs/SRS.md` section 5 and `docs/OPEN_DECISIONS.md` confirmed list (monthly billing, 10-day grace, mobile+NIN identity match, institution-wide calendar conflicts, banking gateways/platform transaction record, disbursement approval flow, refund 5 working days from payment date, joint-case shared CRN + independent OTP, visitors become clients, TanzLII/NALIS live, native in-house video, English only, TZ data-retention law, no legal-official/client web apps in initial release).

## 8. Unresolved Decisions
Payment provider; grace-period permissions; meeting limits/recording/consent; invitee permissions; public access model/guest identity; holiday calendar; NIN key management/consent/retention operations; TanzLII/NALIS/video agreements. (Details: `docs/OPEN_DECISIONS.md`.)

## 9. Existing Implementation Gaps (Baseline)
- Pre-existing SQLAlchemy mapper blocker (`Document.signature_requests` ambiguous FK) prevents pytest collection.
- Identity model mismatch: `User.client_profile` one-to-one vs required multi-institution client identity.
- No real SMS/email/push/payment/storage/video/AI/TanzLII/NALIS providers.
- MFA/notification/event wiring incomplete; no background queue/retry worker.
- No verified backups/restore tests; no load/perf evidence.
- Web portals exist in repo despite initial-release exclusion.
- Refund working-day uses weekends only (holiday calendar pending).
- Some financial/invite/public-access behaviors implemented as foundations, not fully end-to-end verified.
