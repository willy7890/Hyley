"""Administration: dashboard, users, audit, support, law search and settings."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, require_permission, write_audit
from app.core.security import get_password_hash
from app.models.entities import (
    AuditLog, Case, Client, Document, Institution, Role, SecurityEvent,
    SupportMessage, SupportTicket, User, Staff,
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
        from app.core.deps import institution_scope
        institution_scope(payload.institution_id, current)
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
        db.add(Staff(user_id=user.id, institution_id=payload.institution_id, role_id=role.id))
    write_audit(db, current, "USER_CREATED", request, "user", user.id,
                details={"role": payload.role_code})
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
