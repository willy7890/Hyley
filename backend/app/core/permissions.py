"""Centralized RBAC matrix. Every protected endpoint checks a permission code here."""

from __future__ import annotations

SUPER_ADMIN = "SUPER_ADMIN"
INSTITUTION_ADMIN = "INSTITUTION_ADMIN"
MANAGING_PARTNER = "MANAGING_PARTNER"
ASSOCIATE_ADVOCATE = "ASSOCIATE_ADVOCATE"
LEGAL_OFFICER = "LEGAL_OFFICER"
RECEPTIONIST = "RECEPTIONIST"
ACCOUNTANT = "ACCOUNTANT"
CLIENT = "CLIENT"
VISITOR = "VISITOR"

ALL_ROLES = [
    SUPER_ADMIN, INSTITUTION_ADMIN, MANAGING_PARTNER, ASSOCIATE_ADVOCATE,
    LEGAL_OFFICER, RECEPTIONIST, ACCOUNTANT, CLIENT, VISITOR,
]

# Permission catalogue
P = {
    "institutions.view": "View institution records",
    "institutions.manage": "Create/update institutions",
    "institutions.verify": "Verify institution documents",
    "staff.manage": "Manage institution staff and roles",
    "clients.view": "View client registry",
    "clients.manage": "Create and update clients",
    "cases.view": "View cases",
    "cases.manage": "Create and update cases",
    "cases.assign": "Assign cases to staff",
    "case_logs.internal": "Write/read internal case notes",
    "case_logs.publish": "Publish client-visible case updates",
    "documents.upload": "Upload documents",
    "documents.download": "Download authorized documents",
    "invoices.view": "View invoices",
    "invoices.manage": "Create and manage invoices",
    "payments.verify": "Verify payments",
    "finance.view": "View financial records",
    "subscriptions.view": "View subscription plans",
    "subscriptions.manage": "Manage institution subscriptions",
    "calendar.manage": "Manage calendar events",
    "meetings.manage": "Manage meetings",
    "chat.use": "Use chat and messaging",
    "notifications.view": "View notifications",
    "law_search.use": "Use AI-assisted law search",
    "signatures.manage": "Create and manage signature requests",
    "records.manage": "Manage eOffice records and libraries",
    "support.use": "Create and view support tickets",
    "audit.view": "View audit logs and security events",
    "settings.manage": "Manage system settings",
    "platform.manage": "Platform-wide administration",
}

ALL_PERMISSIONS = set(P.keys())

STAFF_ROLES = [INSTITUTION_ADMIN, MANAGING_PARTNER, ASSOCIATE_ADVOCATE, LEGAL_OFFICER, RECEPTIONIST, ACCOUNTANT]

ROLE_PERMISSIONS: dict[str, set[str]] = {
    SUPER_ADMIN: ALL_PERMISSIONS,
    INSTITUTION_ADMIN: ALL_PERMISSIONS - {"audit.view", "settings.manage", "platform.manage"},
    MANAGING_PARTNER: {
        "institutions.view", "staff.manage", "clients.view", "clients.manage",
        "cases.view", "cases.manage", "cases.assign", "case_logs.internal",
        "case_logs.publish", "documents.upload", "documents.download",
        "invoices.view", "invoices.manage", "payments.verify", "finance.view",
        "subscriptions.view", "subscriptions.manage", "calendar.manage",
        "meetings.manage", "chat.use", "notifications.view", "law_search.use",
        "signatures.manage", "records.manage", "support.use",
    },
    ASSOCIATE_ADVOCATE: {
        "institutions.view", "clients.view", "cases.view", "cases.manage",
        "case_logs.internal", "case_logs.publish", "documents.upload",
        "documents.download", "invoices.view", "calendar.manage",
        "meetings.manage", "chat.use", "notifications.view", "law_search.use",
        "records.manage", "support.use",
    },
    LEGAL_OFFICER: {
        "institutions.view", "clients.view", "clients.manage", "cases.view",
        "cases.manage", "case_logs.internal", "case_logs.publish",
        "documents.upload", "documents.download", "invoices.view",
        "calendar.manage", "meetings.manage", "chat.use", "notifications.view",
        "law_search.use", "records.manage", "support.use",
    },
    RECEPTIONIST: {
        "institutions.view", "clients.view", "clients.manage", "cases.view",
        "documents.upload", "documents.download", "calendar.manage",
        "meetings.manage", "chat.use", "notifications.view", "support.use",
    },
    ACCOUNTANT: {
        "institutions.view", "clients.view", "cases.view", "invoices.view",
        "invoices.manage", "payments.verify", "finance.view",
        "subscriptions.view", "notifications.view", "support.use",
    },
    CLIENT: {
        "cases.view", "documents.download", "invoices.view",
        "calendar.manage", "meetings.manage", "chat.use",
        "notifications.view", "support.use", "signatures.manage",
    },
    VISITOR: {"cases.view"},  # strictly limited to explicitly shared cases
}


def permissions_for(role_codes: list[str]) -> set[str]:
    result: set[str] = set()
    for code in role_codes:
        result |= ROLE_PERMISSIONS.get(code, set())
    return result


def has_permission(role_codes: list[str], permission: str) -> bool:
    return permission in permissions_for(role_codes)
