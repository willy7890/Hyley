# Comprehensive Gap Analysis

**Date:** 2026-12-19  
**Basis:** Repo inspection (code, migrations, tests, docs), consolidated SRS, confirmed decisions.  
**Legend:** Status = CONFIRMED (verified fact), PROPOSED (engineering recommendation), PENDING (stakeholder decision).

## Critical / High Gaps

| Gap ID | System Area | Missing Requirement | Why It Matters | Risk | Recommendation | Priority | Affected Modules | Acceptance Test | Decision Status |
|---|---|---|---|---|---|---|---|---|---|
| GAP-001 | Data Model | One platform client identity across multiple institutions (replace one-to-one `User.client_profile`) | Blocks BR-003/FR-CASE-001; causes duplicate identities or access errors | Critical | Introduce `ClientProfile` + `InstitutionClient` + migrate existing data | P0 | auth, clients, cases, finance, notifications | AT-ID-001/AT-CASE-001 | PROPOSED |
| GAP-002 | Tests/Quality | Fix pre-existing mapper blocker (`Document.signature_requests` ambiguous FK) | Pytest collection fails; cannot verify regressions/acceptance | Critical | Add explicit `foreign_keys`/`back_populates` pairing; add migration-safe model test | P0 | signatures, tests, CI | AT-QA-001 | CONFIRMED finding |
| GAP-003 | Payments | Real banking gateway adapter + signed webhook verification + reconciliation | Financial correctness/fraud risk; BR-005/FR-FIN-004 | Critical | Provider-agnostic gateway service; verify signatures; idempotent webhook store; reconcile jobs | P0 | finance, integrations, audit | AT-PAY-002/003/006 | PROPOSED (provider PENDING) |
| GAP-004 | Security | Secrets manager/KMS, key rotation, encrypted backups/docs at rest | PII/legal/financial exposure | Critical | Integrate secrets manager; envelope encryption for NIN/docs/backups | P0 | core, storage, backups, auth | AT-SEC-001/002 | PROPOSED |
| GAP-005 | Operations | Verified backup/restore drills and RTO/RPO evidence | Data loss/unrecoverable outage | Critical | Automated DB/object backups, restore tests, runbooks, metrics | P0 | ops, DB, storage | AT-OPS-001 | PROPOSED |
| GAP-006 | Tenant Isolation | Exhaustive tenant filters + automated cross-tenant tests for all resources | Confidential data leakage | Critical | Add tenant-scoped query policy/tests for cases/docs/invoices/chats/meetings/notifications | P0 | all APIs | AT-TENANT-001 | PROPOSED |
| GAP-007 | Auth | Complete MFA for staff/admin (enrollment, delivery, recovery, enforcement) | Account takeover risk | High | TOTP/SMS/email OTP enrollment, backup codes, enforced policy by role | P1 | auth, admin, UI | AT-AUTH-001 | PROPOSED |
| GAP-008 | Notifications | Real SMS/email/push providers + background retries/idempotency | Required notifications unreliable | High | Provider adapters, queue worker, templates, delivery status webhooks | P1 | notifications, integrations | AT-NOT-001/002 | PROPOSED |
| GAP-009 | Case/Finance Workflow | End-to-end invoice->verified payment->case logging transaction with callback support | Inconsistent case/financial state | High | Domain service with DB transaction, idempotency keys, audit events | P1 | finance, cases | AT-PAY-001/002/003 | PROPOSED |
| GAP-010 | Refunds | Holiday-aware 5-working-day calculator (Tanzania calendar config) | Wrong refund eligibility | High | Configurable holiday calendar; store calculation basis/audit | P1 | finance, settings | AT-REF-001 | PENDING calendar source |
| GAP-011 | Subscriptions | Grace-period permission policy (what is allowed during 10 days) | Inconsistent enforcement/user harm | High | Stakeholder-approved matrix; implement centralized policy | P1 | subscriptions, all gated writes | AT-SUB-002 | PENDING |
| GAP-012 | Meetings/Video | Native in-house video architecture (signaling/SFU/TURN/auth/recording controls) | SRS requires native video; scheduling alone insufficient | High | Separate video service + secure join tokens + audits | P1 | meetings, integrations | AT-MEET-001 | PROPOSED |
| GAP-013 | Public Access | Guest identity, abuse controls, and case/meeting public access policy | Data leakage/harassment risk | High | Token scope+expiry+rate limit+optional OTP guest verification+audit | P1 | cases, meetings, public APIs | AT-PUB-001 | PENDING |
| GAP-014 | RBAC | Section 16 full permission matrix and endpoint coverage audit | Privilege escalation/denial errors | High | Publish permission matrix; automated authz tests per endpoint | P1 | permissions, all APIs | AT-AUTHZ-001 | PENDING/PROPOSED |
| GAP-015 | Data Lifecycle | Consent/retention/deletion workflows aligned to TZ law | Legal/privacy non-compliance | High | Data classification, retention schedules, deletion/anonymization requests, legal hold | P1 | compliance, DB, admin | AT-PRIV-001 | PROPOSED |

