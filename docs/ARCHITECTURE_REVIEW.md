# Architecture Review

## 1. Assessment Summary
**Overall:** The repository has a useful modular-monolith foundation (FastAPI v1 API, RBAC, SQLAlchemy models, migrations, audit concepts) but is **not implementation-ready for production**. Critical gaps remain in identity modeling, integration adapters, workflow completeness, testability, and operational controls.

## 2. Strengths (Verified)
- Centralized backend with `/api/v1` router and domain modules.
- Argon2 password hashing, JWT sessions, refresh rotation, session revocation primitives.
- RBAC permission matrix and dependency-based backend authorization.
- Tenant/case scoping helpers (`institution_scope`, `get_accessible_case`).
- Append-only ledger/audit intent; financial transaction model exists.
- Alembic migrations and seed mechanism.
- Some SRS foundations implemented recently: invoice expiry/reissue history fix, subscription matrix/grace gate, invite/public-access foundations, admin role separation.

## 3. Architecture Findings

### 3.1 Product/Scope
- **Risk (P1):** Repo contains admin/client/legal web portals though initial release excludes Legal Official/Client web apps. Needs release packaging/access control decision.
- **Risk (P2):** Mobile apps are scaffolds; core mobile workflows not implemented.

### 3.2 Backend/Modularity
- **Risk (P1):** Business logic concentrated in large route modules (`finance.py`, `cases.py`, `admin.py`); service/repository layers mostly empty.
- **Risk (P1):** In-memory rate limiting only; not suitable for multi-instance deployment.
- **Risk (P2):** No background job system for notifications, retries, reconciliation, backups.

### 3.3 Data Model / Multi-Tenancy
- **Critical (P0):** `User.client_profile` is one-to-one while requirements need one client identity across multiple institutions. Current model risks duplicate identities or blocked associations.
- **Critical (P0):** Case number uniqueness was global historically; migration added but best-effort and needs data cleanup verification.
- **High (P1):** Financial/audit "append-only" is convention only; no DB-level immutability controls/triggers/policies.
- **High (P1):** Subscription current-row uniqueness not enforced as partial DB constraint.

### 3.4 Auth/Authz
- **High (P1):** MFA for staff/admin is partial (OTP challenge) and disabled in test env; no enrollment/management UI and no real OTP delivery.
- **High (P1):** Some endpoints need systematic authorization review (especially legacy/superadmin bypass paths).
- **Medium (P2):** No device trust management, suspicious-login scoring, or robust account recovery flows.

### 3.5 Security/Privacy
- **Critical (P0):** Secrets/config partially env-based but no secrets manager/KMS integration; no key rotation process.
- **Critical (P0):** No encryption-at-rest design implemented for stored docs/backups/NIN-sensitive data beyond password hashing.
- **High (P1):** Notification external delivery not configured; templates exist ad hoc; must ensure no confidential payloads.
- **High (P1):** Public access model exists but guest identity/abuse controls/rate limits are pending decisions.

### 3.6 Integrations
- **High (P1):** Payment gateway not integrated; no signed webhook verification, reconciliation worker, or provider abstraction in runtime.
- **High (P1):** SMS/email/push providers not integrated.
- **High (P1):** Cloud storage not integrated; local disk storage only.
- **Medium/Pending (P1/P2):** TanzLII/NALIS require authorized access; native video requires media/signaling infra.
- **Medium (P2):** AI service lacks provider adapter, redaction policy enforcement, usage/cost controls.

### 3.7 Reliability/Operations
- **Critical (P0):** No verified backup/restore drills; RTO/RPO proposed only.
- **High (P1):** Health endpoint improved to DB check, but no full readiness/liveness/metrics/tracing.
- **High (P1):** No CI evidence, no load tests, no error tracking/SIEM integration.
- **High (P1):** Pre-existing mapper issue blocks test collection (`Document.signature_requests`).

### 3.8 API/UX
- **Medium (P2):** Pagination/filtering inconsistent across endpoints.
- **Medium (P2):** No standardized error codes across all modules.
- **Medium (P2):** Offline/resumable upload support not implemented.

## 4. Recommended Target Architecture (Proposed)
- Keep modular monolith for initial release; enforce service-layer boundaries.
- PostgreSQL primary + migrations; Redis for cache/rate limit/queues.
- Object storage (S3-compatible) with signed URLs and server-side encryption.
- Background worker (Celery/RQ/Arq) for notifications, webhooks, reconciliation, reports, backups.
- API gateway/WAF/TLS termination; observability stack (logs/metrics/traces/alerts).
- Secrets manager (KMS/Vault/cloud secrets) and key rotation.
- Native video as separate service (signaling + SFU/media + TURN/STUN + recording policy controls) behind internal API.

## 5. Deployment Readiness
**Status:** Not production-ready.
**Blockers before development/release:** resolve identity model, fix test blocker, define/implement payment webhook verification, secrets management, backup/restore verification, tenant-isolation test suite, and unresolved stakeholder decisions (grace permissions, public access, recording, provider selection).
