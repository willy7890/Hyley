"""Administration: dashboard, users, audit, support, law search and settings."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, require_permission, write_audit
from app.core.security import get_password_hash
from app.api.v1.finance import enforce_limit
from app.models.entities import (
    AccountTransferRequest, AuditLog, Case, CaseAssignment, Client, Document, Institution, Notification, Role, SecurityEvent,
    StaffCaseCategory, StaffFeaturePermission, SupportMessage, SupportTicket, User, Staff,
)
from app.schemas import (
    AuditLogOut, Page, SupportMessageCreate, SupportTicketCreate,
    SupportTicketUpdate, UserCreate,
)

router = APIRouter(prefix="/admin", tags=["Administration"])
support_router = APIRouter(prefix="/support", tags=["Support"])
search_router = APIRouter(prefix="/law-search", tags=["Law Search"])


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    query = db.query(Institution)
    if not current.is_superadmin:
        query = query.filter(Institution.id.in_(current.institution_ids))
    institutions = query.count()

    breakdown = dict(
        db.query(Institution.status, func.count(Institution.id))
        .group_by(Institution.status).all()
    ) if current.is_superadmin else dict(
        db.query(Institution.status, func.count(Institution.id))
        .filter(Institution.id.in_(current.institution_ids))
        .group_by(Institution.status).all()
    )
    users = db.query(func.count(User.id)).scalar() or 0
    case_query = db.query(Case)
    doc_query = db.query(Document)
    if not current.is_superadmin:
        case_query = case_query.filter(Case.institution_id.in_(current.institution_ids))
        doc_query = doc_query.filter(Document.institution_id.in_(current.institution_ids))
    cases = case_query.count()
    litigation = case_query.filter(Case.category == "litigation").count()
    non_litigation = case_query.filter(Case.category == "non_litigation").count()
    documents = doc_query.count()
    storage_query = db.query(func.coalesce(func.sum(Document.size_bytes), 0))
    alerts_query = db.query(func.count(SecurityEvent.id)).filter(SecurityEvent.severity.in_(["HIGH", "CRITICAL"]))
    if not current.is_superadmin:
        storage_query = storage_query.filter(Document.institution_id.in_(current.institution_ids))
        alerts_query = alerts_query.filter(SecurityEvent.institution_id.in_(current.institution_ids))
    storage = storage_query.scalar() or 0
    alerts = alerts_query.scalar() or 0
    return {
        "total_institutions": institutions,
        "status_breakdown": breakdown,
        "total_users": users,
        "total_cases": cases,
        "litigation_cases": litigation,
        "non_litigation_cases": non_litigation,
        "total_documents": documents,
        "storage_bytes": int(storage),
        "security_alerts": alerts,
    }


@router.get("/users", response_model=Page)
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


@router.post("/users", status_code=201)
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


@router.get("/roles")
def list_roles(db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    return [
        {"id": r.id, "name": r.name, "code": r.code, "permissions": [p.code for p in r.permissions]}
        for r in db.query(Role).all()
    ]


@router.get("/audit", response_model=Page[AuditLogOut])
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


@router.get("/security-events")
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
# Staff case-category restrictions (SRS 4 D2)
# --------------------------------------------------------------------------- #

@router.get("/staff/{staff_id}/case-categories")
def get_staff_case_categories(staff_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    rows = db.query(StaffCaseCategory).filter(StaffCaseCategory.staff_id == staff_id).all()
    return {"staff_id": staff_id, "categories": [r.category for r in rows]}


@router.put("/staff/{staff_id}/case-categories")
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


@router.post("/account-transfer/request", status_code=201)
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

@router.post("/staff/{staff_id}/deactivate")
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


@router.get("/staff/{staff_id}/open-cases")
def staff_open_cases(staff_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("staff.manage"))):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")
    if not current.is_superadmin and staff.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    cases = db.query(Case).filter(Case.assigned_to == staff.id, Case.status.notin_(["Closed", "Archived"])).all()
    return [{"id": c.id, "case_number": c.case_number, "title": c.title, "status": c.status, "category": c.category} for c in cases]


@router.post("/staff/{staff_id}/reassign-cases")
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
