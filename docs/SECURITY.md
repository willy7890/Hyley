# Security Requirements Documentation

## Overview
Security is a core requirement, implemented throughout the system. This document details all security measures and controls.

## Authentication

### Centralized Authentication
- All backend endpoints protected via Bearer JWT tokens
- Token validation middleware runs on every protected route
- Token revocation list for logout and refresh
- Short-lived access tokens (15 minutes) with refresh token rotation

### JWT Token Structure
```json
{
  "sub": "admin-uuid-123",
  "iat": 1700000000,
  "exp": 1700000150,
  "roles": ["admin"],
  "institution_id": "institution-uuid-456",
  "aud": "court-platform"
}
```

### Refresh Token Rotation
- Each refresh token use generates a new token
- Previous refresh tokens are invalidated
- Concurrent use from same token detected and invalidated
- Refresh tokens stored in database with revocation status

### Login Rate Limiting
- 5 failed login attempts per minute per IP
- Exponential backoff on subsequent failures
- IP temporary block after 10 failed attempts in 15 minutes
- Login attempt logging to security_events table

### OTP Rate Limiting
- 3 OTP requests per hour per email/phone
- 60-second cooldown between requests
- OTP valid for 10 minutes

## Password Security

### Argon2id Hashing
- Memory cost: 65536 KB
- Time cost: 3 iterations
- Parallelism: 2 threads
- Salting: Unique salt per password
- Stored hashes in users.password column

### Password Policy
- Minimum 8 characters
- Maximum 128 characters
- Must contain: at least 1 letter and 1 number
- Recommended: 12+ characters for sensitive accounts

## Authorization

### Role-Based Access Control (RBAC)
- Every administrator has one or more roles
- Each role has a set of permissions
- Permission checks on EVERY protected endpoint
- Never rely on frontend permissions for security

### Permission Codes
| Permission Code | Description |
|-----------------|-------------|
| institutions.view | View institution list and details |
| institutions.create | Create new institution |
| institutions.edit | Edit institution details |
| institutions.suspend | Suspend institution |
| institutions.delete | Delete institution (SUPER_ADMIN only) |
| verification.view | View document verification status |
| verification.approve | Approve document verification |
| verification.reject | Reject document verification |
| users.view | View user/administrator list |
| users.create | Create administrator |
| users.suspend | Suspend administrator |
| finance.view | View financial data |
| finance.manage | Manage payments and refunds |
| subscriptions.view | View subscription plans |
| subscriptions.manage | Manage institution subscriptions |
| cases.view | View cases |
| cases.create | Create cases |
| cases.edit | Edit cases |
| support.view | View support tickets |
| support.create | Create support tickets |
| support.edit | Edit support tickets |
| settings.view | View system settings |
| settings.manage | Modify system settings |
| audit.view | View audit logs |
| security.events.view | View security events |

### Permission Check Middleware
```python
# Example dependency
async def check_permission(permission_code: str):
    def dependency(request: Request, current_admin: Admin):
        if permission_code not in current_admin.role.permissions:
            raise HTTPException(
                status_code=403,
                detail="Permission denied"
            )
        return current_admin
    return dependency
```

## Institution Data Isolation

### Row-Level Security (RLS)
- All institution-owned tables have RLS enabled
- Policies enforce institution scoping
- Super admins bypass institution scoping
- Regular admins only see their assigned institutions

### Cross-Institution Access Prevention
- Database-level CHECK constraints
- Application-level institution_id filtering
- Permission codes determine institution scope
- Audit log all cross-institution access attempts

### CRN Access Control
- A CRN alone must never grant access to confidential information
- CRN can only be used for lookup, not data access
- Full authentication and authorization required for all data access

## Audit Logging

### Audit Log Properties
- Append-only: DELETE and UPDATE protected via database triggers
- Every action logged: who, what, when, where
- Institution scoping on all audit entries
- Immutable storage via database constraints

### Logged Events
- Login success/failure
- Logout
- Permission denied events
- Institution status changes
- Document verification changes
- Subscription changes
- Account suspensions/activations
- Password changes
- Data exports
- Configuration changes

### Audit Log Protection
```sql
-- Trigger to prevent deletion
CREATE TRIGGER prevent_audit_delete
BEFORE DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_deletion();

-- Function to prevent updates
CREATE FUNCTION prevent_updates() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are append-only';
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
```

