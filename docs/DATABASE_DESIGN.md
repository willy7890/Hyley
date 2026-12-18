# Database Design Specification

## Overview
PostgreSQL 15+ with SQLAlchemy 2.x ORM. All UUID identifiers. Row-level security for tenant isolation. Alembic for migrations.

## Entity Relationship Diagram (ERD)

### Core Entities and Relationships

```
┌─────────────────────┐      ┌──────────────────────┐
│   users             │      │   administrators     │
│   (id, email,       │      │   (id, user_id,      │
│    password,        │      │    institution_id,   │
│    is_active,       │      │    role_id,          │
│    last_login_at)   │      │    is_active)        │
└─────────────────────┘      └──────────────────────┘
        │                            │
        │ 1:n                      │:1
        │                            │
        ▼                            ▼
┌─────────────────────┐      ┌──────────────────────┐
│   admin_roles       │      │   role_permissions   │
│   (id, name,        │      │   (id, role_id,       │
│    description,      │      │    permission_id)    │
│    is_system)       │      └──────────────────────┘
└─────────────────────┘               │
        │ 1:n                         │:1
        │                               │
        ▼                               │
┌─────────────────────┐      ┌──────────────────────┐
│   permissions       │      │   institutions       │
│   (id, name,        │      │   (id, name,          │
│    code,             │      │    crn,              │
│    description)     │      │    status,           │
└─────────────────────┘      │    subscription_tier │
                              │    created_at,       │
                              │    updated_at        │
                              └──────────────────────┘
                               │    │
                               │    │1:n
                               │    │
                               ▼    │
                        ┌─────────────────────┐
                        │   institution_staff │
                        │   (id, institution_ │
                        │    id, user_id,     │
                        │    role,            │
                        │    is_active,       │
                        │    created_at)      │
                        └─────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   clients            │
                        │   (id, name,         │
                        │    institution_id,   │
                        │    email,            │
                        │    status,           │
                        │    created_at)       │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   cases              │
                        │   (id, title,        │
                        │    description,       │
                        │    institution_id,    │
                        │    status,            │
                        │    assigned_to,       │
                        │    created_at)        │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   case_logs          │
                        │   (id, case_id,      │
                        │    action,            │
                        │    actor,             │
                        │    details,           │
                        │    created_at)        │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   invoices           │
                        │   (id, institution_id│
                        │    number,            │
                        │    amount,            │
                        │    status,            │
                        │    issue_date,        │
                        │    due_date,          │
                        │    paid_at)           │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   payments           │
                        │   (id, invoice_id,   │
                        │    amount,            │
                        │    status,            │
                        │    payment_method,    │
                        │    transaction_id,    │
                        │    created_at)        │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   financial_transactions │
                        │   (id, type,          │
                        │    amount,             │
                        │    status,             │
                        │    related_type,       │
                        │    related_id,         │
                        │    institution_id,     │
                        │    description,        │
                        │    created_at)         │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   refunds            │
                        │   (id, payment_id,   │
                        │    amount,            │
                        │    reason,            │
                        │    status,            │
                        │    processed_at,      │
                        │    created_at)        │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   disbursement_requests │
                        │   (id, institution_id│
                        │    amount,            │
                        │    status,            │
                        │    bank_account_id,   │
                        │    reason,            │
                        │    created_at,        │
                        │    processed_at)      │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   subscription_plans │
                        │   (id, name,          │
                        │    description,        │
                        │    price,              │
                        │    billing_cycle,      │
                        │    features,           │
                        │    limits,             │
                        │    is_active)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   institution_subscriptions │
                        │   (id, institution_id,   │
                        │    plan_id,               │
                        │    status,                │
                        │    current_period_start │
                        │    current_period_end,    │
                        │    cancel_at_period_end)  │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   subscription_payments │
                        │   (id, subscription_id│
                        │    amount,              │
                        │    status,              │
                        │    payment_method,      │
                        │    transaction_id,      │
                        │    created_at)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   notifications      │
                        │   (id, title,          │
                        │    message,             │
                        │    type,                │
                        │    related_type,        │
                        │    related_id,          │
                        │    institution_id,      │
                        │    created_at)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   notification_deliveries │
                        │   (id, notification_id│
                        │    status,              │
                        │    delivered_at,        │
                        │    provider_response,   │
                        │    created_at)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   support_tickets     │
                        │   (id, title,          │
                        │    description,         │
                        │    priority,            │
                        │    status,              │
                        │    institution_id,      │
                        │    assigned_to,         │
                        │    created_at,          │
                        │    resolved_at)         │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   support_messages    │
                        │   (id, ticket_id,      │
                        │    sender_type,         │
                        │    sender_id,           │
                        │    content,             │
                        │    created_at)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   audit_logs          │
                        │   (id, entity_type,    │
                        │    entity_id,           │
                        │    action,              │
                        │    actor,               │
                        │    details,             │
                        │    ip_address,          │
                        │    timestamp,           │
                        │    institution_id)      │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   security_events     │
                        │   (id, event_type,     │
                        │    user_id,             │
                        │    institution_id,      │
                        │    details,             │
                        │    timestamp,           │
                        │    severity)            │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   documents           │
                        │   (id, title,          │
                        │    key,                 │
                        │    storage_type,        │
                        │    institution_id,      │
                        │    uploaded_by,         │
                        │    created_at,          │
                        │    updated_at)          │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   signature_requests  │
                        │   (id, document_id,    │
                        │    signer_email,        │
                        │    status,              │
                        │    created_at,          │
                        │    signed_at)           │
                        └──────────────────────┘
                               │
                               │1:n
                               │
                               ▼
                        ┌──────────────────────┐
                        │   meetings            │
                        │   (id, title,          │
                        │    description,         │
                        │    institution_id,      │
                        │    start_time,          │
                        │    end_time,            │
                        │    created_at)          │
                        └──────────────────────┘
```

