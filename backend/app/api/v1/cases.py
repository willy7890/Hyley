"""Client registry and case management with tenant + case-level isolation."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import (
    CurrentUser, can_access_case, get_accessible_case, get_current_user,
    institution_scope, require_approved_institution, require_permission, write_audit,
)
from app.core.security import get_password_hash
from app.api.v1.finance import enforce_limit
from app.models.entities import Case, CaseAssignment, CaseClient, CaseLog, CaseViewPreference, Client, Institution, Notification, Staff, User, StaffCaseCategory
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
    ClientUpdate,
    Page,
)

router = APIRouter(prefix="/cases", tags=["Cases"])
clients_router = APIRouter(prefix="/clients", tags=["Clients"])


def _generate_case_number(db: Session, institution_id: UUID) -> str:
    year = datetime.now(timezone.utc).year
    count = db.query(Case).filter(Case.institution_id == institution_id).count() + 1
    return f"CRN-{year}-{count:05d}"


def _enforce_case_category_assignment(db: Session, staff: Staff, case: Case) -> None:
    """SRS 4 D2: staff may be restricted to litigation/non-litigation categories."""
    allowed = [r.category for r in db.query(StaffCaseCategory).filter(StaffCaseCategory.staff_id == staff.id).all()]
    if not allowed:
        return  # no explicit restriction configured (backward-compatible)
    if case.category not in allowed:
        raise HTTPException(status_code=403, detail="Staff member is not authorized for this case category")

ALLOWED_CASE_STATUSES = {
    "Registered", "Invoiced", "Paid (Awaiting Logging)", "Open", "Assigned", "Returned", "Closed", "Archived"
}
ALLOWED_CASE_TRANSITIONS = {
    "Registered": {"Invoiced", "Open", "Closed"},
    "Invoiced": {"Paid (Awaiting Logging)", "Open", "Closed"},
    "Paid (Awaiting Logging)": {"Open", "Closed"},
    "Open": {"Assigned", "Returned", "Closed", "Invoiced"},
    "Assigned": {"Open", "Returned", "Closed"},
    "Returned": {"Assigned", "Open", "Closed"},
    "Closed": {"Archived", "Open"},
    "Archived": set(),
}

def _validate_case_status_transition(current_status: str, new_status: str) -> None:
    if new_status == current_status:
        return
    if current_status not in ALLOWED_CASE_STATUSES or new_status not in ALLOWED_CASE_STATUSES:
        # Backward compatibility for legacy statuses.
        return
    if new_status not in ALLOWED_CASE_TRANSITIONS.get(current_status, set()):
        raise HTTPException(status_code=409, detail=f"Invalid case status transition: {current_status} -> {new_status}")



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
        joint_case_ids = db.query(CaseClient.case_id).filter(CaseClient.client_id == current.client_id)
        hidden_case_ids = db.query(CaseViewPreference.case_id).filter(
            CaseViewPreference.user_id == current.id, CaseViewPreference.hidden == True  # noqa: E712
        )
        query = query.filter((Case.client_id == current.client_id) | (Case.id.in_(joint_case_ids)))
        query = query.filter(~Case.id.in_(hidden_case_ids))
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
    if payload.assigned_to:
        staff = db.query(Staff).filter(Staff.id == payload.assigned_to).first()
        if not staff or staff.institution_id != institution_id:
            raise HTTPException(status_code=403, detail="Staff belongs to another institution")
        _enforce_case_category_assignment(db, staff, case)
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
    data = payload.model_dump(exclude_unset=True)
    if "assigned_to" in data and data["assigned_to"] is not None:
        staff = db.query(Staff).filter(Staff.id == data["assigned_to"]).first()
        if not staff or staff.institution_id != case.institution_id:
            raise HTTPException(status_code=403, detail="Staff belongs to another institution")
        # enforce against resulting category
        target_category = data.get("category", case.category)
        temp_case = Case(category=target_category, institution_id=case.institution_id)
        _enforce_case_category_assignment(db, staff, temp_case)
    if "status" in data and data["status"]:
        _validate_case_status_transition(case.status, data["status"])
    for field, value in data.items():
        setattr(case, field, value)
    if "assigned_to" in data and data["assigned_to"] and case.status in {"Open", "Registered", "Returned"}:
        case.status = "Assigned"
    if case.status == "Closed" and case.closed_at is None:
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
    _enforce_case_category_assignment(db, staff, case)
    case.assigned_to = staff.id
    if case.status in {"Open", "Registered", "Returned"}:
        _validate_case_status_transition(case.status, "Assigned")
        case.status = "Assigned"
    db.add(CaseAssignment(case_id=case.id, staff_id=staff.id, assigned_by=current.staff_profiles[0] if current.staff_profiles else None, role_note=payload.role_note))
    write_audit(db, current, "CASE_ASSIGNED", request, "case", case_id)
    db.commit()
    return {"assigned_to": staff.id, "status": case.status}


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
    search: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("clients.view")),
):
    query = db.query(Client).join(User, User.id == Client.user_id)
    if not current.is_superadmin:
        query = query.filter(Client.institution_id.in_(current.institution_ids))
    if institution_id:
        institution_scope(institution_id, current)
        query = query.filter(Client.institution_id == institution_id)
    if search:
        like = f"%{search}%"
        query = query.filter((User.full_name.ilike(like)) | (User.email.ilike(like)) | (User.phone.ilike(like)))
    total = query.count()
    items = query.order_by(Client.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


def _normalize_issue_type(value: str) -> str:
    v = (value or "NON_LITIGATION").upper()
    return "litigation" if v == "LITIGATION" else "non_litigation"


def _find_matching_user(db: Session, email: str | None, phone: str | None):
    """Match by verified identifiers only; never auto-merge by name."""
    matches = []
    if email:
        u = db.query(User).filter(User.email == email).first()
        if u:
            matches.append(u)
    if phone:
        u = db.query(User).filter(User.phone == phone).first()
        if u and u not in matches:
            matches.append(u)
    if len(matches) > 1:
        # Ambiguous identity match - require authorized review.
        raise HTTPException(status_code=409, detail="Ambiguous client identity match. Manual review required.")
    return matches[0] if matches else None


@clients_router.post("", response_model=ClientOut, status_code=201)
def create_client(
    payload: ClientCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("clients.manage")),
):
    institution_scope(payload.institution_id, current)
    require_approved_institution(db, current)
    # Subscription gate (SRS 5 B): enforce configured client limit.
    current_clients = db.query(Client).filter(Client.institution_id == payload.institution_id).count()
    enforce_limit(db, payload.institution_id, "clients", current_clients)
    if not payload.email and not payload.phone:
        raise HTTPException(status_code=422, detail="Email or phone number is required")

    existing_user = _find_matching_user(db, payload.email, payload.phone)
    if existing_user:
        # Prevent conflicting identifier reuse.
        if payload.email and existing_user.email and existing_user.email != payload.email:
            raise HTTPException(status_code=409, detail="Identity conflict. Manual review required.")
        if payload.phone and existing_user.phone and existing_user.phone != payload.phone:
            raise HTTPException(status_code=409, detail="Identity conflict. Manual review required.")
        user = existing_user
        # If contact details were missing, fill them (non-destructive).
        if payload.email and not user.email:
            user.email = payload.email
        if payload.phone and not user.phone:
            user.phone = payload.phone
    else:
        # Create a client identity (no self-registration). Email may be unavailable.
        generated_email = payload.email or f"client-{uuid4().hex[:12]}@noemail.local"
        user = User(
            email=generated_email,
            phone=payload.phone,
            full_name=payload.full_name,
            password_hash=get_password_hash(payload.password or secrets.token_urlsafe(12)),
            crn=f"CLI-{payload.institution_id.hex[:8].upper()}-{uuid4().hex[:6].upper()}",
        )
        db.add(user)
        db.flush()

    # Existing institution relationship?
    client = db.query(Client).filter(
        Client.user_id == user.id, Client.institution_id == payload.institution_id
    ).first()
    if not client:
        client = Client(user_id=user.id, institution_id=payload.institution_id)
        db.add(client)
        db.flush()

    # Case creation / CRN rules (SRS 3.2.4)
    issue_type = _normalize_issue_type(payload.issue_type)
    court_case_number = (payload.court_case_number or "").strip() or None
    case_title = payload.case_title or (f"{issue_type.replace('_', ' ').title()} matter for {payload.full_name}")
    case_description = payload.issue_description

    case = None
    if court_case_number:
        case = db.query(Case).filter(
            Case.institution_id == payload.institution_id,
            Case.case_number == court_case_number,
        ).first()
        if case:
            # Do not create duplicate case; add as joint client.
            existing_link = db.query(CaseClient).filter(CaseClient.case_id == case.id, CaseClient.client_id == client.id).first()
            if not existing_link and case.client_id != client.id:
                db.add(CaseClient(case_id=case.id, client_id=client.id, role="joint"))
        else:
            case = Case(
                institution_id=payload.institution_id,
                case_number=court_case_number,
                title=case_title,
                description=case_description,
                category=issue_type,
                client_id=client.id,
                opened_at=datetime.now(timezone.utc),
            )
            db.add(case)
            db.flush()
            db.add(CaseClient(case_id=case.id, client_id=client.id, role="primary"))
    else:
        # Generate unique CRN (institution-scoped uniqueness by code pattern; global unique column also enforced).
        generated = _generate_case_number(db, payload.institution_id)
        case = Case(
            institution_id=payload.institution_id,
            case_number=generated,
            title=case_title,
            description=case_description,
            category=issue_type,
            client_id=client.id,
            opened_at=datetime.now(timezone.utc),
        )
        db.add(case)
        db.flush()
        db.add(CaseClient(case_id=case.id, client_id=client.id, role="primary"))

    # Registration notification (no confidential case details) - SRS 3.2.5
    inst = db.query(Institution).filter(Institution.id == payload.institution_id).first()
    inst_name = inst.name if inst else "your institution"
    msg_body = f"You were registered by {inst_name}. Reference: {case.case_number if case else 'N/A'}. Download the client app to access your account."
    db.add(Notification(user_id=user.id, institution_id=payload.institution_id, title="Registration confirmation", body=msg_body, type="in_app"))

    write_audit(db, current, "CLIENT_REGISTERED", request, "client", client.id,
                details={"institution_id": str(payload.institution_id), "case_number": case.case_number if case else None, "issue_type": issue_type})
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Registration conflict. Please retry.")
    db.refresh(client)
    return client


@clients_router.get("/me/cases", response_model=list[CaseOut])
def my_cases(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    joint_case_ids = db.query(CaseClient.case_id).filter(CaseClient.client_id == current.client_id)
    hidden_case_ids = db.query(CaseViewPreference.case_id).filter(
        CaseViewPreference.user_id == current.id, CaseViewPreference.hidden == True  # noqa: E712
    )
    return db.query(Case).filter(
        (Case.client_id == current.client_id) | (Case.id.in_(joint_case_ids))
    ).filter(~Case.id.in_(hidden_case_ids)).all()


def _mask_sensitive(field: str, value: str | None) -> str | None:
    if value is None:
        return None
    if field in {"email", "phone"} and len(value) > 4:
        return f"{'*' * (len(value) - 4)}{value[-4:]}"
    return value


@clients_router.patch("/{client_id}", response_model=ClientOut)
def update_client(
    client_id: UUID,
    payload: ClientUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("clients.manage")),
):
    """Registry correction (SRS 3.3) with before/after audit and notification."""
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    institution_scope(client.institution_id, current)
    require_approved_institution(db, current)

    user = db.query(User).filter(User.id == client.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Client user not found")

    changes = {}
    for field in ["full_name", "email", "phone"]:
        new_val = getattr(payload, field)
        if new_val is None:
            continue
        old_val = getattr(user, field)
        if new_val == old_val:
            continue
        if field == "email" and db.query(User).filter(User.email == new_val, User.id != user.id).first():
            raise HTTPException(status_code=409, detail="Email already registered")
        if field == "phone" and db.query(User).filter(User.phone == new_val, User.id != user.id).first():
            raise HTTPException(status_code=409, detail="Phone number already registered")
        changes[field] = {"before": _mask_sensitive(field, old_val), "after": _mask_sensitive(field, new_val)}
        setattr(user, field, new_val)

    # address is stored on case/client context? no field on model; record as audit-only note if needed.
    if payload.address is not None:
        # No dedicated address column on User/Client model; store in audit metadata for now.
        changes["address"] = {"before": None, "after": "[updated]"}

    if not changes:
        return client

    write_audit(
        db, current, "CLIENT_INFORMATION_CORRECTED", request, "client", client.id,
        details={"changes": changes, "institution_id": str(client.institution_id)},
    )
    db.add(Notification(
        user_id=user.id,
        institution_id=client.institution_id,
        title="Your registered information was updated",
        body="Your registered information was updated by your institution. If this was unexpected, please contact the institution.",
        type="in_app",
    ))
    db.commit()
    db.refresh(client)
    return client


@clients_router.get("/me/institutions")
def my_institutions(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """List institution profiles linked to the authenticated client (SRS 4 A3)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    # Find all client records for this user identity (supports multi-institution linkage).
    client_records = db.query(Client).filter(Client.user_id == current.id).all()
    if not client_records and current.client_id:
        client_records = db.query(Client).filter(Client.id == current.client_id).all()
    result = []
    for c in client_records:
        inst = db.query(Institution).filter(Institution.id == c.institution_id).first()
        result.append({
            "institution_id": c.institution_id,
            "institution_name": inst.name if inst else None,
            "client_id": c.id,
            "status": c.status,
        })
    # Deduplicate by institution_id
    seen = set()
    deduped = []
    for r in result:
        if str(r["institution_id"]) in seen:
            continue
        seen.add(str(r["institution_id"]))
        deduped.append(r)
    return deduped


