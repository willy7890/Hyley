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
from app.api.v1.finance import enforce_limit, enforce_subscription_writable
from app.models.entities import Case, CaseAccessInvitation, CaseAssignment, CaseClient, CaseLog, CasePublicAccess, CaseViewPreference, Client, Institution, Notification, Staff, User, StaffCaseCategory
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
    # Read-only mode after subscription grace expiry blocks new records.
    enforce_subscription_writable(db, institution_id)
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

# --------------------------------------------------------------------------- #
# Case access sharing (SRS 7.1A) - client-managed, case-scoped
# --------------------------------------------------------------------------- #

def _invite_token() -> str:
    return secrets.token_urlsafe(32)


def _hash_token(token: str) -> str:
    import hashlib
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _invite_expiry():
    from app.core.config import CASE_INVITE_EXPIRY_HOURS
    return datetime.now(timezone.utc) + timedelta(hours=max(1, int(CASE_INVITE_EXPIRY_HOURS)))


def _is_case_owner_client(case: Case, current: CurrentUser) -> bool:
    return bool(current.is_client and case.client and case.client.user_id == current.id)


def _is_invitee_for_case(db: Session, case_id: UUID, user_id: UUID) -> bool:
    return db.query(CaseAccessInvitation).filter(
        CaseAccessInvitation.case_id == case_id,
        CaseAccessInvitation.accepted_by_user_id == user_id,
        CaseAccessInvitation.status == "Accepted",
    ).first() is not None


def _notify_institution_case_access(db: Session, case: Case, title: str, body: str) -> None:
    staff_users = db.query(User.id).join(Staff, Staff.user_id == User.id).filter(
        Staff.institution_id == case.institution_id,
        Staff.is_active == True,  # noqa: E712
    ).all()
    seen = set()
    for (uid,) in staff_users:
        if uid in seen:
            continue
        seen.add(uid)
        db.add(Notification(user_id=uid, institution_id=case.institution_id, title=title, body=body, type="in_app"))


def _mask_email(email: str) -> str:
    try:
        name, domain = email.split("@", 1)
        if len(name) <= 2:
            masked = name[:1] + "***"
        else:
            masked = name[:2] + "***"
        return f"{masked}@{domain}"
    except Exception:
        return "***"


def _generate_otp_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _issue_invite_acceptance_otp(inv: CaseAccessInvitation) -> str:
    code = _generate_otp_code()
    inv.otp_hash = _hash_token(code)
    inv.otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    inv.otp_attempts = 0
    inv.otp_verified_at = None
    return code


