"""Administration: dashboard, users, audit, support, law search and settings."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, text as sa_text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, require_permission, require_system_permission, require_system_admin_account, write_audit
from app.core.security import get_password_hash, verify_password
from app.api.v1.finance import enforce_limit
from app.models.entities import (
    AccountTransferRequest, AuditLog, Case, CaseAssignment, Client, Document, ExceptionalCaseAccessGrant, Institution, InstitutionSubscription, Invoice,
    Notification, OtpCode, Payment, Role, SecurityEvent, StaffCaseCategory, StaffFeaturePermission, SubscriptionPayment,
    SupportMessage, SupportTicket, User, Staff,
)
from app.schemas import (
    AuditLogOut, Page, SupportMessageCreate, SupportTicketCreate,
    SupportTicketUpdate, UserCreate,
)

router = APIRouter(prefix="/admin", tags=["Administration"])
support_router = APIRouter(prefix="/support", tags=["Support"])
search_router = APIRouter(prefix="/law-search", tags=["Law Search"])


def _can_view_financials(current: CurrentUser) -> bool:
    if current.is_superadmin:
        return True
    from app.core.permissions import has_permission
    return has_permission(current.role_codes, "finance.view") or has_permission(current.role_codes, "subscriptions.view")


@router.get("/dashboard", dependencies=[Depends(require_system_admin_account())])
def dashboard(db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("institutions.view"))):
    # Institutions grouped by status (real DB)
    inst_q = db.query(Institution)
    total_institutions = inst_q.count()
    status_breakdown = dict(db.query(Institution.status, func.count(Institution.id)).group_by(Institution.status).all())

    users_total = db.query(func.count(User.id)).scalar() or 0
    clients_total = db.query(func.count(Client.id)).scalar() or 0
    cases_total = db.query(func.count(Case.id)).scalar() or 0

    subscriptions_breakdown = dict(db.query(InstitutionSubscription.status, func.count(InstitutionSubscription.id)).group_by(InstitutionSubscription.status).all())
    subscriptions_total = sum(subscriptions_breakdown.values())

    # Revenue: confirmed only. Exclude pending/failed.
    revenue = None
    if _can_view_financials(current):
        confirmed_subscription = db.query(func.coalesce(func.sum(SubscriptionPayment.amount), 0)).filter(SubscriptionPayment.status.in_(["Paid", "Confirmed", "Completed", "Success"])).scalar() or 0
        confirmed_invoice = db.query(func.coalesce(func.sum(Payment.amount), 0)).filter(Payment.status.in_(["Verified", "Paid", "Confirmed", "Completed", "Success"])).scalar() or 0
        revenue = {
            "confirmed_subscription_revenue": float(confirmed_subscription),
            "confirmed_invoice_payments": float(confirmed_invoice),
            "confirmed_total": float(confirmed_subscription + confirmed_invoice),
            "currency_note": "Amounts reflect confirmed payment records only; pending/failed payments excluded.",
        }

    # System health: actual checks
    health_checks = {}
    overall = "healthy"
    try:
        db.execute(sa_text("SELECT 1"))
        health_checks["database"] = {"status": "ok"}
    except Exception as e:
        health_checks["database"] = {"status": "error", "detail": str(type(e).__name__)}
        overall = "degraded"
    # These integrations are not live-checked here; report unknown honestly.
    health_checks["storage"] = {"status": "unknown", "detail": "No active storage health probe configured."}
    health_checks["notifications"] = {"status": "unknown", "detail": "External notification delivery not configured/probed."}
    if any(v.get("status") == "error" for v in health_checks.values()):
        overall = "degraded"

    alerts_total = db.query(func.count(SecurityEvent.id)).filter(SecurityEvent.severity.in_(["HIGH", "CRITICAL"])).scalar() or 0
    recent_alerts = db.query(SecurityEvent).filter(SecurityEvent.severity.in_(["HIGH", "CRITICAL"])).order_by(SecurityEvent.created_at.desc()).limit(10).all()

    return {
        "total_institutions": total_institutions,
        "institutions_by_status": status_breakdown,
        "status_breakdown": status_breakdown,  # backward compat
        "total_users": users_total,
        "total_clients": clients_total,
        "total_cases": cases_total,
        "subscriptions": {
            "total": subscriptions_total,
            "by_status": subscriptions_breakdown,
            "pending_subscription_payments": db.query(func.count(SubscriptionPayment.id)).filter(SubscriptionPayment.status == "Pending").scalar() or 0,
        },
        "revenue": revenue,
        "system_health": {
            "overall": overall,
            "checks": health_checks,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        },
        "alerts": {
            "total": alerts_total,
            "recent": [
                {"id": a.id, "event_type": a.event_type, "severity": a.severity, "created_at": a.created_at}
                for a in recent_alerts
            ],
        },
        "security_alerts": alerts_total,  # backward compat
        # legacy fields kept for existing frontend
        "litigation_cases": db.query(func.count(Case.id)).filter(Case.category == "litigation").scalar() or 0,
        "non_litigation_cases": db.query(func.count(Case.id)).filter(Case.category == "non_litigation").scalar() or 0,
        "total_documents": db.query(func.count(Document.id)).scalar() or 0,
        "storage_bytes": int(db.query(func.coalesce(func.sum(Document.size_bytes), 0)).scalar() or 0),
    }


@router.get("/users", response_model=Page, dependencies=[Depends(require_system_admin_account())])
def list_users(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("staff.manage")),
):
    query = db.query(User)
    if not current.is_superadmin:
        query = query.filter(User.id.in_(
            db.query(Staff.user_id).filter(Staff.institution_id.in_(current.institution_ids))
        ))
    total = query.count()
    items = query.offset((page - 1) * size).limit(size).all()
    return Page(items=[
        {"id": u.id, "email": u.email, "full_name": u.full_name,
         "is_active": u.is_active, "crn": u.crn}
        for u in items
    ], total=total, page=page, size=size)


@router.post("/users", status_code=201, dependencies=[Depends(require_system_admin_account())])
def create_user(
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("staff.manage")),
):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    if payload.institution_id:
        from app.core.deps import institution_scope, require_approved_institution
        institution_scope(payload.institution_id, current)
        require_approved_institution(db, current)
        # Subscription gate (SRS 5 B): enforce configured staff/user limit.
        current_staff_count = db.query(Staff).filter(Staff.institution_id == payload.institution_id, Staff.is_active == True).count()  # noqa: E712
        enforce_limit(db, payload.institution_id, "legal_officers", current_staff_count)
    role = db.query(Role).filter(Role.code == payload.role_code).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    # Prevent institution admins from assigning system-wide administrative roles (SRS 8.1/8.3)
    from app.core.permissions import is_system_admin_role, SYSTEM_ADMIN_ROLES
    if is_system_admin_role(payload.role_code):
        if not current.is_superadmin and not any(r in SYSTEM_ADMIN_ROLES for r in current.role_codes):
            raise HTTPException(status_code=403, detail="System administrator role required to assign system roles")
        raise HTTPException(status_code=403, detail="System administrative roles must be assigned via the protected role-change workflow")
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        phone=payload.phone,
        password_hash=get_password_hash(payload.password),
    )
    db.add(user)
    db.flush()
    if payload.institution_id:
        db.add(Staff(user_id=user.id, institution_id=payload.institution_id, role_id=role.id, is_active=True))
    write_audit(db, current, "USER_CREATED", request, "user", user.id,
                details={"role": payload.role_code, "institution_id": str(payload.institution_id) if payload.institution_id else None})
    db.commit()
    return {"id": user.id, "email": user.email}


@router.get("/roles", dependencies=[Depends(require_system_admin_account())])
def list_roles(db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    return [
        {"id": r.id, "name": r.name, "code": r.code, "permissions": [p.code for p in r.permissions]}
        for r in db.query(Role).all()
    ]


@router.get("/audit", response_model=Page[AuditLogOut], dependencies=[Depends(require_system_admin_account())])
def list_audit(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    action: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("audit.view")),
):
    query = db.query(AuditLog)
    if not current.is_superadmin:
        query = query.filter(AuditLog.institution_id.in_(current.institution_ids))
    if action:
        query = query.filter(AuditLog.action == action)
    total = query.count()
    items = query.order_by(AuditLog.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


@router.get("/security-events", dependencies=[Depends(require_system_admin_account())])
def security_events(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("audit.view")),
):
    query = db.query(SecurityEvent)
    if not current.is_superadmin:
        query = query.filter(SecurityEvent.institution_id.in_(current.institution_ids))
    return query.order_by(SecurityEvent.created_at.desc()).limit(200).all()


# --------------------------------------------------------------------------- #
# Law search ( searches case titles/descriptions the caller is authorized for )
# --------------------------------------------------------------------------- #

@search_router.get("")
def law_search(
    q: str = Query(min_length=2),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("law_search.use")),
):
    from app.api.v1.finance import enforce_feature
    if current.institution_ids and not current.is_superadmin:
        enforce_feature(db, current.institution_ids[0], "law_search")
    query = db.query(Case).filter(
        Case.title.ilike(f"%{q}%") | Case.description.ilike(f"%{q}%")
    )
    if not current.is_superadmin:
        query = query.filter(Case.institution_id.in_(current.institution_ids))
    if current.is_client:
        query = query.filter(Case.client_id == current.client_id)
    return [
        {"id": c.id, "case_number": c.case_number, "title": c.title, "status": c.status}
        for c in query.limit(50).all()
    ]


# --------------------------------------------------------------------------- #
# Support
# --------------------------------------------------------------------------- #

@support_router.get("/tickets")
def list_tickets(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    query = db.query(SupportTicket)
    if not current.is_superadmin:
        query = query.filter(SupportTicket.requester_id == current.id)
    return query.order_by(SupportTicket.created_at.desc()).limit(100).all()


@support_router.post("/tickets", status_code=201)
def create_ticket(
    payload: SupportTicketCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    ticket = SupportTicket(
        institution_id=current.institution_ids[0] if current.institution_ids else None,
        requester_id=current.id,
        subject=payload.subject,
        category=payload.category,
        priority=payload.priority,
    )
    db.add(ticket)
    db.flush()
    db.add(SupportMessage(ticket_id=ticket.id, sender_id=current.id, content=payload.description))
    db.commit()
    return {"id": ticket.id, "status": ticket.status}


@support_router.post("/tickets/{ticket_id}/messages", status_code=201)
def add_ticket_message(
    ticket_id: UUID,
    payload: SupportMessageCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.requester_id != current.id and not current.is_superadmin and not current.is_staff:
        raise HTTPException(status_code=403, detail="Ticket access denied")
    message = SupportMessage(ticket_id=ticket.id, sender_id=current.id, content=payload.content)
    db.add(message)
    db.commit()
    return {"id": message.id}


@support_router.get("/tickets/{ticket_id}/messages")
def list_ticket_messages(
    ticket_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.requester_id != current.id and not current.is_superadmin and not current.is_staff:
        raise HTTPException(status_code=403, detail="Ticket access denied")
    return db.query(SupportMessage).filter(
        SupportMessage.ticket_id == ticket_id
    ).order_by(SupportMessage.created_at.asc()).all()


@support_router.patch("/tickets/{ticket_id}")
def update_ticket(
    ticket_id: UUID,
    payload: SupportTicketUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("support.use")),
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.requester_id != current.id and not current.is_superadmin and not current.is_staff:
        raise HTTPException(status_code=403, detail="Ticket access denied")
    previous = ticket.status
    ticket.status = payload.status
    if payload.status in ("Resolved", "Closed"):
        ticket.resolved_at = datetime.now(timezone.utc)
    write_audit(
        db, current, "SUPPORT_TICKET_UPDATED", request, "support_ticket", ticket_id,
        details={"from": previous, "to": payload.status},
    )
    db.commit()
    return {"id": ticket.id, "status": ticket.status}



# --------------------------------------------------------------------------- #
# Administrative role changes (SRS 8.1.3) - strong auth + audit
# --------------------------------------------------------------------------- #

def _role_change_destination(admin_id: UUID, target_user_id: UUID, new_role_code: str) -> str:
    return f"rolechange:{admin_id}:{target_user_id}:{new_role_code}"


@router.post("/users/{user_id}/role-change/request", dependencies=[Depends(require_system_admin_account())])
def request_admin_role_change(
    user_id: UUID,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("settings.manage")),
):
    """Step 1: re-authenticate (password) and issue OTP for administrative role change."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    new_role_code = (payload.get("new_role_code") or "").strip()
    password = payload.get("password") or ""
    if not new_role_code:
        raise HTTPException(status_code=422, detail="new_role_code is required")
    from app.core.permissions import is_system_admin_role, SYSTEM_ADMIN_ROLES
    from app.core.config import SYSTEM_ADMIN_EMAIL
    if not is_system_admin_role(new_role_code) and new_role_code != "NONE":
        raise HTTPException(status_code=422, detail="Only system administrative roles can be assigned here")
    # Exclusive SUPER_ADMIN identity: only the configured system admin email may hold SUPER_ADMIN.
    if new_role_code == "SUPER_ADMIN":
        if not current.is_superadmin:
            raise HTTPException(status_code=403, detail="Only Super Administrator can assign Super Administrator role")
        if (target.email or "").strip().lower() != (SYSTEM_ADMIN_EMAIL or ""):
            raise HTTPException(status_code=403, detail="SUPER_ADMIN role can only be assigned to the authorized system administrator account")
    if (target.email or "").strip().lower() == (SYSTEM_ADMIN_EMAIL or "") and new_role_code != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="The authorized system administrator account cannot be demoted from SUPER_ADMIN")
    # Re-authentication
    admin_user = db.query(User).filter(User.id == current.id).first()
    if not admin_user or not verify_password(password, admin_user.password_hash):
        write_audit(db, current, "ADMIN_ROLE_CHANGE_AUTH_FAILED", request, "user", target.id,
                    details={"reason": "password_reauth_failed", "requested_role": new_role_code})
        db.commit()
        raise HTTPException(status_code=401, detail="Re-authentication failed")

    code = f"{secrets.randbelow(1_000_000):06d}"
    destination = _role_change_destination(current.id, target.id, new_role_code)
    # invalidate previous unused OTPs for same action
    db.query(OtpCode).filter(OtpCode.destination == destination, OtpCode.purpose == "role_change", OtpCode.consumed_at.is_(None)).delete()
    db.add(OtpCode(
        destination=destination,
        code_hash=_sha256(code),
        purpose="role_change",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    ))
    write_audit(db, current, "ADMIN_ROLE_CHANGE_OTP_ISSUED", request, "user", target.id,
                details={"target_user_id": str(target.id), "previous_role": target.system_admin_role_code,
                         "requested_role": new_role_code, "auth_confirmation": "password_verified"})
    db.commit()
    result = {"status": "otp_required", "target_user_id": str(target.id), "requested_role": new_role_code}
    from app.core.config import DEBUG, ENVIRONMENT
    if DEBUG and ENVIRONMENT == "development":
        result["dev_otp"] = code
    return result


