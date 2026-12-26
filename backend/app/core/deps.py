"""FastAPI dependencies: authentication, RBAC and tenant/case scoping."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Callable
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import JWTError

from .config import SECRET_KEY, ALGORITHM, SUPER_ADMIN_EMAIL
from .database import get_db
from .permissions import has_permission
from .security import decode_token
from app.models.entities import User, Staff, Client, Case, Session as UserSession, AuditLog
from .security import get_client_ip

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


@dataclass
class CurrentUser:
    id: UUID
    email: str
    full_name: str
    role_codes: list[str]
    institution_ids: list[UUID]
    client_id: UUID | None
    staff_profiles: list[UUID]
    is_superadmin: bool
    platform: str
    jti: str

    @property
    def is_staff(self) -> bool:
        from .permissions import STAFF_ROLES
        return any(role in STAFF_ROLES for role in self.role_codes)

    @property
    def is_client(self) -> bool:
        return self.client_id is not None


def _load_principal(db: Session, user: User) -> tuple[list[str], list[UUID], UUID | None, list[UUID]]:
    roles: list[str] = []
    institution_ids: list[UUID] = []
    client_id: UUID | None = None
    staff_profiles: list[UUID] = []

    for staff in (user.staff_profile or []):
        if staff.is_active:
            roles.append(staff.role.code)
            institution_ids.append(staff.institution_id)
            staff_profiles.append(staff.id)
    if user.client_profile:
        client_id = user.client_profile.id
        institution_ids.append(user.client_profile.institution_id)
        roles.append("CLIENT")
    # System admin role (SRS 8.1) - separate from institution staff roles.
    if getattr(user, "system_admin_role_code", None):
        roles.append(user.system_admin_role_code)
    if user.is_superadmin and "SUPER_ADMIN" not in roles:
        roles.append("SUPER_ADMIN")
    return roles, list(dict.fromkeys(institution_ids)), client_id, staff_profiles


async def get_current_user(
    request: Request,
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    try:
        payload = decode_token(token)
    except (JWTError, HTTPException):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    jti = payload.get("jti")
    subject = payload.get("sub")
    if not jti or not subject:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed token")

    session = db.query(UserSession).filter(UserSession.access_jti == jti).first()
    if not session or session.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked")

    user = db.query(User).filter(User.id == UUID(subject)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account inactive")

    roles, institution_ids, client_id, staff_profiles = _load_principal(db, user)
    if not roles:
        # Authenticated, but no active workspace membership (e.g. institution
        # registration still pending verification — staff rows stay inactive
        # until approval). 403, not 401: the session itself is valid.
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail={
            "code": "NO_ROLE_ASSIGNED",
            "message": "Your account is not yet active in any workspace. If you registered an institution, it is pending verification and activates on approval.",
        })

    return CurrentUser(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role_codes=roles,
        institution_ids=institution_ids,
        client_id=client_id,
        staff_profiles=staff_profiles,
        is_superadmin=user.is_superadmin,
        platform=payload.get("platform", session.platform),
        jti=jti,
    )


def require_system_admin_account() -> Callable:
    """Restrict a route to the single authorized System Administrator account.

    Used for protected administrative surfaces (e.g. /api/v1/admin). Any other
    authenticated account (even one with SUPER_ADMIN role codes) is rejected.
    Authorization is based on the authenticated DB-backed account identity,
    active status (enforced by get_current_user), and the configured exclusive
    administrator email. Email comparison is normalized case-insensitively.
    """
    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        normalized = (current.email or "").strip().lower()
        if not SUPER_ADMIN_EMAIL or normalized != SUPER_ADMIN_EMAIL:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="System administrator account required")
        # Defense in depth: ensure this identity is actually a system admin account.
        if not current.is_superadmin and "SUPER_ADMIN" not in (current.role_codes or []) and "SYSTEM_ADMINISTRATOR" not in (current.role_codes or []):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="System administrator account required")
        return current
    return dependency


def require_permission(permission: str) -> Callable:
    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current.is_superadmin and not has_permission(current.role_codes, permission):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Permission denied: {permission}")
        return current
    return dependency


def require_system_permission(permission: str) -> Callable:
    """Require permission AND a system-admin role (prevents institution-role privilege escalation)."""
    from .permissions import SYSTEM_ADMIN_ROLES
    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current.is_superadmin and not any(r in SYSTEM_ADMIN_ROLES for r in current.role_codes):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="System administrator role required")
        if not current.is_superadmin and not has_permission(current.role_codes, permission):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Permission denied: {permission}")
        return current
    return dependency


def require_system_admin_account() -> Callable:
    """Restrict a route to the single authorized Super Administrator account.

    The authenticated user's verified email must match the server-configured
    SUPER_ADMIN_EMAIL (trimmed + lowercased), and the account must actually
    hold super-admin privileges. Fails closed when SUPER_ADMIN_EMAIL is unset.
    Used for payment verification and other exclusive admin surfaces; regular
    system-role permission checks remain available for lesser admin APIs.
    """
    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        normalized = (current.email or "").strip().lower()
        if not SUPER_ADMIN_EMAIL or normalized != SUPER_ADMIN_EMAIL:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="System administrator account required")
        if not current.is_superadmin and "SUPER_ADMIN" not in (current.role_codes or []) and "SYSTEM_ADMINISTRATOR" not in (current.role_codes or []):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="System administrator account required")
        return current
    return dependency


def require_role(*roles: str) -> Callable:
    allowed = set(roles)

    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current.is_superadmin:
            return current
        if not allowed.intersection(current.role_codes):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Role not allowed")
        return current
    return dependency


def institution_scope(institution_id: UUID, current: CurrentUser) -> UUID:
    """Return the institution id if accessible, else raise 403."""
    if current.is_superadmin:
        return institution_id
    if institution_id not in current.institution_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-institution access denied")
    return institution_id


def require_approved_institution(db: Session, current: CurrentUser) -> None:
    """Block operational actions until the institution is approved (SRS rule)."""
    if current.is_superadmin or not current.is_staff:
        return
    from app.models.entities import Institution
    if not current.institution_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No institution context")
    institution = db.query(Institution).filter(Institution.id == current.institution_ids[0]).first()
    if not institution:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Institution not found")
    if institution.status != "Approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Institution must be approved before operational use (current status: {institution.status})",
        )


def can_access_case(db: Session, case: Case, current: CurrentUser) -> bool:
    if current.is_superadmin:
        return True
    if case.institution_id not in current.institution_ids:
        return False
    if current.is_staff:
        return True
    if current.is_client:
        if case.client_id == current.client_id:
            return True
        from app.models.entities import CaseClient
        return db.query(CaseClient).filter(
            CaseClient.case_id == case.id, CaseClient.client_id == current.client_id
        ).first() is not None
    # Visitor: only if explicitly shared (case_followers)
    return any(u.id == current.id for u in case.followers)


def get_accessible_case(db: Session, case_id: UUID, current: CurrentUser) -> Case:
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    if not can_access_case(db, case, current):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Case access denied")
    return case


def write_audit(
    db: Session,
    current: CurrentUser | None,
    action: str,
    request: Request | None = None,
    entity_type: str | None = None,
    entity_id: UUID | None = None,
    details: dict | None = None,
    purpose_note: str | None = None,
    status: str = "success",
) -> None:
    db.add(AuditLog(
        actor_id=current.id if current else None,
        institution_id=current.institution_ids[0] if current and current.institution_ids else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        purpose_note=purpose_note,
        ip_address=get_client_ip(request) if request else None,
        status=status,
    ))
