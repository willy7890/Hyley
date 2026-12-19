"""Idempotent seed for roles, permissions and subscription plans."""

from __future__ import annotations

from sqlalchemy.orm import Session

from .permissions import ROLE_PERMISSIONS, P
from app.models.entities import Permission, Role, SubscriptionPlan

# SRS Section 9 (supplied): monthly price (TZS), legal officials, registered clients.
# Other capability rows not supplied by SRS 9 are preserved as existing configuration and marked incomplete.
PLAN_DEFS = [
    ("FREE", "Free", "For new institutions getting started.", 0, {
        "storage_gb": 1, "legal_officers": 1, "clients": 1, "signatures_per_month": 5,
    }),
    ("COMPACT", "Compact", "For small practices.", 200000, {
        "storage_gb": 10, "legal_officers": 10, "clients": 100, "signatures_per_month": 50,
    }),
    ("ULTIMATE", "Ultimate", "For growing firms.", 350000, {
        "storage_gb": 100, "legal_officers": 50, "clients": 500, "signatures_per_month": 500,
    }),
    ("ENTERPRISE", "Enterprise", "Custom limits and dedicated support.", -1, {
        "storage_gb": 1000, "legal_officers": -1, "clients": None, "signatures_per_month": -1,
    }),
]

PLAN_FEATURES = {
    "FREE": {"cases": True, "clients": True, "chat": True, "law_search": False, "eoffice": False, "signatures": False},
    "COMPACT": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True},
    "ULTIMATE": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True},
    "ENTERPRISE": {"cases": True, "clients": True, "chat": True, "law_search": True, "eoffice": True, "signatures": True, "custom_limits": True},
}


def seed_database(db: Session) -> None:
    """Safe to call on every startup — only inserts what is missing; updates SRS-supplied plan fields."""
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
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == code).first()
        if not plan:
            db.add(SubscriptionPlan(
                code=code, name=name, description=description,
                price_monthly=price, features=PLAN_FEATURES[code], limits=limits,
                is_active=True,
            ))
        else:
            # Apply supplied SRS 9 values without inventing missing capability rows.
            plan.price_monthly = price
            existing_limits = dict(plan.limits or {})
            existing_limits.update({k: v for k, v in limits.items() if k in ("legal_officers", "clients")})
            plan.limits = existing_limits
    db.commit()
