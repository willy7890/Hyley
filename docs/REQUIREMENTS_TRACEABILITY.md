# Requirements Traceability Matrix

## Overview
This document maps all implemented features to their corresponding requirement IDs from the SRS, SDD, and ERD specifications.

## Requirement Categories

### Functional Requirements

| Req ID | Description | Status | Related Files |
|--------|-------------|--------|---------------|
| FR-01 | Administrator portal dashboard with statistics | Planned | frontend/src/pages/Dashboard.tsx |
| FR-02 | Institution management (CRUD operations) | Planned | backend/app/modules/institutions/ |
| FR-03 | Institution verification (Business Licence, NIN, Company Certificate) | Planned | backend/app/modules/verification/ |
| FR-04 | User management with roles and permissions | Planned | backend/app/modules/authentication/ |
| FR-05 | Financial management dashboard | Planned | backend/app/modules/finance/ |
| FR-06 | Subscription management (FREE, COMPACT, ULTIMATE, ENTERPRISE) | Planned | backend/app/modules/subscriptions/ |
| FR-07 | System monitoring dashboard | Planned | backend/app/modules/monitoring/ |
| FR-08 | Security and audit logging | Planned | backend/app/modules/audit/ |
| FR-09 | Support ticket management | Planned | backend/app/modules/support/ |
| FR-10 | Notification management | Planned | backend/app/modules/notifications/ |
| FR-11 | System settings configuration | Planned | backend/app/modules/settings/ |
| FR-12 | Backup and recovery procedures | Planned | backend/app/modules/backup/ |
| FR-13 | Document and file storage | Planned | backend/app/modules/documents/ |
| FR-14 | Centralized API for Flutter applications | Planned | backend/app/api/v1/ |
| FR-15 | Tenant isolation per institution | Planned | backend/app/modules/institutions/ |
| FR-16 | Role-based access control | Planned | backend/app/core/security.py |
| FR-17 | Audit trail and immutable logs | Planned | backend/app/modules/audit/ |
| FR-18 | Payment processing and reconciliation | Planned | backend/app/modules/payments/ |
| FR-19 | Invoice management | Planned | backend/app/modules/invoices/ |
| FR-20 | Search and filtering across entities | Planned | backend/app/modules/law_search/ |

### Non-Functional Requirements

| Req ID | Description | Status |
|--------|-------------|--------|
| NFR-01 | Response latency < 2 seconds for average API calls | Planned |
| NFR-02 | 99.9% uptime SLA | Planned |
| NFR-03 | GDPR-compliant data handling | Planned |
| NFR-04 | Secure password hashing (Argon2id) | Planned |
| NFR-05 | Input validation using Zod/Pydantic | Planned |
| NFR-06 | OpenAPI documentation generation | Planned |
| NFR-07 | PostgreSQL with proper indexing | Planned |
| NFR-08 | Redis caching where justified | Planned |
| NFR-09 | Docker-ready deployment | Planned |
| NFR-10 | Automated CI/CD pipeline | Planned |

### User Roles and Permissions

| Role | Permissions |
|------|-------------|
| SUPER_ADMIN | All permissions across all institutions |
| ADMIN | Institution-specific permissions |
| VIEWER | Read-only access |
| MODERATOR | Verification and review permissions |

### Business Rules

| Rule ID | Description |
|---------|-------------|
| BR-01 | Institution statuses follow: Draft, Pending Verification, Under Review, More Information Required, Approved, Rejected, Suspended |
| BR-02 | Client funds must remain separate from platform revenue |
| BR-03 | Financial records are append-only; corrections use reversals/adjustments |
| BR-04 | System administrators have role-based, audited access |
| BR-05 | A CRN alone must never grant access to confidential information |
| BR-05 | One institution cannot access another institution's confidential records |

### Database Entities