## Entity Details

### users
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| email | VARCHAR(255) | NOT NULL, UNIQUE | Login email |
| password | VARCHAR(255) | NOT NULL | Argon2id hash |
| is_active | BOOLEAN | DEFAULT true | Account status |
| last_login_at | TIMESTAMP | | Last login timestamp |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### administrators
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| user_id | UUID | FK → users.id, UNIQUE | Linked user account |
| institution_id | UUID | FK → institutions.id | Institution scope |
| role_id | UUID | FK → admin_roles.id | Assigned role |
| is_active | BOOLEAN | DEFAULT true | Account status |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### admin_roles
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| name | VARCHAR(50) | NOT NULL, UNIQUE | Role name |
| description | TEXT | | Role description |
| is_system | BOOLEAN | DEFAULT false | System role (cannot be deleted) |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### permissions
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| name | VARCHAR(100) | NOT NULL | Human-readable name |
| code | VARCHAR(50) | NOT NULL, UNIQUE | Machine-readable code |
| description | TEXT | | Permission description |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### role_permissions
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| role_id | UUID | FK → admin_roles.id | Role |
| permission_id | UUID | FK → permissions.id | Permission |
| _constraint_ | UNIQUE(role_id, permission_id) | Ensures no duplicates |

### institutions
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| name | VARCHAR(255) | NOT NULL | Institution name |
| crn | VARCHAR(50) | NOT NULL, UNIQUE | Corporate Registration Number |
| status | VARCHAR(20) | DEFAULT 'Draft' | Draft, Pending Verification, Under Review, More Information Required, Approved, Rejected, Suspended |
| subscription_tier | VARCHAR(20) | DEFAULT 'FREE' | FREE, COMPACT, ULTIMATE, ENTERPRISE |
| storage_used | BIGINT | DEFAULT 0 | Storage in bytes |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### institution_documents
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| document_type | VARCHAR(50) | NOT NULL | Business Licence, NIN, Company Certificate, etc. |
| storage_key | VARCHAR(500) | NOT NULL | Cloud storage reference |
| verification_status | VARCHAR(30) | DEFAULT 'Pending' | Pending, Approved, Rejected, More Information Required |
| rejection_reason | TEXT | | Reason for rejection |
| verified_by | UUID | FK → administrators.id | Reviewer |
| verified_at | TIMESTAMP | | Verification timestamp |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### institution_staff
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| user_id | UUID | FK → users.id | Associated user |
| role | VARCHAR(50) | | Staff role (admin, lawyer, secretary, etc.) |
| is_active | BOOLEAN | DEFAULT true | Active status |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### clients
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| name | VARCHAR(255) | NOT NULL | Client name |
| email | VARCHAR(255) | NOT NULL, UNIQUE within institution | Email address |
| phone | VARCHAR(50) | | Phone number |
| status | VARCHAR(20) | DEFAULT 'Active' | Active, Suspended |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### cases
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| title | VARCHAR(500) | NOT NULL | Case title |
| description | TEXT | | Case description |
| status | VARCHAR(30) | DEFAULT 'Open' | Open, Closed, On Hold, Archived |
| assigned_to | UUID | FK → administrators.id | Assigned administrator |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### case_logs
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| case_id | UUID | FK → cases.id | Related case |
| action | VARCHAR(100) | NOT NULL | Action performed |
| actor | UUID | FK → administrators.id | Who performed the action |
| details | JSONB | | Additional details |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### invoices
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| number | VARCHAR(50) | NOT NULL, UNIQUE within institution | Invoice number |
| amount | DECIMAL(12, 2) | NOT NULL | Invoice amount |
| status | VARCHAR(20) | DEFAULT 'Unpaid' | Unpaid, Paid, Overdue, Cancelled |
| issue_date | DATE | NOT NULL | Issue date |
| due_date | DATE | NOT NULL | Due date |
| paid_at | TIMESTAMP | | Payment timestamp |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### payments
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| invoice_id | UUID | FK → invoices.id | Related invoice |
| amount | DECIMAL(12, 2) | NOT NULL | Payment amount |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Completed, Failed, Refunded |
| payment_method | VARCHAR(50) | | Card, Bank Transfer, etc. |
| transaction_id | VARCHAR(255) | UNIQUE | External processor transaction ID |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### financial_transactions
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Owner institution |
| type | VARCHAR(30) | NOT NULL | income, expense, refund, disbursement |
| amount | DECIMAL(12, 2) | NOT NULL | Transaction amount |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Completed, Failed |
| related_type | VARCHAR(50) | | Type of related entity |
| related_id | UUID | | Related entity ID |
| description | TEXT | | Transaction description |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### refunds
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| payment_id | UUID | FK → payments.id | Related payment |
| amount | DECIMAL(12, 2) | NOT NULL | Refund amount |
| reason | VARCHAR(255) | NOT NULL | Reason for refund |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Processing, Completed, Failed |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |
| processed_at | TIMESTAMP | | Processing timestamp |