## Secure Headers

### HTTP Security Headers
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'`

### Middleware Implementation
```python
class SecurityHeadersMiddleware:
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Content-Security-Policy"] = "default-src 'self'"
        return response
```

## CORS Configuration

### Secure CORS
- Restricted to trusted origins only
- No wildcard (`*`) allowed in production
- Credentials enabled only for trusted domains
- Methods limited to required HTTP verbs

### CORS Configuration Example
```python
allow_origins = [
    "https://admin.courtplatform.com",
    "https://admin-staging.courtplatform.com",
]
allow_credentials = True
allow_methods = ["GET", "POST", "PUT", "PATCH", "DELETE"]
allow_headers = ["Authorization", "Content-Type", "X-Requested-With"]
```

## File Security

### File Upload Validation
- Maximum file size: 25MB per document
- Allowed types: PDF, JPEG, PNG, DOCX
- Virus scanning on upload
- MIME type verification (not trust client-supplied type)
- File name sanitization

### Safe Document Access
- Private S3 bucket with no public read access
- Short-lived signed URLs for document access
- Pre-signed URL expiration: 24 hours maximum
- Access logged in security_events

### File Type Enforcement
```python
ALLOWED_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]
```

## Secrets Management

### Never Store Secrets In:
- Database plaintext values
- Environment check-ins (gitignored only)
- Client-side code
- Repository history

### Store Secrets In:
- Environment variables (production)
- Secrets manager (AWS Secrets Manager, HashiCorp Vault)
- .env files (development, gitignored)
- Docker secrets (containerized deployment)

### Required Environment Variables
| Variable | Description |
|----------|-------------|
| SECRET_KEY | JWT signing key (256-bit) |
| ALGORITHM | HMAC algorithm (HS256) |
| ACCESS_TOKEN_EXPIRE_MINUTES | Access token TTL |
| REFRESH_TOKEN_EXPIRE_DAYS | Refresh token TTL |
| DATABASE_URL | PostgreSQL connection string |
| REDIS_URL | Redis connection string |
| AWS_ACCESS_KEY_ID | S3 storage access |
| AWS_SECRET_ACCESS_KEY | S3 storage secret |
| AWS_S3_BUCKET | S3 bucket name |
| AWS_S3_REGION | S3 region |
| CORS_ORIGINS | Comma-separated allowed origins |
| PASSWORD_HASHING_SALT | Additional salt for hashing |

## XSS Protection

### Input Sanitization
- All user inputs validated via Pydantic schemas
- HTML entities escaped in rendered output
- Content Security Policy restricts inline scripts
- No user-supplied HTML in notifications

### XSRF/CSRF Protection
- CSRF tokens for state-changing POST requests
- Double submit pattern or cookie-to-header pattern
- CSRF exemption for API endpoints using Bearer auth
- SameSite=Lax cookie setting for session cookies

## SQL Injection Protection

### Parameterized Queries
- All SQL via SQLAlchemy ORM (parameterized automatically)
- No raw SQL in route handlers
- Use repository pattern for database operations
- Pydantic schemas validate all inputs

### Safe Query Construction
```python
# Safe via ORM
session.query(Institution).filter(Institution.name == name)

# Unsafe - raw SQL
session.execute(f"SELECT * FROM institutions WHERE name = '{name}'")
```

## OWASP Top 10 Compliance

| OWASP Risk | Mitigation |
|------------|------------|
| A01:2021 - Broken Access Control | RBAC, institution isolation, permission checks |
| A02:2021 - Cryptographic Failures | Argon2id hashing, TLS 1.3, secure headers |
| A03:2021 - Injection | Parameterized queries, Pydantic validation |
| A04:2021 - Insecure Design | Threat modeling, security requirements |
| A05:2021 - Security Misconfiguration | Secure defaults, environment-based config |
| A06:2021 - Vulnerable and Outdated Dependencies | Regular updates, dependency scanning |
| A07:2021 - Identification and Authentication Failures | JWT, rate limiting, MFA, Argon2id |
| A08:2021 - Software and Data Failures | Input validation, error handling, logging |
| A09:2021 - Security Logging and Monitoring | Audit logs, security events, monitoring |
| A10:2021 - Server-Side Request Forgery | Input validation, URL allowlists |