| Entity | Description |
|--------|-------------|
| users | Administrator accounts |
| administrators | Admin profiles |
| admin_roles | Role definitions |
| permissions | Permission definitions |
| role_permissions | Many-to-many relationship |
| institutions | Institution entities |
| institution_documents | Verification documents |
| document_verifications | Verification workflow states |
| institution_staff | Staff members |
| clients | Client entities |
| case_assignments | Case assignments |
| cases | Legal cases |
| case_logs | Case activity logs |
| invoices | Billing invoices |
| payments | Payment records |
| financial_transactions | Ledger entries |
| refunds | Refund requests |
| bank_accounts | Institution bank accounts |
| disbursement_requests | Disbursal requests |
| subscription_plans | Plan definitions |
| plan_limits | Feature limits per plan |
| plan_features | Feature flags per plan |
| institution_subscriptions | Institutional plan assignments |
| subscription_payments | Subscription payment records |
| notifications | Notification templates |
| notification_deliveries | Delivery status tracking |
| support_tickets | Support request tickets |
| support_messages | Ticket conversation messages |
| audit_logs | Immutable audit trail |
| security_events | Security-related events |
| documents | General document storage |
| signature_requests | Electronic signature requests |

### Workflows

| Workflow ID | Description |
|-------------|-------------|
| WR-01 | Institution registration and verification workflow |
| WR-02 | Administrator login and session management |
| WR-03 | Subscription plan enrollment and upgrade |
| WR-04 | Payment processing and reconciliation |
| WR-05 | Document upload and verification workflow |
| WR-06 | Support ticket creation and resolution |
| WR-07 | Notification delivery and failure handling |

### Security Requirements

| Req ID | Description |
|---------|-------------|
| SEC-01 | Centralized authentication |
| SEC-02 | Secure password hashing using Argon2id |
| SEC-03 | Short-lived access tokens |
| SEC-04 | Secure refresh-token rotation and revocation |
| SEC-05 | Role-based access control on every protected operation |
| SEC-06 | Permission checks on every backend operation |
| SEC-07 | Login rate limiting |
| SEC-08 | OTP rate limiting |
| SEC-09 | Input validation and sanitization |
| SEC-10 | SQL injection protection (parameterized queries) |
| SEC-11 | XSS protection |
| SEC-12 | CSRF protection where cookie-based auth requires it |
| SEC-13 | Secure CORS configuration |
| SEC-14 | Secure HTTP headers (Helmet) |
| SEC-15 | File upload validation (size, type) |
| SEC-16 | File access authorization |
| SEC-17 | Audit logging (append-only, protected) |
| SEC-18 | Secrets protection (env vars, secrets manager) |
| SEC-19 | Multi-factor authentication support |
| SEC-20 | Cross-institution data isolation |

### API Requirements

| Req ID | Description |
|---------|-------------|
| API-01 | Base path /api/v1/ |
| API-02 | OpenAPI/Swagger documentation |
| API-03 | JSON request/response schemas |
| API-04 | Pagination support |
| API-05 | Filtering and sorting |
| API-06 | Upload contracts for document endpoints |
| API-07 | Error response format |
| API-08 | Authentication requirements per endpoint |
| API-09 | Permission requirements per endpoint |
| API-10 | WebSocket contracts where specified |

### Acceptance Criteria

| Criteria ID | Description |
|-------------|-------------|
| AC-01 | React app builds without errors |
| AC-02 | FastAPI app starts and connects to PostgreSQL |
| AC-03 | Alembic migrations run successfully |
| AC-04 | Authentication flow works end-to-end |
| AC-05 | Institution creation and verification workflow works |
| AC-06 | Tenant isolation proves one institution cannot access another's records |
| AC-07 | Subscription plan limits are enforced by backend |
| AC-08 | Audit logs are append-only and cannot be altered |
| AC-09 | OpenAPI documentation is generated and accessible |
| AC-10 | Admin dashboard renders with all statistical modules |

### Security Events

| Event Type | Description |
|------------|-------------|
| LOGIN_SUCCESS | Successful administrator login |
| LOGIN_FAILED | Failed login attempt |
| LOGOUT | Administrator logout |
| PERMISSION_DENIED | Unauthorized access attempt |
| ACCOUNT_SUSPENSION | Institution or account suspension |
| DOCUMENT_VERIFICATION | Document verification status change |
| SUBSCRIPTION_CHANGE | Plan upgrade/downgrade |
| PAYMENT_SUCCESS | Successful payment transaction |
| PAYMENT_FAILED | Failed payment transaction |

## Traceability Index

- Every implemented feature must have at least one corresponding Req ID
- No feature should be implemented without a requirement
- Changes to requirements must update this matrix
- Tests must trace back to requirement IDs