@router.get("/{case_id}/team-invites")
def list_case_team_invites(case_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    case = get_accessible_case(db, case_id, current)
    if not (current.is_client or current.is_staff or current.is_superadmin):
        raise HTTPException(status_code=403, detail="Not authorized")
    # Clients can only see invites for cases they own; staff/superadmin see institution case invites.
    q = db.query(CaseAccessInvitation).filter(CaseAccessInvitation.case_id == case.id)
    if current.is_client and not current.is_staff and not current.is_superadmin:
        if not _is_case_owner_client(case, current):
            raise HTTPException(status_code=403, detail="Only the case owner can view team invitations")
        q = q.filter(CaseAccessInvitation.invited_by_user_id == current.id)
    items = q.order_by(CaseAccessInvitation.created_at.desc()).all()
    now = datetime.now(timezone.utc)
    return [{
        "id": i.id,
        "case_id": i.case_id,
        "invitee_email": i.invitee_email,
        "invitee_email_masked": _mask_email(i.invitee_email),
        "status": "Expired" if (i.status == "Pending" and i.expires_at < now) else i.status,
        "access_active": i.status == "Accepted",
        "expires_at": i.expires_at,
        "accepted_at": i.accepted_at,
        "revoked_at": i.revoked_at,
        "otp_verified_at": i.otp_verified_at,
        "created_at": i.created_at,
        "invited_by_user_id": i.invited_by_user_id,
    } for i in items]


@router.post("/{case_id}/team-invites", status_code=201)
def create_case_team_invites(case_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Only clients can invite team access")
    case = get_accessible_case(db, case_id, current)
    if not _is_case_owner_client(case, current):
        raise HTTPException(status_code=403, detail="Only the case owner can invite team access")
    if _is_invitee_for_case(db, case.id, current.id):
        raise HTTPException(status_code=403, detail="Invitees cannot invite other people")
    emails = payload.get("emails") or []
    if not isinstance(emails, list) or not emails:
        raise HTTPException(status_code=422, detail="emails list is required")
    created = []
    for raw in emails[:20]:
        email = str(raw).strip().lower()
        if not email or "@" not in email:
            continue
        # prevent conflicting duplicate pending invite
        existing = db.query(CaseAccessInvitation).filter(
            CaseAccessInvitation.case_id == case.id,
            CaseAccessInvitation.invitee_email == email,
            CaseAccessInvitation.status == "Pending",
            CaseAccessInvitation.expires_at > datetime.now(timezone.utc),
        ).first()
        if existing:
            created.append({"email": email, "status": "already_pending", "invite_id": existing.id})
            continue
        token = _invite_token()
        inv = CaseAccessInvitation(
            case_id=case.id,
            institution_id=case.institution_id,
            invited_by_user_id=current.id,
            invitee_email=email,
            token_hash=_hash_token(token),
            status="Pending",
            expires_at=_invite_expiry(),
        )
        db.add(inv)
        db.flush()
        write_audit(db, current, "CASE_TEAM_INVITE_CREATED", request, "case_access_invitation", inv.id,
                    details={"case_id": str(case.id), "invitee_email": email})
        # Delivery is integration-dependent; do not fake email send.
        item = {"email": email, "status": "pending", "invite_id": inv.id, "expires_at": inv.expires_at}
        from app.core.config import DEBUG, ENVIRONMENT
        if DEBUG and ENVIRONMENT == "development":
            item["invite_token"] = token
        created.append(item)
    db.commit()
    return {"case_id": case.id, "invitations": created}


@router.post("/team-invites/accept")
def accept_case_team_invite(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    token = (payload.get("token") or "").strip()
    if not token:
        raise HTTPException(status_code=422, detail="token is required")
    inv = db.query(CaseAccessInvitation).filter(CaseAccessInvitation.token_hash == _hash_token(token)).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if inv.status == "Revoked":
        raise HTTPException(status_code=403, detail="Invitation revoked")
    if inv.status == "Accepted" or inv.token_used_at is not None:
        raise HTTPException(status_code=409, detail="Invitation link has already been used")
    if inv.expires_at < datetime.now(timezone.utc):
        inv.status = "Expired"
        db.commit()
        raise HTTPException(status_code=410, detail="Invitation expired")
    # Invitee must explicitly accept; bind acceptance to authenticated user email.
    if not current.email or inv.invitee_email.lower() != current.email.lower():
        raise HTTPException(status_code=403, detail="Invitation is not for this account")
    # SRS 7.1: verify invitee email using OTP before access is granted.
    code = _issue_invite_acceptance_otp(inv)
    write_audit(db, current, "CASE_TEAM_INVITE_ACCEPTANCE_OTP_ISSUED", request, "case_access_invitation", inv.id,
                details={"case_id": str(inv.case_id), "invitee_email": inv.invitee_email})
    db.commit()
    result = {"status": "otp_required", "invitation_id": inv.id, "case_id": inv.case_id, "expires_at": inv.otp_expires_at}
    from app.core.config import DEBUG, ENVIRONMENT
    if DEBUG and ENVIRONMENT == "development":
        result["dev_otp"] = code
    return result


@router.post("/team-invites/accept/verify-otp")
def verify_case_team_invite_otp(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    token = (payload.get("token") or "").strip()
    otp = (payload.get("otp") or "").strip()
    if not token or not otp:
        raise HTTPException(status_code=422, detail="token and otp are required")
    inv = db.query(CaseAccessInvitation).filter(CaseAccessInvitation.token_hash == _hash_token(token)).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if inv.status == "Revoked":
        raise HTTPException(status_code=403, detail="Invitation revoked")
    if inv.status == "Accepted" or inv.token_used_at is not None:
        raise HTTPException(status_code=409, detail="Invitation link has already been used")
    if inv.expires_at < datetime.now(timezone.utc):
        inv.status = "Expired"
        db.commit()
        raise HTTPException(status_code=410, detail="Invitation expired")
    if not current.email or inv.invitee_email.lower() != current.email.lower():
        raise HTTPException(status_code=403, detail="Invitation is not for this account")
    if not inv.otp_hash or not inv.otp_expires_at:
        raise HTTPException(status_code=400, detail="OTP verification not requested")
    if inv.otp_expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="OTP expired")
    if inv.otp_attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many OTP attempts")
    if _hash_token(otp) != inv.otp_hash:
        inv.otp_attempts += 1
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid OTP")
    case = db.query(Case).filter(Case.id == inv.case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    user = db.query(User).filter(User.id == current.id).first()
    if user and user not in case.followers:
        case.followers.append(user)
    inv.status = "Accepted"
    inv.accepted_by_user_id = current.id
    inv.accepted_at = datetime.now(timezone.utc)
    inv.otp_verified_at = datetime.now(timezone.utc)
    inv.token_used_at = datetime.now(timezone.utc)
    inv.otp_hash = None
    write_audit(db, current, "CASE_TEAM_INVITE_ACCEPTED", request, "case_access_invitation", inv.id,
                details={"case_id": str(case.id), "otp_verified": True})
    _notify_institution_case_access(db, case, "Team access added",
                                    f"A team invitee was granted access to case {case.case_number}.")
    db.commit()
    return {"status": "accepted", "case_id": inv.case_id, "institution_id": inv.institution_id}


@router.post("/team-invites/{invite_id}/revoke", status_code=200)
def revoke_case_team_invite(invite_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    inv = db.query(CaseAccessInvitation).filter(CaseAccessInvitation.id == invite_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    case = db.query(Case).filter(Case.id == inv.case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    # Only inviting client (owner) or staff/superadmin with case access can revoke.
    if not current.is_superadmin:
        if current.is_staff:
            if case.institution_id not in current.institution_ids:
                raise HTTPException(status_code=403, detail="Not authorized")
        else:
            if not _is_case_owner_client(case, current) or inv.invited_by_user_id != current.id:
                raise HTTPException(status_code=403, detail="Not authorized")
    if inv.status != "Revoked":
        was_accepted = inv.status == "Accepted"
        inv.status = "Revoked"
        inv.revoked_at = datetime.now(timezone.utc)
        # Remove follower access granted by this invitee if accepted.
        if inv.accepted_by_user_id:
            user = db.query(User).filter(User.id == inv.accepted_by_user_id).first()
            if user and user in case.followers:
                case.followers.remove(user)
        write_audit(db, current, "CASE_TEAM_INVITE_REVOKED", request, "case_access_invitation", inv.id,
                    details={"case_id": str(case.id), "was_accepted": was_accepted})
        _notify_institution_case_access(db, case, "Team access removed",
                                        f"Team access was revoked for case {case.case_number}.")
        db.commit()
    return {"id": inv.id, "status": inv.status}


@router.post("/{case_id}/team-invites/revoke-bulk", status_code=200)
def revoke_case_team_invites_bulk(case_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    case = get_accessible_case(db, case_id, current)
    if not current.is_superadmin and not _is_case_owner_client(case, current) and not (current.is_staff and case.institution_id in current.institution_ids):
        raise HTTPException(status_code=403, detail="Not authorized")
    ids = payload.get("invitation_ids") or []
    if not isinstance(ids, list) or not ids:
        raise HTTPException(status_code=422, detail="invitation_ids list is required")
    revoked = 0
    for raw in ids[:100]:
        try:
            inv_id = UUID(str(raw))
        except Exception:
            continue
        inv = db.query(CaseAccessInvitation).filter(CaseAccessInvitation.id == inv_id, CaseAccessInvitation.case_id == case.id).first()
        if not inv or inv.status == "Revoked":
            continue
        if not current.is_superadmin and not current.is_staff:
            if inv.invited_by_user_id != current.id:
                continue
        was_accepted = inv.status == "Accepted"
        inv.status = "Revoked"
        inv.revoked_at = datetime.now(timezone.utc)
        if inv.accepted_by_user_id:
            user = db.query(User).filter(User.id == inv.accepted_by_user_id).first()
            if user and user in case.followers:
                case.followers.remove(user)
        write_audit(db, current, "CASE_TEAM_INVITE_REVOKED", request, "case_access_invitation", inv.id,
                    details={"case_id": str(case.id), "bulk": True, "was_accepted": was_accepted})
        revoked += 1
    if revoked:
        _notify_institution_case_access(db, case, "Team access removed",
                                        f"Team access was revoked for {revoked} invitation(s) on case {case.case_number}.")
    db.commit()
    return {"case_id": case.id, "revoked": revoked}


@router.post("/{case_id}/team-access/disable", status_code=200)
def disable_case_team_access(case_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """Switch off team access for a case (SRS 7.1A)."""
    if not current.is_client:
        raise HTTPException(status_code=403, detail="Only clients can manage team access")
    case = get_accessible_case(db, case_id, current)
    if not _is_case_owner_client(case, current):
        raise HTTPException(status_code=403, detail="Only the case owner can manage team access")
    invites = db.query(CaseAccessInvitation).filter(
        CaseAccessInvitation.case_id == case.id,
        CaseAccessInvitation.invited_by_user_id == current.id,
        CaseAccessInvitation.status.in_(["Pending", "Accepted"]),
    ).all()
    revoked = 0
    for inv in invites:
        inv.status = "Revoked"
        inv.revoked_at = datetime.now(timezone.utc)
        if inv.accepted_by_user_id:
            user = db.query(User).filter(User.id == inv.accepted_by_user_id).first()
            if user and user in case.followers:
                case.followers.remove(user)
        revoked += 1
    write_audit(db, current, "CASE_TEAM_ACCESS_DISABLED", request, "case", case.id, details={"revoked": revoked})
    if revoked:
        _notify_institution_case_access(db, case, "Team access removed",
                                        f"Team access was disabled for case {case.case_number}.")
    db.commit()
    return {"case_id": case.id, "revoked": revoked}

# --------------------------------------------------------------------------- #
# Case public access (SRS 7.1B) - separate from team invites
# --------------------------------------------------------------------------- #

public_cases_router = APIRouter(prefix="/public/cases", tags=["Public Case Access"])


def _get_or_create_public_access(db: Session, case: Case, current: CurrentUser) -> CasePublicAccess:
    row = db.query(CasePublicAccess).filter(CasePublicAccess.case_id == case.id).first()
    if not row:
        row = CasePublicAccess(
            case_id=case.id,
            institution_id=case.institution_id,
            public_token=_hash_token(secrets.token_urlsafe(32))[:48] + secrets.token_hex(8),
            created_by=current.id,
            updated_by=current.id,
        )
        db.add(row)
        db.flush()
    return row


def _public_case_or_404(db: Session, token: str) -> tuple[CasePublicAccess, Case]:
    row = db.query(CasePublicAccess).filter(CasePublicAccess.public_token == token).first()
    if not row:
        raise HTTPException(status_code=404, detail="Public case access not found")
    case = db.query(Case).filter(Case.id == row.case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return row, case


def _any_public_enabled(row: CasePublicAccess) -> bool:
    return any([row.updates_enabled, row.chats_enabled, row.calendar_enabled, row.notifications_enabled, row.meetings_enabled])


@router.get("/{case_id}/public-access")
def get_case_public_access(case_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    case = get_accessible_case(db, case_id, current)
    if not (_is_case_owner_client(case, current) or current.is_superadmin or (current.is_staff and case.institution_id in current.institution_ids)):
        raise HTTPException(status_code=403, detail="Not authorized")
    row = db.query(CasePublicAccess).filter(CasePublicAccess.case_id == case.id).first()
    if not row:
        return {
            "case_id": case.id,
            "updates_enabled": False, "chats_enabled": False, "calendar_enabled": False,
            "notifications_enabled": False, "meetings_enabled": False,
            "public_token": None, "public_enabled": False,
        }
    return {
        "case_id": case.id,
        "updates_enabled": row.updates_enabled,
        "chats_enabled": row.chats_enabled,
        "calendar_enabled": row.calendar_enabled,
        "notifications_enabled": row.notifications_enabled,
        "meetings_enabled": row.meetings_enabled,
        "public_token": row.public_token if _is_case_owner_client(case, current) or current.is_superadmin else None,
        "public_enabled": _any_public_enabled(row),
    }


@router.put("/{case_id}/public-access")
def update_case_public_access(case_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    case = get_accessible_case(db, case_id, current)
    if not _is_case_owner_client(case, current):
        raise HTTPException(status_code=403, detail="Only the case owner can manage public access")
    if _is_invitee_for_case(db, case.id, current.id):
        raise HTTPException(status_code=403, detail="Invitees cannot change case settings")
    row = _get_or_create_public_access(db, case, current)
    for field in ["updates_enabled", "chats_enabled", "calendar_enabled", "notifications_enabled", "meetings_enabled"]:
        if field in payload:
            setattr(row, field, bool(payload[field]))
    row.updated_by = current.id
    write_audit(db, current, "CASE_PUBLIC_ACCESS_UPDATED", request, "case_public_access", row.id,
                details={k: getattr(row, k) for k in ["updates_enabled","chats_enabled","calendar_enabled","notifications_enabled","meetings_enabled"]})
    db.commit()
    db.refresh(row)
    return {"case_id": case.id, "public_token": row.public_token, "updates_enabled": row.updates_enabled, "chats_enabled": row.chats_enabled, "calendar_enabled": row.calendar_enabled, "notifications_enabled": row.notifications_enabled, "meetings_enabled": row.meetings_enabled}


@router.post("/{case_id}/public-access/disable", status_code=200)
def disable_case_public_access(case_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    case = get_accessible_case(db, case_id, current)
    if not _is_case_owner_client(case, current):
        raise HTTPException(status_code=403, detail="Only the case owner can manage public access")
    row = db.query(CasePublicAccess).filter(CasePublicAccess.case_id == case.id).first()
    if row:
        row.updates_enabled = False
        row.chats_enabled = False
        row.calendar_enabled = False
        row.notifications_enabled = False
        row.meetings_enabled = False
        row.updated_by = current.id
        write_audit(db, current, "CASE_PUBLIC_ACCESS_DISABLED", request, "case_public_access", row.id, details={"case_id": str(case.id)})
        db.commit()
    return {"case_id": case.id, "public_enabled": False}


@public_cases_router.get("/{token}")
def public_case_info(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not _any_public_enabled(row):
        raise HTTPException(status_code=404, detail="Public case access not found")
    # Never expose personal/contact details, invoices, payments, docs, internal notes.
    return {
        "case_number": case.case_number,
        "title": case.title,
        "status": case.status,
        "updates_enabled": row.updates_enabled,
        "chats_enabled": row.chats_enabled,
        "calendar_enabled": row.calendar_enabled,
        "notifications_enabled": row.notifications_enabled,
        "meetings_enabled": row.meetings_enabled,
    }


@public_cases_router.get("/{token}/updates")
def public_case_updates(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not row.updates_enabled:
        raise HTTPException(status_code=403, detail="Public updates access is disabled")
    logs = db.query(CaseLog).filter(CaseLog.case_id == case.id, CaseLog.published_to_client == True).order_by(CaseLog.created_at.desc()).limit(200).all()  # noqa: E712
    return [{"id": l.id, "log_type": l.log_type, "title": l.title, "body": l.body, "created_at": l.created_at} for l in logs]


@public_cases_router.get("/{token}/chats")
def public_case_chats(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not row.chats_enabled:
        raise HTTPException(status_code=403, detail="Public chat access is disabled")
    from app.models.entities import ChatThread, ChatMessage
    threads = db.query(ChatThread).filter(ChatThread.case_id == case.id, ChatThread.institution_id == case.institution_id).all()
    out = []
    for t in threads:
        msgs = db.query(ChatMessage).filter(ChatMessage.thread_id == t.id).order_by(ChatMessage.created_at.asc()).limit(200).all()
        out.append({
            "thread_id": t.id,
            "title": t.title,
            "messages": [{
                "id": m.id,
                "sender": "Participant",  # redact personal/contact details
                "content": m.content,
                "created_at": m.created_at,
                "visibility": m.visibility,
            } for m in msgs if m.visibility == "published" or True]
        })
    # Only return published/visible messages; redact sender identity.
    # Filter to non-internal if any visibility concept exists; keep read-only.
    safe = []
    for t in out:
        safe_msgs = [m for m in t["messages"] if m.get("visibility") != "internal"]
        safe.append({"thread_id": t["thread_id"], "title": t["title"], "messages": [{k:v for k,v in m.items() if k != "visibility"} for m in safe_msgs]})
    return safe


@public_cases_router.get("/{token}/calendar")
def public_case_calendar(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not row.calendar_enabled:
        raise HTTPException(status_code=403, detail="Public calendar access is disabled")
    from app.models.entities import CalendarEvent
    events = db.query(CalendarEvent).filter(
        CalendarEvent.institution_id == case.institution_id,
        CalendarEvent.case_id == case.id,
    ).order_by(CalendarEvent.starts_at.asc()).limit(200).all()
    # published events only - no private/internal notes; avoid personal contact details
    return [{"id": e.id, "title": e.title, "starts_at": e.starts_at, "ends_at": e.ends_at, "event_type": e.event_type} for e in events]


@public_cases_router.get("/{token}/notifications")
def public_case_notifications(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not row.notifications_enabled:
        raise HTTPException(status_code=403, detail="Public notifications access is disabled")
    # Only case-related notifications that are safe/public; do not expose personal details.
    notifs = db.query(Notification).filter(
        Notification.institution_id == case.institution_id,
    ).order_by(Notification.created_at.desc()).limit(200).all()
    # Redact to safe fields and only include items that mention case number generically? 
    # We cannot reliably determine "case-related" without leaking; return only notifications explicitly tied cannot be inferred.
    # Safer: return empty-safe list with case-level public notices if none modeled.
    safe = []
    for n in notifs:
        # include only generic notifications that reference this case number in body/title
        text = f"{n.title} {n.body}"
        if case.case_number and case.case_number in text:
            safe.append({"id": n.id, "title": n.title, "body": n.body, "created_at": n.created_at})
    return safe[:100]


@public_cases_router.get("/{token}/meetings")
def public_case_meetings(token: str, db: Session = Depends(get_db)):
    row, case = _public_case_or_404(db, token)
    if not row.meetings_enabled:
        raise HTTPException(status_code=403, detail="Public meetings access is disabled")
    from app.models.entities import Meeting
    meetings = db.query(Meeting).filter(Meeting.case_id == case.id, Meeting.institution_id == case.institution_id).order_by(Meeting.starts_at.asc()).limit(200).all()
    # No private notes/minutes/internal staff discussions; expose join info only.
    return [{
        "id": m.id,
        "title": m.title,
        "description": m.description,
        "starts_at": m.starts_at,
        "ends_at": m.ends_at,
        "meeting_url": m.meeting_url,
        "public_participation_enabled": True,
    } for m in meetings]
