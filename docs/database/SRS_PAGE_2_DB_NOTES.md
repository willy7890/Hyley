# SRS Page 2 Database Notes

## Schema changes
- `institutions` table: added registration/applicant fields
  - `applicant_full_name` (varchar)
  - `applicant_phone` (varchar)
  - `applicant_email` (varchar)
  - `applicant_nin_hash` (varchar, SHA-256 hash) — raw NIN not stored
  - `applicant_nin_masked` (varchar)
  - `business_licence_details` (text)
  - `company_registration_details` (text)
  - `professional_credentials` (text)

## Migration
- Added Alembic migration: `backend/migrations/versions/b7c1d2e3f4a5_srs_page2_registration_fields.py`
- Migration uses column-existence checks before adding columns (safe for partially-migrated DBs).

## Integrity / immutability notes
- `audit_logs` and `financial_transactions` remain append-only by application design (no update/delete API endpoints).
- Financial corrections are represented as new `financial_transactions` rows with `kind='reversal'` and reference to original transaction.
- Recommended follow-up (PostgreSQL): add DB triggers/policies preventing UPDATE/DELETE on audit/ledger tables.