### disbursement_requests
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | Requesting institution |
| amount | DECIMAL(12, 2) | NOT NULL | Requested amount |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Approved, Rejected, Completed |
| bank_account_id | UUID | FK → bank_accounts.id | Target bank account |
| reason | TEXT | NOT NULL | Reason for disbursement |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |
| processed_at | TIMESTAMP | | Processing timestamp |

### subscription_plans
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| name | VARCHAR(20) | NOT NULL, UNIQUE | FREE, COMPACT, ULTIMATE, ENTERPRISE |
| description | TEXT | | Plan description |
| price | DECIMAL(10, 2) | NOT NULL | Monthly price |
| billing_cycle | VARCHAR(10) | DEFAULT 'monthly' | monthly, quarterly, yearly |
| features | JSONB | NOT NULL | Feature flags |
| limits | JSONB | NOT NULL | Plan limits (storage, users, etc.) |
| is_active | BOOLEAN | DEFAULT true | Whether plan is active |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### institution_subscriptions
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_id | UUID | FK → institutions.id | subscribed institution |
| plan_id | UUID | FK → subscription_plans.id | Assigned plan |
| status | VARCHAR(20) | DEFAULT 'Active' | Active, Cancelled, Past Due, Suspended |
| current_period_start | DATE | NOT NULL | Period start |
| current_period_end | DATE | NOT NULL | Period end |
| cancel_at_period_end | BOOLEAN | DEFAULT false | Cancel flag |
| updated_at | TIMESTAMP | DEFAULT now() | Last update |

