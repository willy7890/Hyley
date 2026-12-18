# Requirements Traceability Matrix (Consolidated)

## Sources
- Consolidated SRS: `docs/SRS.md`
- ERD: `docs/ERD.md` / `docs/ERD.mmd`
- DB design: `docs/DATABASE_DESIGN.md`
- Open decisions: `docs/OPEN_DECISIONS.md`
- Detailed implementation trace: `docs/requirements/REQUIREMENTS_TRACEABILITY.md`
- Gap analysis: `docs/requirements/GAP_ANALYSIS.md`

## Matrix (Key Requirements)

| Requirement ID | Requirement | SRS Section | ERD Entities | Acceptance Test | Status |
|---|---|---|---|---|---|
| BR-001 | Subscription billing monthly | 5 / 4.8 | SubscriptionPlan, Subscription, SubscriptionPayment | AT-SUB-001 monthly billing/status | Partially implemented |
| BR-002 | 10-day grace period after expiry | 5 / 4.8 | Subscription | AT-SUB-002 grace then read-only | Implemented (gated paths); grace permissions pending |
| BR-003 | Client identity matching = mobile + NIN | 5 / 4.1 | User, ClientProfile, OtpCode | AT-ID-001 duplicate prevention | Partially implemented |
| BR-004 | Calendar conflicts across whole institution | 5 / 4.5 | Meeting, CalendarEvent, MeetingParticipant | AT-CAL-001/002 conflict/race | Implemented (backend check) |
| BR-005 | Banking gateways; platform is transaction record | 5 / 4.3 | Payment, FinancialTransaction, Invoice | AT-PAY-001..004 | Partially implemented; provider pending |
| BR-006 | Disbursement request+docs+account approval | 5 / 4.4 | DisbursementRequest, DisbursementDocument, FinancialTransaction | AT-DIS-001 | Partially implemented |
| BR-007 | Refund deadline 5 working days from payment date | 5 / 4.4 | Refund, Payment, FinancialTransaction | AT-REF-001 | Partially implemented (weekends only) |
| BR-008 | Joint case: shared CRN, each own OTP/account | 5 / 4.2 | Case, CaseParticipant, User, OtpCode | AT-CASE-004/028 | Partially implemented (model gap) |
| BR-009 | Visitors become clients with accounts | 5 / 4.1 | User, ClientProfile, InstitutionClient | AT-REG-001 | Partially implemented |
| BR-010 | TanzLII/NALIS live queries | 5 / 4.7 | LegalSource, LegalSearch, LegalSearchResult | AT-LEGAL-001 | Blocked (agreements/creds) |
| BR-011 | Native in-house video service | 5 / 4.5 | Meeting, MeetingParticipant, MeetingAuditLog | AT-MEET-001 | Blocked (media infra) |
| BR-012 | English only at launch | 5 / 7 | - | AT-LOC-001 | Implemented |
| BR-013 | Data retention follows Tanzanian law | 5 / 6 | AuditLog, FinancialTransaction, ConsentRecord, DataRetentionPolicy | AT-SEC-RET-001 | Partially documented |
| BR-014 | Initial release excludes Legal Official/Client web apps | 5 / 9 | - | AT-REL-001..003 | Not enforced in repo packaging |
| FR-AUTH-001 | Staff/Admin credentials + MFA | 4.1 | User, OtpCode, UserSession | AT-AUTH-001 | Partially implemented |
| FR-AUTH-002 | Client CRN + OTP/PIN | 4.1 | User, OtpCode | AT-AUTH-002 | Implemented (existing) |
| FR-CASE-001 | Client can hold cases across multiple institutions | 4.2 | ClientProfile, InstitutionClient, Case, CaseParticipant | AT-CASE-001 | Partially implemented |
| FR-CASE-003 | Case belongs to one institution; case number unique within institution | 4.2 | Case, Institution | AT-CASE-003 | Implemented (code/migration) |
| FR-FIN-002 | Unpaid invoice does not log case | 4.3 | Invoice, Case | AT-PAY-001 | Implemented (existing flow) |
| FR-FIN-003 | Verified payment logs/activates case | 4.3 | Payment, Invoice, Case, FinancialTransaction | AT-PAY-002 | Implemented (manual verification) |
| FR-FIN-005 | Duplicate payment callbacks idempotent | 4.3 | Payment | AT-PAY-003 | Partially implemented (tx id unique) |
| FR-FIN-006 | Expired invoice reissue preserves history | 4.3 | Invoice, AuditLog | AT-PAY-004 | Implemented |
| FR-FIN-007 | Paid invoice cannot be voided | 4.3 | Invoice | AT-PAY-005 | Implemented |
| NFR-SEC-001 | RBAC on every protected backend operation | 6 | Role, Permission, RolePermission, UserSession | AT-AUTHZ-001 | Partially implemented |
| NFR-SEC-002 | Tenant isolation on every tenant-owned query | 6 | all tenant-owned entities | AT-TENANT-001 | Partially implemented/tests exist |
| NFR-SEC-006 | Financial/audit records append-only | 6 | FinancialTransaction, AuditLog, Refund | AT-FIN-INT-001 | Partially implemented |

