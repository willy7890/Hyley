"""Idempotent seed for roles, permissions and subscription plans."""

from __future__ import annotations

from sqlalchemy.orm import Session

from .permissions import ROLE_PERMISSIONS, P
from app.models.entities import Permission, Role, SubscriptionPlan, User

# SRS Section 9 (supplied): monthly price (TZS), legal officials, registered clients.
# Other capability rows not supplied by SRS 9 are preserved as existing configuration and marked incomplete.
# Official pricing (TZS/month): FREE 0, COMPACT 200,000, ULTIMATE 350,000,
# ENTERPRISE custom (-1 sentinel, never a fixed price). Limits per SRS 9 spec.
PLAN_DEFS = [
    ("FREE", "Free", "For new institutions getting started.", 0, {
        "storage_mb": 0, "legal_officers": 1, "clients": 1, "signatures_per_month": 5,
    }),
    ("COMPACT", "Compact", "For small practices.", 200000, {
        "storage_mb": 100, "legal_officers": 10, "clients": 100, "signatures_per_month": 50,
    }),
    ("ULTIMATE", "Ultimate", "For growing firms.", 350000, {
        "storage_mb": 1024, "legal_officers": 50, "clients": 500, "signatures_per_month": 500,
    }),
    ("ENTERPRISE", "Enterprise", "Custom limits and dedicated support.", -1, {
        "storage_mb": None, "legal_officers": -1, "clients": None, "signatures_per_month": -1,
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
            if getattr(plan, "currency", None) != "TZS":
                plan.currency = "TZS"
            existing_limits = dict(plan.limits or {})
            existing_limits.pop("storage_gb", None)  # superseded by storage_mb (spec)
            existing_limits.update(limits)
            plan.limits = existing_limits
    db.commit()


def bootstrap_system_admin(db: Session) -> None:
    """Provision the initial System Administrator from explicit environment config.

    Security properties:
    - No public registration path grants admin privileges.
    - Credentials are read from env (never hardcoded, never exposed to frontend).
    - Idempotent: provisions/associates the configured bootstrap email only.
    - Does not create duplicate admins and does not escalate unrelated accounts.
    - Ensures only the authorized email holds SUPER_ADMIN privileges.
    """
    from .config import BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_FULL_NAME
    from .security import get_password_hash

    if not BOOTSTRAP_ADMIN_EMAIL:
        return
    if not BOOTSTRAP_ADMIN_PASSWORD:
        raise RuntimeError("BOOTSTRAP_ADMIN_PASSWORD is required when BOOTSTRAP_ADMIN_EMAIL is set")

    email = BOOTSTRAP_ADMIN_EMAIL.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        # Idempotent association: ensure the bootstrap account is an active system admin.
        changed = False
        if not existing.is_superadmin:
            existing.is_superadmin = True
            changed = True
        if existing.system_admin_role_code != "SUPER_ADMIN":
            existing.system_admin_role_code = "SUPER_ADMIN"
            changed = True
        if not existing.is_active:
            existing.is_active = True
            changed = True
        if not existing.full_name:
            existing.full_name = BOOTSTRAP_ADMIN_FULL_NAME
            changed = True
        # Security correction: remove SUPER_ADMIN from any other account (no user deletion/data loss).
        others = db.query(User).filter(User.email != email).filter(
            (User.is_superadmin == True) | (User.system_admin_role_code == "SUPER_ADMIN")  # noqa: E712
        ).all()
        for other in others:
            other.is_superadmin = False
            if other.system_admin_role_code == "SUPER_ADMIN":
                other.system_admin_role_code = None
            changed = True
        if changed:
            db.commit()
        return

    # Security correction before creating: ensure no other account holds SUPER_ADMIN.
    others = db.query(User).filter(User.email != email).filter(
        (User.is_superadmin == True) | (User.system_admin_role_code == "SUPER_ADMIN")  # noqa: E712
    ).all()
    for other in others:
        other.is_superadmin = False
        if other.system_admin_role_code == "SUPER_ADMIN":
            other.system_admin_role_code = None

    user = User(
        email=email,
        password_hash=get_password_hash(BOOTSTRAP_ADMIN_PASSWORD),
        full_name=BOOTSTRAP_ADMIN_FULL_NAME,
        is_active=True,
        is_superadmin=True,
        system_admin_role_code="SUPER_ADMIN",
    )
    db.add(user)
    db.commit()