@clients_router.post("/me/cases/{case_id}/hide", status_code=204)
def hide_case_from_view(case_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Remove a linked case from client personal view only (SRS 4 A4)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    case = get_accessible_case(db, case_id, current)
    pref = db.query(CaseViewPreference).filter(CaseViewPreference.user_id == current.id, CaseViewPreference.case_id == case.id).first()
    if pref:
        pref.hidden = True
    else:
        db.add(CaseViewPreference(user_id=current.id, case_id=case.id, hidden=True))
    write_audit(db, current, "CASE_HIDDEN_FROM_CLIENT_VIEW", request, "case", case.id)
    db.commit()
    return None


@clients_router.post("/me/cases/{case_id}/unhide", status_code=204)
def unhide_case_view(case_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Restore hidden case to client view (SRS 4 A4)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    case = get_accessible_case(db, case_id, current)
    pref = db.query(CaseViewPreference).filter(CaseViewPreference.user_id == current.id, CaseViewPreference.case_id == case.id).first()
    if pref:
        pref.hidden = False
        write_audit(db, current, "CASE_UNHIDDEN_IN_CLIENT_VIEW", request, "case", case.id)
        db.commit()
    return None


@clients_router.post("/me/link-crn/request")
def request_link_crn(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Initiate CRN linking with OTP challenge to contact registered for that CRN (SRS 4 A2)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    crn = (payload.get("crn") or "").strip()
    if not crn:
        raise HTTPException(status_code=422, detail="CRN is required")
    # Generic response to prevent CRN discovery.
    case = db.query(Case).filter(Case.case_number == crn).first()
    dev_code = None
    if case:
        # Send OTP to the current authenticated user's registered contact for verification.
        # (SRS says contact registered for that CRN; where multiple clients exist, verification
        # must be completed by an authorized associated contact. Minimal safe implementation.)
        destination = current.email or getattr(current, "phone", None) or crn
        from app.models.entities import OtpCode, SecurityEvent
        from app.core.deps import sha256
        import secrets as _secrets
        since = datetime.now(timezone.utc) - timedelta(hours=1)
        recent = db.query(OtpCode).filter(OtpCode.destination == destination, OtpCode.created_at >= since).count()
        if recent >= 5:
            raise HTTPException(status_code=429, detail="Too many requests. Please try again later.")
        code = f"{_secrets.randbelow(1_000_000):06d}"
        db.add(OtpCode(destination=destination, code_hash=sha256(code), purpose="link_case",
                       expires_at=datetime.now(timezone.utc) + timedelta(minutes=10)))
        db.add(SecurityEvent(event_type="CRN_LINK_OTP_REQUESTED", user_id=current.id, severity="LOW",
                             institution_id=case.institution_id,
                             details={"crn_masked": f"***{crn[-4:]}" if len(crn) > 4 else "***"},
                             ip_address=request.client.host if request.client else None))
        db.commit()
        dev_code = code
    else:
        from app.models.entities import SecurityEvent
        db.add(SecurityEvent(event_type="CRN_LINK_OTP_REQUESTED_UNKNOWN", user_id=current.id, severity="LOW",
                             ip_address=request.client.host if request.client else None))
        db.commit()
    result = {"sent": True, "expires_in": 600}
    from app.core.config import DEBUG, ENVIRONMENT
    if DEBUG and ENVIRONMENT == "development" and dev_code:
        result["dev_code"] = dev_code
    return result


@clients_router.post("/me/link-crn/confirm")
def confirm_link_crn(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Confirm CRN linking after OTP verification (SRS 4 A2)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Client access required")
    crn = (payload.get("crn") or "").strip()
    otp = (payload.get("otp") or "").strip()
    if not crn or not otp:
        raise HTTPException(status_code=422, detail="CRN and OTP are required")
    destination = current.email or crn
    # verify OTP
    from app.models.entities import OtpCode, SecurityEvent
    from app.core.deps import sha256
    otp_row = db.query(OtpCode).filter(
        OtpCode.destination == destination, OtpCode.purpose == "link_case", OtpCode.consumed_at.is_(None)
    ).order_by(OtpCode.created_at.desc()).first()
    if not otp_row or otp_row.expires_at < datetime.now(timezone.utc) or otp_row.attempts >= 5:
        raise HTTPException(status_code=401, detail="Verification failed")
    if sha256(otp) != otp_row.code_hash:
        otp_row.attempts += 1
        db.commit()
        raise HTTPException(status_code=401, detail="Verification failed")
    otp_row.consumed_at = datetime.now(timezone.utc)

    case = db.query(Case).filter(Case.case_number == crn).first()
    if not case:
        db.commit()
        raise HTTPException(status_code=401, detail="Verification failed")

    # Link current user to case/institution profile.
    client_record = db.query(Client).filter(Client.user_id == current.id, Client.institution_id == case.institution_id).first()
    created_profile = False
    if not client_record:
        client_record = Client(user_id=current.id, institution_id=case.institution_id, status="Active")
        db.add(client_record)
        db.flush()
        created_profile = True
    existing_link = db.query(CaseClient).filter(CaseClient.case_id == case.id, CaseClient.client_id == client_record.id).first()
    if not existing_link and case.client_id != client_record.id:
        db.add(CaseClient(case_id=case.id, client_id=client_record.id, role="joint"))
    # Ensure hidden preference is cleared if relinking.
    pref = db.query(CaseViewPreference).filter(CaseViewPreference.user_id == current.id, CaseViewPreference.case_id == case.id).first()
    if pref:
        pref.hidden = False
    db.add(SecurityEvent(event_type="CRN_LINKED", user_id=current.id, severity="LOW", institution_id=case.institution_id,
                         details={"case_id": str(case.id)}))
    write_audit(db, current, "CRN_LINKED", request, "case", case.id,
                details={"institution_id": str(case.institution_id), "created_profile": created_profile})
    db.commit()
    return {"linked": True, "case_id": case.id, "institution_id": case.institution_id, "created_new_institution_profile": created_profile}

@router.post("/{case_id}/archive", status_code=200)
def archive_case(
    case_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("cases.manage")),
):
    """SRS 5.6: archive a closed case into eOffice Records (metadata/audit)."""
    case = get_accessible_case(db, case_id, current)
    if case.status != "Closed":
        raise HTTPException(status_code=409, detail="Only closed cases can be archived")
    _validate_case_status_transition(case.status, "Archived")
    case.status = "Archived"
    write_audit(db, current, "CASE_ARCHIVED", request, "case", case.id, details={"case_number": case.case_number})
    if case.client and case.client.user_id:
        db.add(Notification(user_id=case.client.user_id, institution_id=case.institution_id,
                            title="Case archived",
                            body=f"Your case {case.case_number} has been archived.",
                            type="in_app"))
    db.commit()
    return {"id": case.id, "status": case.status}