### subscription_payments
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| institution_subscription_id | UUID | FK → institution_subscriptions.id | Related subscription |
| amount | DECIMAL(12, 2) | NOT NULL | Payment amount |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Completed, Failed |
| payment_method | VARCHAR(50) | | Card, Bank Transfer, etc. |
| transaction_id | VARCHAR(255) | UNIQUE | External transaction ID |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### notifications
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| title | VARCHAR(255) | NOT NULL | Notification title |
| message | TEXT | NOT NULL | Notification message |
| type | VARCHAR(30) | NOTIFY | System, Email, SMS, Push |
| related_type | VARCHAR(50) | | Entity type related |
| related_id | UUID | | Related entity ID |
| institution_id | UUID | FK → institutions.id | Target institution |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### notification_deliveries
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| notification_id | UUID | FK → notifications.id | Related notification |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Sent, Delivered, Failed |
| delivered_at | TIMESTAMP | | Delivery timestamp |
| provider_response | JSONB | | Provider API response |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### support_tickets
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| title | VARCHAR(255) | NOT NULL | Ticket title |
| description | TEXT | NOT NULL | Ticket description |
| priority | VARCHAR(20) | DEFAULT 'Medium' | Low, Medium, High, Critical |
| status | VARCHAR(20) | DEFAULT 'Open' | Open, In Progress, Resolved, Closed |
| institution_id | UUID | FK → institutions.id | Owner institution |
| assigned_to | UUID | FK → administrators.id | Assigned administrator |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |
| resolved_at | TIMESTAMP | | Resolution timestamp |

### support_messages
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| ticket_id | UUID | FK → support_tickets.id | Related ticket |
| sender_type | VARCHAR(30) | NOT NULL | Administrator, Client |
| sender_id | UUID | | Sender's user ID |
| content | TEXT | NOT NULL | Message content |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

### audit_logs
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| entity_type | VARCHAR(50) | NOT NULL | What was affected |
| entity_id | UUID | | Affected entity ID |
| action | VARCHAR(50) | NOT NULL | Created, Updated, Deleted, etc. |
| actor | UUID | FK → administrators.id | Who performed the action |
| details | JSONB | | Additional context |
| ip_address | INET | | Source IP |
| timestamp | TIMESTAMP | DEFAULT now() | Action timestamp |
| institution_id | UUID | FK → institutions.id | Scope institution |
| _constraint_ | NOT deletable via normal DML | Append-only via triggers |

### security_events
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| event_type | VARCHAR(50) | NOT NULL | LOGIN_FAILED, PERMISSION_DENIED, etc. |
| user_id | UUID | | Associated user (if applicable) |
| institution_id | UUID | | Associated institution |
| details | JSONB | | Additional context |
| ip_address | INET | | Source IP |
| timestamp | TIMESTAMP | DEFAULT now() | Event timestamp |
| severity | VARCHAR(20) | LOW, MEDIUM, HIGH, CRITICAL |
| created_at | TIMESTAMP | DEFAULT now() | Creation timestamp |

### documents
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| title | VARCHAR(500) | NOT NULL | Document title |
| key | VARCHAR(500) | NOT NULL | Cloud storage object key |
| storage_type | VARCHAR(30) | NOT NULL | s3, gcs, azure |
| institution_id | UUID | FK → institutions.id | Owner institution |
| uploaded_by | UUID | FK → administrators.id | Uploader |
| file_size | BIGINT | | File size in bytes |
| mime_type | VARCHAR(100) | | Document MIME type |
| verification_status | VARCHAR(30) | DEFAULT 'Pending' | Pending, Verified, Rejected |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |
| updated_at | TIMESTAMP | DEFAULT now() | Last update timestamp |

### signature_requests
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK | Primary identifier |
| document_id | UUID | FK → documents.id | Related document |
| signer_email | VARCHAR(255) | NOT NULL | Signer's email |
| status | VARCHAR(20) | DEFAULT 'Pending' | Pending, Signed, Cancelled |
| signed_at | TIMESTAMP | | Signature timestamp |
| created_at | TIMESTAMP | DEFAULT now() | Timestamp |

## Indexes