## Unresolved Requirements
All items in `docs/OPEN_DECISIONS.md` are unresolved and must not be marked as confirmed: payment provider selection, grace-period permissions, meeting limits/recording, invitee permissions, public meeting access model, holiday calendar, NIN/retention/consent operational details, TanzLII/NALIS/video agreements.

## Additional Register (from SRS Section 13)

| Requirement ID | Requirement | SRS Section | ERD/DB Entities | Acceptance Test | Status |
|---|---|---|---|---|---|
| NFR-SEC-010 | Server-side RBAC + tenant scoping on all protected APIs | SRS 13/6 | Role,Permission,RolePermission,InstitutionMembership,all tenant tables | AT-AUTHZ-001,AT-TENANT-001 | Partially implemented |
| NFR-SEC-011 | Exceptional admin case-content access requires grant/purpose/time/audit | SRS 13/6 | ExceptionalCaseAccessGrant,AuditLog,Case | AT-AUTHZ-002 | Partially implemented |
| FR-DATA-001 | One client identity across multiple institutions | SRS 13/4.2 | User,ClientProfile,InstitutionClient,CaseParticipant | AT-ID-001,AT-CASE-001 | Gap (model mismatch) |
| FR-DATA-002 | Immutable financial/audit/signature records | SRS 13/6 | FinancialTransaction,AuditLog,Payment,Refund,SignatureEvent | AT-FIN-INT-001 | Partial (convention) |
| FR-PAY-010 | Verified/idempotent/reconciled payment webhooks | SRS 13/8 | Payment,WebhookEvent,FinancialTransaction | AT-PAY-003,AT-PAY-006 | Proposed/blocked |
| FR-SUB-010 | Grace-period permissions matrix | SRS 13/11 | Subscription,Institution | AT-SUB-002 | Pending |
| FR-MEET-010 | Meeting limits/recording policy | SRS 13/11 | Meeting,MeetingParticipant,MeetingRecording* | AT-MEET-002 | Pending |
| FR-MEET-011 | Invitee permissions rule | SRS 13/11 | Meeting,MeetingParticipant,CaseAccessInvitation | AT-MEET-003 | Pending |
| FR-PUB-010 | Public access model/guest identity/security | SRS 13/11 | CasePublicAccess,MeetingAccessPolicy,AuditLog | AT-PUB-001 | Pending |
| FR-OPS-001 | Encrypted backups + restore-tested RTO/RPO | SRS 13/7 | Backup/ops (external) | AT-OPS-001 | Proposed |
| FR-REL-001 | Initial release excludes Legal Official/Client web apps | SRS 13/9 | Release packaging | AT-REL-001 | Pending enforcement |
| FR-NOT-010 | No confidential details in SMS/email | SRS 13/4.6 | Notification,NotificationTemplate,NotificationDelivery | AT-NOT-001 | Partially implemented |