@router.post("/users/{user_id}/role-change/confirm", dependencies=[Depends(require_system_admin_account())])
def confirm_admin_role_change(
    user_id: UUID,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("settings.manage")),
):
    """Step 2: verify OTP and apply administrative role change (SRS 8.1.3)."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    new_role_code = (payload.get("new_role_code") or "").strip()
    otp = (payload.get("otp") or "").strip()
    if not new_role_code or not otp:
        raise HTTPException(status_code=422, detail="new_role_code and otp are required")
    from app.core.permissions import is_system_admin_role
    from app.core.config import SYSTEM_ADMIN_EMAIL
    if not is_system_admin_role(new_role_code) and new_role_code != "NONE":
        raise HTTPException(status_code=422, detail="Only system administrative roles can be assigned here")
    if new_role_code == "SUPER_ADMIN":
        if not current.is_superadmin:
            raise HTTPException(status_code=403, detail="Only Super Administrator can assign Super Administrator role")
        if (target.email or "").strip().lower() != (SYSTEM_ADMIN_EMAIL or ""):
            raise HTTPException(status_code=403, detail="SUPER_ADMIN role can only be assigned to the authorized system administrator account")
    if (target.email or "").strip().lower() == (SYSTEM_ADMIN_EMAIL or "") and new_role_code != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="The authorized system administrator account cannot be demoted from SUPER_ADMIN")

    destination = _role_change_destination(current.id, target.id, new_role_code)
    record = db.query(OtpCode).filter(
        OtpCode.destination == destination,
        OtpCode.purpose == "role_change",
        OtpCode.consumed_at.is_(None),
    ).order_by(OtpCode.created_at.desc()).first()
    if not record:
        raise HTTPException(status_code=400, detail="No pending role change request")
    if record.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="OTP expired")
    if record.attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many OTP attempts")
    if _sha256(otp) != record.code_hash:
        record.attempts += 1
        write_audit(db, current, "ADMIN_ROLE_CHANGE_OTP_FAILED", request, "user", target.id,
                    details={"target_user_id": str(target.id), "requested_role": new_role_code, "attempts": record.attempts})
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid OTP")

    previous_role = target.system_admin_role_code
    previous_is_superadmin = target.is_superadmin
    if new_role_code == "NONE":
        target.system_admin_role_code = None
        # do not remove is_superadmin flag automatically except if it was SUPER_ADMIN role assignment; keep conservative
        if previous_role == "SUPER_ADMIN":
            target.is_superadmin = False
    elif new_role_code == "SUPER_ADMIN":
        target.system_admin_role_code = "SUPER_ADMIN"
        target.is_superadmin = True
    else:
        target.system_admin_role_code = new_role_code
        if previous_role == "SUPER_ADMIN" and not previous_is_superadmin:
            pass
        # if demoting from super admin role code, only clear flag when explicitly changed
        if previous_role == "SUPER_ADMIN":
            target.is_superadmin = False

    record.consumed_at = datetime.now(timezone.utc)
    write_audit(db, current, "ADMIN_ROLE_CHANGED", request, "user", target.id,
                details={
                    "target_user_id": str(target.id),
                    "previous_role": previous_role,
                    "new_role": target.system_admin_role_code,
                    "previous_is_superadmin": previous_is_superadmin,
                    "new_is_superadmin": target.is_superadmin,
                    "auth_confirmation": "password_and_otp_verified",
                    "actor_user_id": str(current.id),
                })
    db.commit()
    return {"status": "ok", "target_user_id": str(target.id), "previous_role": previous_role, "new_role": target.system_admin_role_code}

# --------------------------------------------------------------------------- #
# Staff case-category restrictions (SRS 4 D2)
# --------------------------------------------------------------------------- #

@router.get("/staff/{staff_id}/case-categories", dependencies=[Depends(require_system_admin_account())])
def get_staff_case_categories(staff_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    rows = db.query(StaffCaseCategory).filter(StaffCaseCategory.staff_id == staff_id).all()
    return {"staff_id": staff_id, "categories": [r.category for r in rows]}


@router.put("/staff/{staff_id}/case-categories", dependencies=[Depends(require_system_admin_account())])
def set_staff_case_categories(staff_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    categories = payload.get("categories", [])
    allowed = {"litigation", "non_litigation"}
    for c in categories:
        if c not in allowed:
            raise HTTPException(status_code=422, detail=f"Invalid category: {c}")
    db.query(StaffCaseCategory).filter(StaffCaseCategory.staff_id == staff_id).delete()
    for c in set(categories):
        db.add(StaffCaseCategory(staff_id=staff_id, category=c))
    write_audit(db, current, "STAFF_CASE_CATEGORIES_UPDATED", request, "staff", staff_id, details={"categories": list(set(categories))})
    db.commit()
    return {"staff_id": staff_id, "categories": list(set(categories))}


# --------------------------------------------------------------------------- #
# Account transfer (SRS 4 B) - minimal atomic workflow
# --------------------------------------------------------------------------- #

def _sha256(value: str) -> str:
    import hashlib
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


@router.post("/account-transfer/request", status_code=201, dependencies=[Depends(require_system_admin_account())])
def request_account_transfer(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    """Initiate admin ownership transfer (SRS 4 B)."""
    if "INSTITUTION_ADMIN" not in current.role_codes and not current.is_superadmin:
        raise HTTPException(status_code=403, detail="Only institution admin can transfer ownership")
    institution_id = current.institution_ids[0] if current.institution_ids else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    recipient_email = (payload.get("recipient_email") or "").strip().lower()
    recipient_name = (payload.get("recipient_name") or "").strip()
    if not recipient_email:
        raise HTTPException(status_code=422, detail="recipient_email is required")
    recipient_user = db.query(User).filter(func.lower(User.email) == recipient_email).first()
    if not recipient_user:
        raise HTTPException(status_code=404, detail="Recipient not found")
    recipient_staff = db.query(Staff).filter(Staff.user_id == recipient_user.id, Staff.institution_id == institution_id, Staff.is_active == True).first()  # noqa: E712
    if not recipient_staff:
        raise HTTPException(status_code=403, detail="Recipient is not an eligible active staff member of this institution")
    # Re-authentication (password)
    password = payload.get("password") or ""
    initiator = db.query(User).filter(User.id == current.id).first()
    from app.core.security import verify_password
    if not initiator or not verify_password(password, initiator.password_hash):
        raise HTTPException(status_code=401, detail="Re-authentication failed")
    import secrets as _secrets
    code = f"{_secrets.randbelow(1_000_000):06d}"
    transfer = AccountTransferRequest(
        institution_id=institution_id,
        initiator_user_id=current.id,
        recipient_user_id=recipient_user.id,
        recipient_email=recipient_email,
        status="PENDING_OTP",
        otp_hash=_sha256(code),
        otp_expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        request_expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    db.add(transfer)
    write_audit(db, current, "ACCOUNT_TRANSFER_REQUESTED", request, "account_transfer_request", transfer.id,
                details={"recipient_user_id": str(recipient_user.id), "institution_id": str(institution_id)})
    db.commit()
    db.refresh(transfer)
    result = {"transfer_id": transfer.id, "status": transfer.status}
    from app.core.config import DEBUG, ENVIRONMENT
    if DEBUG and ENVIRONMENT == "development":
        result["dev_otp"] = code
    return result


@router.post("/account-transfer/{transfer_id}/confirm-otp")
def confirm_transfer_otp(transfer_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    transfer = db.query(AccountTransferRequest).filter(AccountTransferRequest.id == transfer_id).first()
    if not transfer or transfer.initiator_user_id != current.id:
        raise HTTPException(status_code=404, detail="Transfer request not found")
    if transfer.status != "PENDING_OTP":
        raise HTTPException(status_code=409, detail="Transfer is not awaiting OTP")
    if transfer.request_expires_at < datetime.now(timezone.utc) or transfer.otp_expires_at < datetime.now(timezone.utc):
        transfer.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="Transfer request expired")
    otp = (payload.get("otp") or "").strip()
    if transfer.otp_attempts >= 5:
        transfer.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=429, detail="Too many attempts")
    if _sha256(otp) != transfer.otp_hash:
        transfer.otp_attempts += 1
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid OTP")
    transfer.status = "PENDING_ACCEPTANCE"
    transfer.otp_hash = None
    write_audit(db, current, "ACCOUNT_TRANSFER_OTP_CONFIRMED", request, "account_transfer_request", transfer.id)
    # notify recipient
    db.add(Notification(user_id=transfer.recipient_user_id, institution_id=transfer.institution_id,
                        title="Administrator transfer request", body="You have an administrator transfer request awaiting your acceptance.", type="in_app"))
    db.commit()
    return {"transfer_id": transfer.id, "status": transfer.status}


@router.post("/account-transfer/{transfer_id}/accept")
def accept_account_transfer(transfer_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Recipient accepts transfer; role changes happen atomically (SRS 4 B2/B3)."""
    transfer = db.query(AccountTransferRequest).filter(AccountTransferRequest.id == transfer_id).first()
    if not transfer or transfer.recipient_user_id != current.id:
        raise HTTPException(status_code=404, detail="Transfer request not found")
    if transfer.status != "PENDING_ACCEPTANCE":
        raise HTTPException(status_code=409, detail="Transfer is not awaiting acceptance")
    if transfer.request_expires_at < datetime.now(timezone.utc):
        transfer.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="Transfer request expired")
    try:
        # Atomic role change
        admin_role = db.query(Role).filter(Role.code == "INSTITUTION_ADMIN").first()
        receptionist_role = db.query(Role).filter(Role.code == "RECEPTIONIST").first()
        if not admin_role or not receptionist_role:
            raise HTTPException(status_code=500, detail="Required roles not configured")
        initiator_staff = db.query(Staff).filter(Staff.user_id == transfer.initiator_user_id, Staff.institution_id == transfer.institution_id, Staff.is_active == True).all()  # noqa: E712
        recipient_staff = db.query(Staff).filter(Staff.user_id == transfer.recipient_user_id, Staff.institution_id == transfer.institution_id, Staff.is_active == True).first()  # noqa: E712
        if not recipient_staff:
            raise HTTPException(status_code=403, detail="Recipient is no longer an eligible staff member")
        # Ensure there is at least one admin after transfer (recipient will become admin)
        # demote current admin(s) for this institution to receptionist
        for s in initiator_staff:
            if s.role_id == admin_role.id:
                s.role_id = receptionist_role.id
        recipient_staff.role_id = admin_role.id
        transfer.status = "ACCEPTED"
        transfer.accepted_at = datetime.now(timezone.utc)
        transfer.completed_at = datetime.now(timezone.utc)
        write_audit(db, current, "ACCOUNT_TRANSFER_ACCEPTED", request, "account_transfer_request", transfer.id,
                    details={"institution_id": str(transfer.institution_id), "former_admin": str(transfer.initiator_user_id), "new_admin": str(transfer.recipient_user_id)})
        db.add(Notification(user_id=transfer.initiator_user_id, institution_id=transfer.institution_id,
                            title="Administrator transfer completed", body="Institution administrator ownership transfer was completed.", type="in_app"))
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    return {"transfer_id": transfer.id, "status": transfer.status}


