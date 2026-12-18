"""Idempotent seed for roles, permissions and subscription plans."""

from __future__ import annotations

from sqlalchemy.orm import Session

from .permissions import ROLE_PERMISSIONS, P
from app.models.entities import Permission, Role, SubscriptionPlan

PLAN_DEFS = [
    ("FREE", "Free", "For new institutions getting started.", 0, {
        "storage_gb": 1, "legal_officers": 1, "clients": 10, "signatures_per_month": 5,
    }),
    ("COMPACT", "Compact", "For small practices.", 29, {
        "storage_gb": 10, "legal_officers": 5, "clients": 100, "signatures_per_month": 50,
    }),
    ("ULTIMATE", "Ultimate", "For growing firms.", 99, {
        "storage_gb": 100, "legal_officers": 25, "clients": 1000, "signatures_per_month": 500,
    }),
    ("ENTERPRISE", "Enterprise", "Custom limits and dedicated support.", -1, {
        "storage_gb": 1000, "legal_officers": -1, "clients": -1, "signatures_per_month": -1,
    }),
]

PLAN_FEATURES = {
    "FREE": {"cases": True, "clients": True, "chat": True, "law_search": False, "eoffice": False, "signatures": False},
    "COMPACT": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True},
    "ULTIMATE": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True},
    "ENTERPRISE": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True, "custom_limits": True},
}


def seed_database(db: Session) -> None:
    """Safe to call on every startup — only inserts what is missing."""
    for code, description in P.items():
        if not db.query(Permission).filter(Permission.code == code).first():
            db.add(Permission(code=code, description=description))
    db.flush()

    perm_map = {p.code: p for p in db.query(Permission).all()}
    for code, permission_codes in ROLE_PERMISSIONS.items():
        role = db.query(Role).filter(Role.code == code).first()
        if not role:
            role = Role(name=code.replace("_", " ").title(), code=code, is_system=True)
            db.add(role)
            db.flush()
        role.permissions = [perm_map[pc] for pc in permission_codes if pc in perm_map]

    for code, name, description, price, limits in PLAN_DEFS:
        if not db.query(SubscriptionPlan).filter(SubscriptionPlan.code == code).first():
            db.add(SubscriptionPlan(
                code=code, name=name, description=description,
                price_monthly=price, features=PLAN_FEATURES[code], limits=limits,
                is_active=True,
            ))
    db.commit()
