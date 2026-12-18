"""Client registry and case management with tenant + case-level isolation."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import (
    CurrentUser, can_access_case, get_accessible_case, get_current_user,
    institution_scope, require_approved_institution, require_permission, write_audit,
)
from app.core.security import get_password_hash
from app.models.entities import Case, CaseAssignment, CaseLog, Client, Staff, User
from app.schemas import (
    AssignmentCreate,
    CaseCreate,
    CaseLogCreate,
    CaseLogOut,
    CaseOut,
    CaseShareCreate,
    CaseUpdate,
    ClientCreate,
    ClientOut,
    Page,
)

router = APIRouter(prefix="/cases", tags=["Cases"])
clients_router = APIRouter(prefix="/clients", tags=["Clients"])


def _generate_case_number(db: Session, institution_id: UUID) -> str:
    year = datetime.now(timezone.utc).year
    count = db.query(Case).filter(Case.institution_id == institution_id).count() + 1
    return f"CRN-{year}-{count:05d}"


@router.get("", response_model=Page[CaseOut])
def list_cases(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    status_filter: str | None = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.view")),
):
    query = db.query(Case)
    if not current.is_superadmin:
        query = query.filter(Case.institution_id.in_(current.institution_ids))
    if current.is_client:
        query = query.filter(Case.client_id == current.client_id)
    elif current.role_codes == ["VISITOR"]:
        query = query.filter(Case.followers.any(User.id == current.id))
    if status_filter:
        query = query.filter(Case.status == status_filter)
    total = query.count()
    items = query.order_by(Case.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


@router.post("", response_model=CaseOut, status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.manage")),
):
    institution_id = current.institution_ids[0] if not current.is_superadmin else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    require_approved_institution(db, current)
    if payload.client_id:
        client = db.query(Client).filter(Client.id == payload.client_id).first()
        if not client or client.institution_id != institution_id:
            raise HTTPException(status_code=403, detail="Client belongs to another institution")
    case = Case(
        institution_id=institution_id,
        case_number=_generate_case_number(db, institution_id),
        title=payload.title,
        description=payload.description,
        parties=payload.parties,
        category=payload.category,
        client_id=payload.client_id,
        assigned_to=payload.assigned_to,
        opened_at=datetime.now(timezone.utc),
    )
    db.add(case)
    write_audit(db, current, "CASE_CREATED", request, "case", case.id)
    db.commit()
    db.refresh(case)
    return case


@router.get("/{case_id}", response_model=CaseOut)
def get_case(
    case_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    return get_accessible_case(db, case_id, current)


@router.patch("/{case_id}", response_model=CaseOut)
def update_case(
    case_id: UUID,
    payload: CaseUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.manage")),
):
    case = get_accessible_case(db, case_id, current)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(case, field, value)
    if payload.status and payload.status.lower() == "closed":
        case.closed_at = datetime.now(timezone.utc)
    write_audit(db, current, "CASE_UPDATED", request, "case", case_id)
    db.commit()
    db.refresh(case)
    return case


@router.get("/{case_id}/logs", response_model=list[CaseLogOut])
def list_case_logs(
    case_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    case = get_accessible_case(db, case_id, current)
    query = db.query(CaseLog).filter(CaseLog.case_id == case.id)
    # Clients and visitors only ever see published updates.
    if not current.is_staff and not current.is_superadmin:
        query = query.filter(CaseLog.visibility == "published")
    return query.order_by(CaseLog.created_at.desc()).all()


@router.post("/{case_id}/logs", response_model=CaseLogOut, status_code=201)
def add_case_log(
    case_id: UUID,
    payload: CaseLogCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("case_logs.internal")),
):
    require_approved_institution(db, current)
    case = get_accessible_case(db, case_id, current)
    if payload.visibility == "published" and not current.is_superadmin:
        if "case_logs.publish" not in current.role_codes and not current.is_staff:
            raise HTTPException(status_code=403, detail="Cannot publish updates")
    log = CaseLog(
        case_id=case.id,
        author_id=current.id,
        visibility=payload.visibility,
        entry_type=payload.entry_type,
        title=payload.title,
        content=payload.content,
    )
    db.add(log)
    write_audit(db, current, "CASE_LOG_ADDED", request, "case_log", log.id,
                details={"visibility": payload.visibility})
    db.commit()
    db.refresh(log)
    return log


@router.post("/{case_id}/assign", status_code=201)
def assign_case(
    case_id: UUID,
    payload: AssignmentCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.assign")),
):
    case = get_accessible_case(db, case_id, current)
    staff = db.query(Staff).filter(Staff.id == payload.staff_id).first()
    if not staff or staff.institution_id != case.institution_id:
        raise HTTPException(status_code=403, detail="Staff belongs to another institution")
    case.assigned_to = staff.id
    db.add(CaseAssignment(case_id=case.id, staff_id=staff.id, assigned_by=current.staff_profiles[0] if current.staff_profiles else None, role_note=payload.role_note))
    write_audit(db, current, "CASE_ASSIGNED", request, "case", case_id)
    db.commit()
    return {"assigned_to": staff.id}


@router.post("/{case_id}/share", status_code=201)
def share_case(
    case_id: UUID,
    payload: CaseShareCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.manage")),
):
    case = get_accessible_case(db, case_id, current)
    user = db.query(User).filter(User.id == payload.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user not in case.followers:
        case.followers.append(user)
        write_audit(db, current, "CASE_SHARED", request, "case", case_id, details={"user_id": str(user.id)})
        db.commit()
    return {"shared_with": user.id}


@router.get("/{case_id}/tracker")
def case_tracker(
    case_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Published-only tracker view — safe for clients and visitors."""
    case = get_accessible_case(db, case_id, current)
    published = db.query(CaseLog).filter(
        CaseLog.case_id == case.id, CaseLog.visibility == "published"
    ).order_by(CaseLog.created_at.desc()).all()
    return {
        "case_number": case.case_number,
        "title": case.title,
        "status": case.status,
        "opened_at": case.opened_at,
        "updates": [
            {"title": log.title, "content": log.content, "created_at": log.created_at}
            for log in published
        ],
    }


# --------------------------------------------------------------------------- #
# Clients
# --------------------------------------------------------------------------- #

@clients_router.get("", response_model=Page[ClientOut])
def list_clients(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    institution_id: UUID | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("clients.view")),
):
    query = db.query(Client)
    if not current.is_superadmin:
        query = query.filter(Client.institution_id.in_(current.institution_ids))
    if institution_id:
        institution_scope(institution_id, current)
        query = query.filter(Client.institution_id == institution_id)
    total = query.count()
    items = query.offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


@clients_router.post("", response_model=ClientOut, status_code=201)
def create_client(
    payload: ClientCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("clients.manage")),
):
    institution_scope(payload.institution_id, current)
    require_approved_institution(db, current)
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        email=payload.email,
        phone=payload.phone,
        full_name=payload.full_name,
        password_hash=get_password_hash(payload.password or "ChangeMe123!"),
        crn=f"CLI-{payload.institution_id.hex[:8].upper()}-{db.query(Client).count() + 1:05d}",
    )
    db.add(user)
    db.flush()
    client = Client(user_id=user.id, institution_id=payload.institution_id)
    db.add(client)
    write_audit(db, current, "CLIENT_CREATED", request, "client", client.id)
    db.commit()
    db.refresh(client)
    return client


@clients_router.get("/me/cases", response_model=list[CaseOut])
def my_cases(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    return db.query(Case).filter(Case.client_id == current.client_id).all()
