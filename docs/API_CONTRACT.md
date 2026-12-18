# API Contract Documentation

## Base Configuration

### Base URL
```
https://api.courtplatform.com/api/v1/
```

### Base Path
All endpoints prefix with `/api/v1/`

### Content Types
- Request: `application/json`
- Response: `application/json`

### Authentication
- Bearer JWT access tokens
- Refresh token rotation
- Access tokens: 15 minutes TTL
- Refresh tokens: 30 days TTL

## Error Response Format

```json
{
  "error": {
    "code": "ERR_001",
    "message": "Human-readable error message",
    "details": [{ "field": "email", "message": "Valid email required" }],
    "timestamp": "2024-01-01T00:00:00Z",
    "path": "/api/v1/institutions"
  }
}
```

### Standard Error Codes
| Code | Meaning |
|------|---------|
| ERR_0001 | Validation error |
| ERR_0002 | Authentication failed |
| ERR_0003 | Authorization denied |
| ERR_0004 | Resource not found |
| ERR_0005 | Conflict |
| ERR_0006 | Too many requests |
| ERR_0007 | Internal server error |
| ERR_0008 | Payment failed |
| ERR_0009 | Subscription limit exceeded |

## Pagination

### Standard Parameters
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| page | integer | 1 | Page number |
| limit | integer | 20 | Items per page (max 100) |
| sort_by | string | created_at | Sort field |
| sort_order | string | desc | asc or desc |

### Pagination Response
```json
{
  "data": [...],
  "meta": {
    "total": 150,
    "page": 1,
    "limit": 20,
    "total_pages": 8
  }
}
```

## Filtering

### Standard Query Parameters
- `filter[field]` - Filter by field value
- `filter[operator]` - Comparison operator (eq, ne, gt, gte, lt, lte)
- `search[query]` - Full-text search
- `include` - Related entities to include

### Examples
```
GET /api/v1/institutions?filter[status]=Approved&page=1&limit=20
GET /api/v1/cases?search[query]=contract&page=1&limit=20
```

## Sorting

### Standard Parameters
- `sort_by` - Field to sort by
- `sort_order` - Sort direction (asc/desc)

### Example
```
GET /api/v1/institutions?sort_by=created_at&sort_order=desc
```

## Upload Contracts

### Document Upload
```
POST /api/v1/documents/upload
Content-Type: multipart/form-data

Fields:
- institution_id: UUID (required)
- document_type: string (required) - Business Licence, NIN, Company Certificate, etc.
- purpose: string (optional) - Description of document purpose

Files:
- document: file (required) - PDF, JPEG, PNG max 25MB
```

### Signed URL Response
```json
{
  "upload_url": "https://s3.amazonaws.com/...?signature...",
  "storage_key": "institutions/inst-1234/documents/business-licence.pdf",
  "expires_in": 3600
}
```

## Authentication Endpoints

### POST /api/v1/auth/login
```json
{
  "email": "admin@institution.com",
  "password": "secure-password"
}
```
Returns: `{ access_token, refresh_token, token_type, expires_in, administrator }`

### POST /api/v1/auth/refresh
```json
{
  "refresh_token": "..." 
}
```
Returns: `{ access_token, refresh_token, token_type, expires_in }`

### POST /api/v1/auth/logout
Returns: `{ success: true }`

### POST /api/v1/auth/password-recovery
```json
{
  "email": "admin@institution.com"
}
```
Returns: `{ success: true, message: "Recovery email sent" }`

## Administrator Endpoints

### GET /api/v1/administrators/profile
Returns: Administrator profile with current role and permissions

### PUT /api/v1/administrators/profile
```json
{
  "full_name": "Dr. Admin",
  "phone": "+1234567890"
}
```

### GET /api/v1/administrators
```json
{
  "data": [...],
  "meta": { ... }
}
```
Filters and pagination supported

### GET /api/v1/administrators/{id}
Returns: Single administrator record

### POST /api/v1/administrators
```json
{
  "email": "newadmin@institution.com",
  "password": "secure-password",
  "role_ids": ["role-uuid-1"],
  "institution_id": "institution-uuid-1"
}
```

### POST /api/v1/administrators/{id}/roles
```json
{
  "permission_ids": ["perm-uuid-1", "perm-uuid-2"]
}
```

## Institution Endpoints

### GET /api/v1/institutions
List institutions with filtering and pagination

### POST /api/v1/institutions
Create new institution

