# Database Design Specification

## 1. Overview
- **DB:** PostgreSQL 15+ (production target). SQLAlchemy 2.x ORM, Alembic migrations.
- **Identifiers:** UUID primary keys.
- **Tenancy:** row-level tenant ownership via `institution_id` (or tenant-owned parent FK) + backend-enforced scoping. PostgreSQL RLS may be added as defense-in-depth.
- **Money:** numeric/decimal for amounts; TZS for subscription pricing and configured financial display.
- **Time:** store timestamps in UTC (`timestamptz`); display in configured timezone.

## 2. Core Tables (Consolidated)

### Identity & Access
| Table | PK | Key columns / constraints |
|---|---|---|
| users | id UUID | email unique, phone unique nullable, crn unique nullable, password_hash, full_name, is_active, is_superadmin, system_admin_role_code nullable, pin_hash nullable, created_at/updated_at |
| sessions | id UUID | user_id FK, refresh_token_hash unique, access_jti, platform, ip_address, user_agent, expires_at, revoked_at |
| otp_codes | id UUID | destination, code_hash, purpose, attempts, expires_at, consumed_at. No OTP plaintext. |
| roles | id UUID | code unique, name unique, is_system |
| permissions | id UUID | code unique, description |
| role_permissions | role_id+permission_id | composite PK/FKs |
| notification_preferences | id UUID | user_id FK, category, channel, enabled; unique(user_id,category,channel) |

### Tenant / Institution
| Table | PK | Key columns / constraints |
|---|---|---|
| institutions | id UUID | institution_code unique, crn unique, name, status, timezone, approved_at, applicant fields (NIN hash/masked) |
| institution_documents | id UUID | institution_id FK, document_type, storage_key, status, reviewer fields |
| document_submission_versions | id UUID | institution_document_id FK, version_no, storage_key, uploaded_at |
| institution_memberships (staff) | id UUID | institution_id FK, user_id FK, role_id FK, is_active; unique(institution_id,user_id) |
| institution_settings | id UUID | institution_id FK unique, timezone/currency/feature config JSON (as needed) |

### Client / Case (Client–Institution–Case)
| Table | PK | Key columns / constraints |
|---|---|---|
| client_profiles | id UUID | user_id FK unique, identity_mobile_normalized, identity_nin_hash, identity_nin_masked, status |
| institution_clients | id UUID | institution_id FK, client_profile_id FK, status; unique(institution_id,client_profile_id) |
| cases | id UUID | institution_id FK, case_number (CRN/ref) unique within institution, title, category, status, opened/closed timestamps |
| case_participants | id UUID | case_id FK, client_profile_id FK, institution_client_id FK nullable, role, status; unique(case_id,client_profile_id) |
| case_assignments | id UUID | case_id FK, staff_membership_id FK, assigned_at, unassigned_at, status (history preserved) |
| case_status_history | id UUID | case_id FK, from_status, to_status, actor_id, created_at |
| case_logs | id UUID | case_id FK, actor_id FK, log_type, title, body, published_to_client, created_at |
| case_access_invitations | id UUID | case_id FK, invited_by_user_id, invitee_email, token_hash unique, status, expires_at, otp fields, token_used_at |
| case_public_access | id UUID | case_id FK unique, public_token unique, 5 boolean switches default false |

**Joint case rule:** multiple `case_participants` per case; shared case `case_number`/CRN; each participant authenticates via own `users` account + OTP/PIN.

### Finance
| Table | PK | Key columns / constraints |
|---|---|---|
| invoices | id UUID | institution_id FK, case_id FK, client_profile_id FK, number unique(institution_id,number), amount numeric, currency, status, due_at, paid_at |
| invoice_items | id UUID | invoice_id FK, description, qty, unit_amount, line_total |
| payments | id UUID | invoice_id FK, amount, status, method, provider_reference unique, verification_source, verified_at |
| refunds | id UUID | payment_id FK, amount, status, requested_at, payment_date_basis, eligibility_result, decisions, gateway_reference |
| disbursement_requests | id UUID | institution_id FK, bank_account_id FK, amount, status, supporting_document_ids, reviewer/approver/settlement refs |
| financial_transactions | id UUID | institution_id FK, kind, direction, amount, reference_type/id, created_at. Append-only. |
| financial_audit_logs / audit trail | id UUID | linked to financial action; append-only |

