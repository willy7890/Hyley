# Entity Relationship Diagram (ERD)

## Source
- Editable Mermaid source: `docs/ERD.mmd`
- This document explains entities, cardinality, constraints, and tenant/isolation rules.

## Core Relationship (Most Important): Client – Institution – Case

### Correct model
- **User** = platform identity/authentication account.
- **ClientProfile** = client domain identity (one per person/platform identity; may be linked to a User).
- **Institution** = tenant/organization.
- **InstitutionClient** = association of a ClientProfile with an Institution (many-to-many resolution).
- **Case** = belongs to exactly one Institution.
- **CaseParticipant** = association of a ClientProfile to a Case (supports joint cases; many-to-many resolution).

### Cardinality
- User 1..0/1 ClientProfile (a client user has one client profile; staff/admin users may have none).
- ClientProfile 1..* InstitutionClient.
- Institution 1..* InstitutionClient.
- ClientProfile 1..* CaseParticipant.
- Case 1..* CaseParticipant.
- Institution 1..* Cases.
- Case *..1 Institution (exactly one responsible institution).

This supports: one client across multiple institutions, multiple cases per client, and multiple clients per case (joint case), while preserving tenant isolation.

## Joint-Case Rule (Confirmed)
- One case may have multiple clients (`CaseParticipant`).
- Joint-case clients share one case CRN/reference (`Case.case_number` / case access reference).
- Each client has their own platform account/login credentials and independent OTP/PIN authentication (`User`, `OtpCode`, `UserSession`).
- Access is limited to authorized case participants and institution-scoped staff/admin roles.

## Identity Matching (Confirmed)
- Client identity matching uses **mobile number + NIN together**.
- Store normalized mobile and protected NIN (hash/masked), not raw NIN in logs/responses.
- Prevent duplicate ClientProfile creation when same person registers again; link to existing profile after verification.

## Tenant Isolation Rules
- Every tenant-owned record carries `institution_id` (or is reachable through a tenant-owned parent).
- Tenant identity is derived from authenticated server-side context (`CurrentUser` memberships/roles), never trusted from client input.
- All queries must filter by authorized institution/case scope.
- Cross-tenant access denied by default (403/404 as appropriate without leaking existence).
- Public/guest access (if enabled by confirmed decision) is token-scoped to a specific case/meeting and read-only as configured.

## Entity Specifications (Key)

| Entity | PK | Important FKs | Important attributes / constraints |
|---|---|---|---|
| User | id (UUID) | - | email unique, phone unique nullable, crn unique nullable, password_hash, is_active, is_superadmin, system_admin_role_code. |
| UserSession | id | user_id | refresh_token_hash unique, access_jti, platform, expires_at, revoked_at. |
| OtpCode | id | - | destination, code_hash, purpose, expires_at, consumed_at, attempts. No plaintext OTP stored. |
| ClientProfile | id | user_id | identity_mobile_normalized, identity_nin_hash/masked, status. Unique(user_id). |
| Institution | id | - | institution_code unique, crn unique, status, timezone, approved_at. |
| InstitutionMembership (Staff) | id | user_id,institution_id,role_id | active flag, title; Unique(institution_id,user_id). |
| InstitutionClient | id | institution_id,client_profile_id | status; Unique(institution_id,client_profile_id). |
| Case | id | institution_id, primary_client_id nullable | case_number unique within institution; category/status/dates. |
| CaseParticipant | id | case_id,client_profile_id,institution_client_id nullable | role/status; Unique(case_id,client_profile_id). Supports joint cases. |
| CaseAssignment | id | case_id,staff_membership_id | assignment history (assigned/unassigned timestamps), not overwritten. |
| CaseLog | id | case_id,actor_id | log_type/title/body, published_to_client flag, timestamps. |
| Invoice | id | institution_id,case_id,client_profile_id | number unique per institution, amount/currency(TZS), status Pending/Paid/Expired/Reissued/Voided. |
| Payment | id | invoice_id | amount/status/provider_reference unique, verified_at, verification_source. |
| Refund | id | payment_id | requested_at, payment_date_basis, eligibility_result, decisions, gateway_reference. |
| DisbursementRequest | id | institution_id,bank_account_id | status, supporting docs refs, reviewer/account approver/settlement ref. |
| FinancialTransaction | id | institution_id,reference_id | append-only ledger; kind/direction/amount/reference; no silent overwrite/delete. |
| SubscriptionPlan | id | - | code unique, monthly price TZS/custom, limits/features JSON. |
| Subscription | id | institution_id,plan_id | is_current, current_period_start/end, grace_period_end (end+10 days), custom_limits. Historical rows preserved. |
| Document | id | institution_id,case_id,uploader_id | storage_key, checksum, visibility/category, tenant-scoped. |
| DocumentVerification | id | institution_document_id/user_id | status/reason/reviewer/timestamp (per document). |
| Meeting | id | institution_id,case_id,created_by | starts/ends/location/url; conflict checks institution-wide. |
| MeetingParticipant | id | meeting_id,user_id | status invited/accepted/declined. |
| Notification | id | user_id,institution_id | safe title/body (no confidential details), type, is_read. |
| NotificationDelivery | id | notification_id | channel/status/provider response/retry. |
| AuditLog | id | actor_user_id,institution_id | action/entity/status/details/ip/timestamp; append-only. |

## Integrity Constraints
- UUID PKs for all entities.
- FKs for all relationships.
- Unique: user email/phone/crn; institution CRN/code; case_number within institution; invoice number within institution; payment provider reference; subscription current-row uniqueness per institution (logical/partial index recommended).
- No hard delete for financial/audit/legal history; use deactivation/voiding/archiving.
- Invoice lifecycle transitions audited and idempotent.
- Calendar conflicts checked transactionally across institution.

## Data Lifecycle / Retention
- Follow applicable Tanzanian data protection law (confirmed).
- Retain legal/financial/audit records per legal obligations; no auto-delete on subscription expiry.
- Backups encrypted; restore tested (target, not claimed achieved).
- Deletion requests: apply only where legally permitted; prefer anonymization/deactivation.

## Mermaid
See `docs/ERD.mmd` for the editable ER diagram source.