### Recommended Indexes
1. `idx_users_email` - UNIQUE on users.email
2. `idx_users_institution` - INDEX on users.institution_id (if applicable)
3. `idx_administrators_institution` - INDEX on administrators.institution_id
4. `idx_institutions_crn` - UNIQUE on institutions.crn
5. `idx_institutions_status` - INDEX on institutions.status
6. `idx_institution_documents_institution` - INDEX on institution_documents.institution_id
7. `idx_institution_documents_verification` - INDEX on institution_documents.verification_status
8. `idx_clients_institution` - INDEX on clients.institution_id
9. `idx_clients_email_institution` - UNIQUE composite on (institution_id, clients.email)
10. `idx_cases_institution` - INDEX on cases.institution_id
11. `idx_cases_assigned_to` - INDEX on cases.assigned_to
12. `idx_invoices_institution` - INDEX on invoices.institution_id
13. `idx_payments_invoice` - INDEX on payments.invoice_id
14. `idx_payments_transaction_id` - UNIQUE on payments.transaction_id
15. `idx_financial_transactions_institution` - INDEX on financial_transactions.institution_id
16. `idx_refunds_payment` - INDEX on refunds.payment_id
17. `idx_subscription_plans_name` - UNIQUE on subscription_plans.name
18. `idx_institution_subscriptions_institution` - INDEX on institution_subscriptions.institution_id
19. `idx_notifications_institution` - INDEX on notifications.institution_id
20. `idx_support_tickets_institution` - INDEX on support_tickets.institution_id
21. `idx_audit_logs_institution` - INDEX on audit_logs.institution_id
22. `idx_audit_logs_entity` - INDEX on audit_logs.entity_type, entity_id
23. `idx_security_events_institution` - INDEX on security_events.institution_id
24. `idx_security_events_timestamp` - INDEX on security_events.timestamp
25. `idx_documents_institution` - INDEX on documents.institution_id

## Constraints and Check Constraints

### Check Constraints
- `check_institution_status`: status IN ('Draft', 'Pending Verification', 'Under Review', 'More Information Required', 'Approved', 'Rejected', 'Suspended')
- `check_payment_status`: status IN ('Pending', 'Completed', 'Failed', 'Refunded')
- `check_refund_status`: status IN ('Pending', 'Processing', 'Completed', 'Failed')
- `check_disbursement_status`: status IN ('Pending', 'Approved', 'Rejected', 'Completed')
- `check_subscription_status`: status IN ('Active', 'Cancelled', 'Past Due', 'Suspended')
- `check_notification_type`: type IN ('System', 'Email', 'SMS', 'Push')
- `check_ticket_priority`: priority IN ('Low', 'Medium', 'High', 'Critical')
- `check_ticket_status`: status IN ('Open', 'In Progress', 'Resolved', 'Closed')
- `check_document_verification_status`: status IN ('Pending', 'Approved', 'Rejected', 'More Information Required')
- `check_signature_status`: status IN ('Pending', 'Signed', 'Cancelled')

### Unique Constraints
- users.email UNIQUE
- institutions.crn UNIQUE
- (institution_id, clients.email) UNIQUE
- payments.transaction_id UNIQUE
- subscription_plans.name UNIQUE
- payments.invoice_id + institution_id combination (business rule)
- role_permission (role_id, permission_id) UNIQUE

## Row-Level Security (RLS) Policies

### Institution Isolation
All institution-owned tables have RLS enabled with policies:

```sql
-- Example policy for institutions table
CREATE POLICY institution_isolation ON institutions
FOR ALL
USING (true); -- Super admins bypass, regular admins scoped

-- Example for case table
CREATE POLICY case_institution_isolation ON cases
USING (institution_id = current_setting('app.current_institution_id')::uuid);
```

### Audit Log Protection
- Audit logs are protected via a trigger that prevents DELETE/UPDATE
- Only an admin with SUPER_ADMIN role can access audit logs
- All writes to audit_logs go through a secure function that appends only

## Migration Strategy

### Alembic Configuration
- `alembic.ini` at project root
- `migrations/` directory under backend/
- Autogenerate mode for development
- Explicit migration files for production

### Migration Guidelines
1. Never modify existing migration files after commit
2. Add new columns with `nullable=True` initially
3. Use `server_default` for non-nullable columns
4. Preserve data during schema changes
5. Test migrations on fresh database and migration chain

## Backup Considerations

### PostgreSQL Backup
- Daily point-in-time recovery (PITR) backups
- Weekly full backups
- Backup verification scripts
- Disaster recovery test plan

### S3 Storage Backup
- Versioning enabled on all buckets
- Cross-region replication for critical buckets
- Lifecycle policies for cost optimization