### Subscriptions
| Table | PK | Key columns / constraints |
|---|---|---|
| subscription_plans | id UUID | code unique, name, price_monthly numeric, currency/metadata, limits JSON, features JSON, is_active |
| subscriptions (institution_subscriptions) | id UUID | institution_id FK, plan_id FK, status, is_current, current_period_start/end, grace_period_end, custom_limits |
| subscription_payments | id UUID | subscription_id FK, amount, status, provider_reference unique nullable, created_at |

**Grace period:** `grace_period_end = current_period_end + 10 days` (confirmed). Permissions during grace are pending.

### Documents / Signatures
| Table | PK | Key columns / constraints |
|---|---|---|
| documents | id UUID | institution_id FK, case_id FK nullable, uploader_id FK, title, storage_key, checksum_sha256, visibility, category, size_bytes |
| document_versions | id UUID | document_id FK, version_no, storage_key, checksum, created_at |
| document_verifications | id UUID | document_id/institution_document_id FK, status, reviewer_id, reason, verified_at |
| signature_requests / signatures / signature_events | id UUID | document/request/signer refs, status, evidence metadata, timestamps |

### Meetings / Calendar / Chat
| Table | PK | Key columns / constraints |
|---|---|---|
| meetings | id UUID | institution_id FK, case_id FK nullable, starts_at/ends_at, meeting_url, status |
| meeting_participants | id UUID | meeting_id FK, user_id FK, status |
| calendar_events | id UUID | institution_id FK, case_id/user_id nullable, starts_at/ends_at, event_type |
| chat_threads/messages | id UUID | institution/case scoped; sender/content/visibility; no confidential details in notifications |

### Audit / Security / Notifications
| Table | PK | Key columns / constraints |
|---|---|---|
| audit_logs | id UUID | actor_id, institution_id, action, entity_type/id, status, details JSON, ip_address, created_at. Append-only. |
| security_events | id UUID | event_type, user_id, institution_id, severity, details, ip_address, created_at |
| notifications | id UUID | user_id FK, institution_id FK nullable, title, body (safe), type, is_read, created_at |
| notification_deliveries | id UUID | notification_id FK, channel, status, provider_response, retry_count, last_error |

## 3. Key Constraints & Indexes
- Unique: `users.email`, `users.phone`, `users.crn`, `institutions.crn`, `institutions.institution_code`, `(cases.institution_id,cases.case_number)`, `(institution_clients.institution_id,institution_clients.client_profile_id)`, `(case_participants.case_id,case_participants.client_profile_id)`, `(invoices.institution_id,invoices.number)`, `payments.provider_reference`, `sessions.refresh_token_hash`, `case_public_access.public_token`.
- Indexes: all FKs/tenant IDs/status/date columns used by filters (`institution_id`, `case_id`, `user_id`, `status`, `created_at`, `expires_at`).
- Check/business constraints: non-negative amounts; valid status transitions enforced in service layer; invoice paid cannot be voided.

## 4. Tenant Isolation Strategy
- Every tenant-owned row has `institution_id` or parent with `institution_id`.
- Backend derives institution context from authenticated membership; never from raw client tenant ID without authorization.
- Repository/service queries always include tenant filter.
- Super/system admin access is role-gated and audited; privileged case content access requires exceptional documented grant (SRS 8.3).
- Optional PostgreSQL RLS policies for defense-in-depth.

## 5. Integrity & Lifecycle
- **Financial/audit:** append-only; corrections via reversal/adjustment rows linked to originals.
- **Invoice reissue:** original retained as `Reissued`; new row created for new payable reference.
- **Deactivation:** staff/users deactivated, sessions revoked; historical records retained.
- **Case closure/archive:** status transitions audited; no hard delete.
- **Subscription expiry:** no data deletion; grace 10 days; post-grace read-only (policy pending).

## 6. Migration Recommendations
- Before adding strict uniqueness: dedupe/resolve existing conflicts (case numbers per institution, subscription current rows, client identity duplicates).
- Use Alembic additive migrations; backfill in batches; add indexes concurrently in Postgres where needed.
- Add partial unique index for one current subscription per institution (`WHERE is_current=true`).
- Add composite unique `(institution_id, case_number)` after data cleanup.
- Keep rollback scripts and backup before constraint-tightening migrations.
