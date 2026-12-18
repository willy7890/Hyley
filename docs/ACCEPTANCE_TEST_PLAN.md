# Acceptance Test Plan

## 1. Purpose
Defines acceptance scenarios for core HYMAZON Law Suit Application workflows. Tests must be automated where feasible and report actual results (pass/fail/blocked).

## 2. Test Levels
- **API integration:** FastAPI + DB (pytest).
- **Security/authz:** permission/tenant isolation tests.
- **E2E/UI:** admin portal/mobile smoke flows (when implemented).
- **Ops:** backup restore, migration, load tests (separate environments).

## 3. Core Acceptance Scenarios

### A. Identity, Registration, Auth
| ID | Scenario | Expected Result |
|---|---|---|
| AT-AUTH-001 | Staff/admin login with valid credentials + MFA | MFA challenge required; valid MFA issues session; invalid/expired/reused OTP rejected |
| AT-AUTH-002 | Client CRN + OTP/PIN login | Valid CRN+OTP/PIN succeeds; invalid/expired/reused OTP fails; generic errors do not reveal account existence |
| AT-AUTH-003 | Brute-force/rate limit | Excessive login/OTP attempts rate-limited/temporarily blocked |
| AT-ID-001 | Client identity matching mobile+NIN | Duplicate identity prevented; normalized mobile used; NIN not exposed in responses/logs |
| AT-REG-001 | Visitor registration | Visitor becomes client account with verified identity; no duplicate account |

### B. Tenant Isolation / Multi-Institution
| ID | Scenario | Expected Result |
|---|---|---|
| AT-TENANT-001 | Cross-tenant access attempts | Institution A user cannot read/write Institution B cases/docs/invoices/chats/meetings/notifications |
| AT-CASE-001 | Client with cases in multiple institutions | Client sees only authorized cases; each institution sees only own records |
| AT-CASE-003 | Case belongs to one institution | Case creation/queries enforce single institution ownership |
| AT-CASE-004 | Joint case with multiple clients | Multiple participants access same case; shared case CRN; each client authenticates independently |
| AT-CASE-028 | Independent joint-client auth | Each joint participant uses own OTP/session; one cannot use another's credentials |

### C. Invoices / Payments / Financial Integrity
| ID | Scenario | Expected Result |
|---|---|---|
| AT-PAY-001 | Unpaid invoice when invoicing enabled | Invoice created but case not logged/activated |
| AT-PAY-002 | Verified payment confirmation | Trusted verification marks payment confirmed and logs/activates case; ledger/audit recorded |
| AT-PAY-003 | Duplicate payment callback/reference | Second callback does not create duplicate payment/case/ledger entry |
| AT-PAY-004 | Expired invoice reissue | Authorized reissue creates new payable reference; original history preserved |
| AT-PAY-005 | Void paid invoice | Rejected; paid invoice remains paid |
| AT-FIN-INT-001 | Financial/audit immutability | No hard delete/silent overwrite; reversals/refunds create linked records |
| AT-REF-001 | Refund 5 working days from payment date | Within window routed per workflow; after window rejected from normal refund; holiday calendar rule documented/configured |

### D. Authorization / Staff Lifecycle
| ID | Scenario | Expected Result |
|---|---|---|
| AT-AUTHZ-001 | RBAC endpoint enforcement | Unauthorized role/action denied by backend (403/404) including direct API calls |
| AT-CAT-001 | Unauthorized case category assignment | Blocked on create/assign/transfer/modify |
| AT-HR-001 | Staff deactivation | Sessions/tokens invalidated; new auth denied; historical records preserved |

### E. Calendar / Meetings
| ID | Scenario | Expected Result |
|---|---|---|
| AT-CAL-001 | Institution-wide conflict | Booking conflict across any staff/calendar in institution is rejected |
| AT-CAL-002 | Simultaneous booking race | Only one booking succeeds; no double-booked slot |
| AT-CAL-003 | Blocked date privacy | Client sees unavailable only; no internal reason in API/UI/notifications |
| AT-MEET-001 | Native video meeting access | Authorized participant joins; unauthorized denied; lifecycle/audit recorded (infra-dependent) |

### F. Subscriptions
| ID | Scenario | Expected Result |
|---|---|---|
| AT-SUB-001 | Monthly plan enforcement | Plan limits/features enforced by backend; upgrade prompt/error on limit |
| AT-SUB-002 | Expiry + 10-day grace + post-grace | Grace period starts at expiry; post-grace read-only enforced; no auto data deletion |
| AT-SUB-003 | Expired/suspended subscription writes | Restricted writes blocked; renewal restores per policy |

### G. Documents / Sharing / Notifications
| ID | Scenario | Expected Result |
|---|---|---|
| AT-DOC-001 | Secure document access | Tenant/role/case authorization required; no public link leak; upload limits enforced |
| AT-VER-001 | Per-document verification | Each doc has independent status/reviewer/timestamp; one verification doesn't verify others |
| AT-PUB-001 | Public/case sharing access | Default off; scoped token/case; revocation immediate; no private data exposed |
| AT-NOT-001 | Notification delivery/privacy | In-app/email/SMS/push follow preferences; mandatory security notices always sent; no confidential case details in SMS/email |
| AT-NOT-002 | Retry/idempotency | Duplicate events don't duplicate user-visible notifications; failed deliveries retried safely |

### H. Operations / Release Scope
| ID | Scenario | Expected Result |
|---|---|---|
| AT-OPS-001 | Backup/restore drill | Backup created/encrypted; restore succeeds within documented RTO/RPO targets (evidence required) |
| AT-REL-001 | Initial release scope | No Legal Official/Client web app in release artifacts; System Admin web + mobile apps available |
| AT-QA-001 | Test suite health | Test collection/execution runs without mapper/import blockers; regressions reported |

## 4. Exit Criteria (Initial Release)
- All P0 acceptance tests pass.
- P1 tests pass or have approved mitigations.
- No unresolved critical security/financial/tenant-isolation defects.
- RTO/RPO/backup restore evidenced.
- Stakeholder-pending decisions resolved or explicitly feature-flagged off.
