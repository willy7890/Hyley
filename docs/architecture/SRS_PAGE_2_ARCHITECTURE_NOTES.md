# SRS Page 2 Architecture Notes

## Confirmed architecture (existing)
- Centralized FastAPI backend (`/api/v1`) serves web/mobile clients.
- Multi-tenant model: institution-owned records carry `institution_id`; access derived from authenticated memberships (`core/deps.py`).
- RBAC enforced by backend dependencies (`require_permission` / `require_role`).
- Audit events written via `write_audit()`; audit/ledger tables are append-only by API convention.

## SRS Page 2 alignment actions
- Registration workflow hardened: draft/submit/review states, mandatory verification docs, secure upload handling.
- Tenant isolation tightened for chat thread access and client document visibility.
- Scheduling conflict prevention retained; availability endpoint added (minimal slot model).
- Financial reversal endpoint added to support append-only correction pattern.

## Known architectural gaps / assumptions
- No dedicated API gateway component in repository (deployment concern).
- Object storage is local private filesystem (`private_storage`), not S3 adapter yet.
- Notification delivery providers (SMS/email/push) not fully integrated.
- Client multi-institution identity needs model decision (`User.client_profile` currently one-to-one in ORM/auth mapping).
