# Open Decisions (Stakeholder Confirmation Required)

This document records unresolved or externally dependent decisions. Items listed here are **not confirmed requirements** and must not be implemented as approved business rules without stakeholder sign-off.

## Confirmed (for reference only)
- Subscription billing: Monthly.
- Subscription grace period: 10 days after expiry.
- Client identity matching: Mobile number + NIN together.
- Calendar conflicts: Checked across the whole institution.
- Payments: Banking payment gateways; platform remains transaction record.
- Disbursement: Request with supporting documents followed by account approval.
- Refund deadline: 5 working days from the **payment date**.
- Joint cases: One case may have multiple Clients; joint-case Clients share one CRN but each has their own OTP/independent authentication.
- Visitors: Registered visitors become Clients with accounts.
- Legal sources: TanzLII and NALIS queried live.
- Meetings: Native in-house video service.
- Language: English only at launch.
- Data retention: Follow applicable Tanzanian data protection law.
- Initial release: No Legal Official or Client web application.

## 1. Payment Gateway Providers (PENDING)
**Status:** Banking payment integration confirmed; provider(s) not selected.

**Required provider capabilities:**
- Secure server-side API for payment initiation/reference creation.
- Trusted callback/webhook or query API for payment status verification.
- Unique transaction/reference IDs.
- Idempotent event delivery or deduplication keys.
- Support for TZS collections where applicable.
- Refund/reversal API (if used) with auditable status.
- Reconciliation/export/reporting support.
- Sandbox/test environment.

**Security/integration requirements:**
- Credentials in secrets manager/env, never hardcoded.
- Webhook signature/authenticity verification.
- TLS/HTTPS only.
- Server-side verification before marking Paid/Settled.
- Idempotent processing of duplicate callbacks.
- Raw provider event logging (without secrets/PII leakage).
- Reconciliation job/process and exception handling.

**Configuration required:** provider name, base URLs, merchant/account IDs, webhook secret/public key, timeout/retry policy, enabled currencies/methods.

## 2. Subscription Grace-Period Permissions (PENDING)
**Status:** 10-day grace period after expiry is confirmed. Specific permitted/restricted operations during grace are **not confirmed**.

**Must be decided:**
- Can users log in and view all existing data? (recommended yes; read access generally expected)
- Can staff create/edit cases, logs, documents, invoices, meetings, or messages during grace?
- Can clients make payments for existing invoices during grace?
- Can administrators renew/pay subscription during grace? (recommended yes)
- Are notifications/warnings sent on expiry day, during grace, and before read-only lock?
- Exact boundary: grace starts at expiry timestamp/date; when does read-only begin (end of day 10 local timezone?).

**Current implementation assumption (documented, not stakeholder-approved):** grace allows access but gated writes may continue as currently configured until grace ends; after grace, gated writes return `SUBSCRIPTION_READ_ONLY`. This must be validated by stakeholders.

## 3. Meeting Limits and Recording Policy (PENDING)
**Status:** No confirmed values.

Decisions required:
- Maximum participants per meeting (by plan? by institution? global?).
- Is meeting recording permitted? (default should be No until decided)
- Who can initiate recording (host/staff/admin only)?
- Is consent required from all participants before recording? (recommended yes)
- Recording storage location, encryption, access control.
- Recording retention period and deletion workflow.
- Who can view/download/share recordings.
- Whether recordings are discoverable in case files/audit exports.
- Legal/privacy notice requirements before recording.

**Do not implement recording or invented participant limits.**

## 4. Invitee Permissions (PENDING CONFIRMATION)
**Proposed rule (not yet approved):** An invited person must not be able to:
- Invite additional participants.
- Change meeting settings.
- Remove the Client.

**If approved:** enforce via backend authorization/role checks on meeting/case-share actions; audit denied attempts; UI may hide controls but is not sufficient.

## 5. Public Meeting/Case Access (PENDING)
**Status:** Sensitive. No unrestricted public access by default.

Alternatives to decide:
- **Shareable link:** unguessable tokenized URL scoped to case/meeting; easier sharing but higher leakage risk.
- **Case lookup:** user enters case reference/code; reduces accidental link forwarding but still needs strong controls.
- **Authenticated guest access:** guest identifies self (name/email/phone) and receives OTP/magic link before joining.

Decisions required:
- Which mechanism (link, lookup, authenticated guest, or combination)?
- Must guests identify themselves before joining? (recommended yes)
- What identity verification is required (none/name only/email OTP/phone OTP)?
- Can an institution disable public access for sensitive cases? (recommended yes)
- Who can enable/disable public access (client owner, institution admin, staff)?
- Security controls: expiry, revocation, audit logs, rate limits, waiting room/host approval, no access to private docs/notes/payments/personal data, watermarking/disclaimer.

**Current SRS 7.1B implementation (documented):** per-case public access has 5 independent default-OFF switches and token-scoped read-only endpoints; no duration invented. Stakeholder confirmation still required for public meeting join identity/flow.

## 6. Working-Day / Holiday Calendar (PENDING)
- Refund window is 5 working days from payment date (confirmed).
- Weekend exclusion implemented in code; public holiday calendar not configured.
- Decision needed: source of Tanzanian public holidays, institution-specific non-working days, timezone cut-off.

## 7. Identity/Data Protection Operational Details (PENDING)
- NIN storage/encryption-at-rest mechanism and key management.
- Consent records required for specific processing activities.
- Data retention periods by record class (legal/audit/financial minimums).
- Data deletion/anonymization workflow for non-legally-required records.

## 8. External Access Agreements (PENDING)
- TanzLII live query access terms/rate limits/licensing.
- NALIS access terms/licensing.
- Video infrastructure/provider (self-hosted vs managed) for native in-house meeting service.

## 9. Institution Registration Status Flow (PENDING)
- Current behaviour: `POST /institutions/register` creates the institution directly in `Pending Verification`
  (SRS 3.1.1 pass); formal document submission then moves it to `Submitted` for System Administrator review.
- Alternative requested by the original test expectation: a true `Draft` state where the registrant fills the
  form, uploads the three mandatory documents, and only then submits (SRS 3.1.3 lists `DRAFT` in the workflow).
- Decision needed: whether registration should start in `Draft` (draft-then-submit) or `Pending Verification`.
  Not implemented either way without confirmation; `tests/test_srs_page2.py` currently asserts the live behaviour.

## 10. API Error Envelope Consistency (PENDING)
- `docs/API_CONTRACT.md` specifies `{"error":{"code","message","details"}}` for all errors, and unhandled
  exceptions already return that shape.
- FastAPI `HTTPException` paths (401/403/404/409/422/429) return `{"detail": ...}`; both web frontends and
  the admin app read `detail`.
- Decision needed: adopt the documented envelope everywhere (breaking change requiring coordinated frontend
  updates) or amend the contract to document `detail` for HTTPException responses.
