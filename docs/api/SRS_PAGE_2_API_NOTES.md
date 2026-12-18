# SRS Page 2 API Notes

## Institutions / Registration (SRS 3.1)
- `POST /api/v1/institutions/register` — registers legal official/institution (Draft). Requires `admin_password`; stores applicant personal/institution fields; NIN is hashed+masked only.
- `POST /api/v1/institutions/{institution_id}/documents/upload?document_type=...` — multipart secure upload for verification docs (`business_licence|nin|certificate_of_incorporation`), validates type/size, stores private file with safe name.
- `POST /api/v1/institutions/{institution_id}/documents` — legacy metadata registration (compatibility); validates storage key.
- `POST /api/v1/institutions/{institution_id}/submit` — validates required fields + all 3 mandatory docs; sets status `Submitted`.
- `POST /api/v1/verification/institutions/{institution_id}/review?action=under_review|approve|reject|request_info&reason=...` — admin review/status transition.
- `POST /api/v1/verification/documents/{document_id}` — admin document verification action.

## Isolation / Visibility fixes
- `GET /api/v1/collaboration/chat/threads/{thread_id}/messages` — now enforces thread access (tenant/case/participant).
- `POST /api/v1/collaboration/chat/messages` — validates thread/case access.
- `GET /api/v1/collaboration/documents` — clients limited to own-case client-visible docs; case_id access validated.
- `GET /api/v1/clients?institution_id=...` — explicit tenant scope applied.

## Finance / Auditability
- `POST /api/v1/finance/ledger/{transaction_id}/reverse?reason=...` — append-only reversal entry (no ledger mutation/deletion).

## Scheduling
- `GET /api/v1/collaboration/calendar/availability?date_from=...&date_to=...&slot_minutes=60` — returns busy slots and simple available slots (conflict-aware).