### GET /api/v1/institutions/{id}
Returns: Single institution with related data

### PUT /api/v1/institutions/{id}
```json
{
  "name": "Updated Institution Name",
  "status": "Under Review",
  "subscription_tier": "COMPACT"
}
```

### POST /api/v1/institutions/{id}/activate
Activate institution

### POST /api/v1/institutions/{id}/suspend
```json
{
  "reason": "Reason for suspension"
}
```

### GET /api/v1/institutions/{id}/staff
List institution staff

### POST /api/v1/institutions/{id}/staff
Add staff member

## Verification Endpoints

### GET /api/v1/verification/documents
List all verification documents with status

### GET /api/v1/verification/documents/{id}
Returns: Single document with verification history

### POST /api/v1/verification/documents/{id}/approve
Approve document verification

### POST /api/v1/verification/documents/{id}/reject
```json
{
  "reason": "Insufficient documentation"
}
```

### POST /api/v1/verification/documents/{id}/request-more-info
```json
{
  "reason": "Additional documents needed"
}
```

### GET /api/v1/verification/history
Verification history across institutions

## Subscription Endpoints

### GET /api/v1/subscriptions/plans
List all available subscription plans

### GET /api/v1/subscriptions/plans/{id}
Returns: Single plan with features and limits

### GET /api/v1/subscriptions/my
Current institution subscription

### PUT /api/v1/subscriptions/my/upgrade
```json
{
  "target_plan_id": "plan-uuid-1"
}
```

### GET /api/v1/subscriptions/my/limits
Current plan limits status

### POST /api/v1/subscriptions/manage
Manage institution subscription (SUPER_ADMIN only)

## Finance Endpoints

### GET /api/v1/finance/dashboard
Financial dashboard overview

### GET /api/v1/finance/revenue
Platform revenue reports

### GET /api/v1/finance/transactions
Transaction ledger with filtering

### GET /api/v1/finance/invoices
List invoices with pagination

### GET /api/v1/finance/invoices/{id}
Single invoice details

### POST /api/v1/finance/invoices
```json
{
  "institution_id": "inst-uuid",
  "amount": 99.00,
  "currency": "USD",
  "description": "Subscription fee"
}
```

### POST /api/v1/finance/payments
```json
{
  "invoice_id": "inv-uuid",
  "payment_method": "card",
  "token": "payment-token"
}
```

### GET /api/v1/finance/refunds
List refund requests

### POST /api/v1/finance/refunds
```json
{
  "payment_id": "pay-uuid",
  "amount": 50.00,
  "reason": "Customer requested"
}
```

## Support Endpoints

### GET /api/v1/support/tickets
List support tickets with filtering

### POST /api/v1/support/tickets
```json
{
  "title": "Issue with login",
  "description": "Cannot sign in",
  "priority": "High",
  "institution_id": "inst-uuid"
}
```

### GET /api/v1/support/tickets/{id}
Single ticket with messages

### POST /api/v1/support/tickets/{id}/messages
```json
{
  "content": "I'll check the login issue",
  "sender_type": "administrator"
}
```

## Notification Endpoints

### GET /api/v1/notifications
List notifications for institution

### POST /api/v1/notifications
```json
{
  "title": "Platform Update",
  "message": "Your institution verification is complete",
  "type": "System",
  "institution_id": "inst-uuid"
}
```

### GET /api/v1/notifications/{id}/deliveries
Delivery status history

## Settings Endpoints

### GET /api/v1/settings
General configuration

### PUT /api/v1/settings
```json
{
  "company_name": "SIBARY INNOVATION AND TECHNOLOGY COMPANY LTD.",
  "support_email": "support@courtplatform.com"
}
```

### GET /api/v1/settings/security
Security configuration

### PUT /api/v1/settings/security
```json
{
  "session_timeout_minutes": 30,
  "max_failed_logins": 5
}
```

## WebSocket Contracts

### Notifications WebSocket
```
WS /api/v1/ws/notifications
```
- Connect: Requires Bearer token
- Messages: `{ type: "new_notification", data: {...} }`
- Subscribe to real-time notification deliveries

## Rate Limiting

### Global Limits
- 100 requests/minute per IP
- 1000 requests/hour per IP

### Authentication Endpoints
- 5 login attempts per minute per IP
- 10 OTP requests per hour per IP

### Institution Endpoints
- 60 requests/minute per institution

## Versioning
- Current version: v1
- Future versions: /api/v2/
- Deprecation policy: 6 months notice before deprecation