@router.post("/account-transfer/{transfer_id}/reject")
def reject_account_transfer(transfer_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    transfer = db.query(AccountTransferRequest).filter(AccountTransferRequest.id == transfer_id).first()
    if not transfer or transfer.recipient_user_id != current.id:
        raise HTTPException(status_code=404, detail="Transfer request not found")
    if transfer.status != "PENDING_ACCEPTANCE":
        raise HTTPException(status_code=409, detail="Transfer is not awaiting acceptance")
    transfer.status = "REJECTED"
    write_audit(db, current, "ACCOUNT_TRANSFER_REJECTED", request, "account_transfer_request", transfer.id)
    db.commit()
    return {"transfer_id": transfer.id, "status": transfer.status}


# --------------------------------------------------------------------------- #
# Staff deactivation and reassignment (SRS 5 A2/A3)
# --------------------------------------------------------------------------- #

@router.post("/staff/{staff_id}/deactivate", dependencies=[Depends(require_system_admin_account())])
def deactivate_staff(staff_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    if staff.role and staff.role.code == "INSTITUTION_ADMIN":
        # Prevent removing last active admin
        admins = db.query(Staff).join(Role, Role.id == Staff.role_id).filter(
            Staff.institution_id == staff.institution_id, Staff.is_active == True, Role.code == "INSTITUTION_ADMIN"  # noqa: E712
        ).count()
        if admins <= 1:
            raise HTTPException(status_code=409, detail="Cannot deactivate the last active institution administrator")
    staff.is_active = False
    # Invalidate active sessions for that user (SRS 5 A2).
    from app.models.entities import Session as UserSession
    now = datetime.now(timezone.utc)
    db.query(UserSession).filter(UserSession.user_id == staff.user_id, UserSession.revoked_at.is_(None)).update({"revoked_at": now})
    write_audit(db, current, "STAFF_DEACTIVATED", request, "staff", staff.id, details={"user_id": str(staff.user_id)})
    db.commit()
    open_cases = db.query(Case).filter(Case.assigned_to == staff.id, Case.status.notin_(["Closed", "Archived"])).all()
    return {"staff_id": staff.id, "is_active": staff.is_active, "open_cases_requiring_reassignment": [{"id": c.id, "case_number": c.case_number, "title": c.title, "status": c.status} for c in open_cases]}


@router.get("/staff/{staff_id}/open-cases", dependencies=[Depends(require_system_admin_account())])
def staff_open_cases(staff_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    cases = db.query(Case).filter(Case.assigned_to == staff.id, Case.status.notin_(["Closed", "Archived"])).all()
    return [{"id": c.id, "case_number": c.case_number, "title": c.title, "status": c.status, "category": c.category} for c in cases]


@router.post("/staff/{staff_id}/reassign-cases", dependencies=[Depends(require_system_admin_account())])
def reassign_staff_cases(staff_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("cases.assign"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    new_staff_id = payload.get("new_staff_id")
    if not new_staff_id:
        raise HTTPException(status_code=422, detail="new_staff_id is required")
    new_staff = db.query(Staff).filter(Staff.id == UUID(str(new_staff_id))).first()
    if not new_staff or not new_staff.is_active or new_staff.institution_id != staff.institution_id:
        raise HTTPException(status_code=403, detail="Replacement staff is invalid or inactive")
    cases = db.query(Case).filter(Case.assigned_to == staff.id, Case.status.notin_(["Closed", "Archived"])).all()
    reassigned = []
    for case in cases:
        # validate category
        from app.api.v1.cases import _enforce_case_category_assignment
        _enforce_case_category_assignment(db, new_staff, case)
        case.assigned_to = new_staff.id
        db.add(CaseAssignment(case_id=case.id, staff_id=new_staff.id, assigned_by=current.staff_profiles[0] if current.staff_profiles else None, role_note="Reassigned due to staff deactivation/change"))
        reassigned.append(str(case.id))
    write_audit(db, current, "STAFF_CASES_REASSIGNED", request, "staff", staff.id, details={"to": str(new_staff.id), "case_ids": reassigned})
    db.commit()
    return {"reassigned_count": len(reassigned), "case_ids": reassigned}

# --------------------------------------------------------------------------- #
# Exceptional privileged-content access (SRS 8.3) - metadata only by default
# --------------------------------------------------------------------------- #

@router.post("/exceptional-access/grants", status_code=201, dependencies=[Depends(require_system_admin_account())])
def create_exceptional_access_grant(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("settings.manage"))):
    """Grant exceptional access to privileged case content metadata. Requires documented purpose."""
    purpose = (payload.get("purpose") or "").strip()
    admin_user_id = payload.get("admin_user_id")
    institution_id = payload.get("institution_id")
    case_id = payload.get("case_id")
    scope = (payload.get("scope") or "metadata").strip()
    if not purpose:
        raise HTTPException(status_code=422, detail="purpose is required")
    if not admin_user_id:
        raise HTTPException(status_code=422, detail="admin_user_id is required")
    if not institution_id:
        raise HTTPException(status_code=422, detail="institution_id is required")
    if scope != "metadata":
        # SRS 8.3 allows exceptional access with specific permission + audit, but default is no access.
        # Keep scope constrained to metadata unless explicitly expanded by future approved workflow.
        raise HTTPException(status_code=422, detail="Only metadata scope is supported by this controlled workflow")
    grant = ExceptionalCaseAccessGrant(
        institution_id=UUID(str(institution_id)) if institution_id else None,
        case_id=UUID(str(case_id)) if case_id else None,
        admin_user_id=UUID(str(admin_user_id)),
        granted_by=current.id,
        purpose=purpose,
        permission_code="case.privileged_metadata",
        scope=scope,
        status="Approved",
    )
    db.add(grant)
    db.flush()
    write_audit(db, current, "EXCEPTIONAL_ACCESS_GRANTED", request, "exceptional_case_access_grant", grant.id,
                details={"admin_user_id": str(grant.admin_user_id), "institution_id": str(grant.institution_id) if grant.institution_id else None,
                         "case_id": str(grant.case_id) if grant.case_id else None, "purpose": purpose, "scope": scope})
    db.commit()
    return {"id": grant.id, "status": grant.status}


@router.get("/exceptional-access/grants", dependencies=[Depends(require_system_admin_account())])
def list_exceptional_access_grants(db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("audit.view"))):
    rows = db.query(ExceptionalCaseAccessGrant).order_by(ExceptionalCaseAccessGrant.created_at.desc()).limit(200).all()
    return [{
        "id": r.id, "institution_id": r.institution_id, "case_id": r.case_id, "admin_user_id": r.admin_user_id,
        "granted_by": r.granted_by, "purpose": r.purpose, "scope": r.scope, "status": r.status,
        "expires_at": r.expires_at, "created_at": r.created_at
    } for r in rows]


@router.post("/exceptional-access/grants/{grant_id}/revoke", dependencies=[Depends(require_system_admin_account())])
def revoke_exceptional_access_grant(grant_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("settings.manage"))):
    row = db.query(ExceptionalCaseAccessGrant).filter(ExceptionalCaseAccessGrant.id == grant_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Grant not found")
    row.status = "Revoked"
    write_audit(db, current, "EXCEPTIONAL_ACCESS_REVOKED", request, "exceptional_case_access_grant", row.id,
                details={"admin_user_id": str(row.admin_user_id), "case_id": str(row.case_id) if row.case_id else None})
    db.commit()
    return {"id": row.id, "status": row.status}