## Medium Gaps

| Gap ID | System Area | Missing Requirement | Why It Matters | Risk | Recommendation | Priority | Affected Modules | Acceptance Test | Decision Status |
|---|---|---|---|---|---|---|---|---|---|
| GAP-016 | Calendar | Race-safe booking (DB constraint/locking) for simultaneous requests | Double booking | Medium | Transaction + exclusion constraint/lock on institution/time slot | P1 | collaboration/calendar | AT-CAL-002 | PROPOSED |
| GAP-017 | Documents | Resumable/chunked uploads, malware scan, file-type validation hardening | Large uploads fail; malware risk | Medium | Chunked upload API + object storage multipart + AV scan queue | P2 | documents/storage | AT-DOC-001 | PROPOSED |
| GAP-018 | Observability | Metrics/tracing/error tracking/SIEM dashboards | Cannot operate/debug securely | Medium | OpenTelemetry + metrics + alerting + audit dashboards | P2 | ops/backend | AT-OPS-002 | PROPOSED |
| GAP-019 | Search/AI | Source-cited legal search and AI safety guardrails | Hallucination/confidentiality risk | Medium | RAG with source citations, no legal-advice claims, redaction/consent checks | P2 | legal search, AI | AT-AI-001 | PROPOSED |
| GAP-020 | UX/Accessibility | Accessibility, low-bandwidth, offline-safe mobile patterns | Poor usability in target context | Medium | WCAG basics, lightweight payloads, explicit sync states | P2 | mobile/web | AT-UX-001 | PROPOSED |
| GAP-021 | Data Model | Missing/partial entities: consent records, data retention, webhook events, background jobs, meeting recordings metadata (if approved) | Incomplete auditability/ops | Medium | Add only justified tables with migrations | P2 | DB | AT-DB-001 | PROPOSED |
| GAP-022 | Release Scope | Enforce no Legal Official/Client web app in initial release packaging | Scope/confidentiality drift | Medium | Deployment config/route guards/artifact separation | P1 | portals/deploy | AT-REL-001 | PROPOSED |
| GAP-023 | Staff Lifecycle | Complete deactivation/transfer/holiday/emergency workflows with approvals | Operational/security gaps | Medium | Workflow states + approvals + session revocation + audit | P2 | admin/staff | AT-HR-001 | PROPOSED |

## Low Gaps / Enhancements

| Gap ID | System Area | Missing Requirement | Why It Matters | Risk | Recommendation | Priority | Affected Modules | Acceptance Test | Decision Status |
|---|---|---|---|---|---|---|---|---|---|
| GAP-024 | Analytics | Admin analytics dashboards (usage/performance/finance ops) | Operational insight | Low | Aggregate metrics with privacy-safe data | P3 | admin/analytics | AT-AN-001 | PROPOSED |
| GAP-025 | Localization | i18n framework scaffolding for future languages | Future expansion | Low | Keep English now; externalize strings | P3 | frontend/mobile | AT-LOC-002 | PROPOSED |
| GAP-026 | Documents | Advanced full-text search/indexing | Productivity | Low | Postgres FTS/OpenSearch later | P3 | docs/search | AT-DOC-002 | PROPOSED |

## Contradictions / Ambiguities (Summary)
| ID | Conflict | Impact | Recommendation | Status |
|---|---|---|---|---|
| CON-001 | Client identity vs CRN identity; joint case shared CRN but independent OTP | Wrong auth/data model | Separate User, ClientProfile, CaseParticipant; shared case CRN only | CONFIRMED decision; implementation PROPOSED |
| CON-002 | Invoice created vs case logged | Premature case activation | Case logs only after verified payment when invoicing enabled | CONFIRMED |
| CON-003 | Subscription expiry vs 10-day grace vs post-grace access | Unclear enforcement | Grace=10 days confirmed; exact permissions pending | PENDING |
| CON-004 | Public access vs confidentiality | Data leakage | Default OFF, case-scoped, no private data, guest controls pending | PENDING/PROPOSED |
| CON-005 | Staff deactivation vs historical records | Access vs audit integrity | Revoke access immediately; preserve records | PROPOSED |
| CON-006 | Admin visibility vs lawyer-client confidentiality | Privilege breach | Exceptional access only with purpose/permission/audit | CONFIRMED/PROPOSED |
| CON-007 | Meeting scheduling vs native video completeness | False readiness claim | Treat video as separate infra project | PROPOSED |
| CON-008 | Web portals in repo vs initial release exclusion | Scope drift | Exclude from release artifacts; do not add features | CONFIRMED scope |
