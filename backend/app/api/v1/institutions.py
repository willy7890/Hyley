"""Institution registration, directory and verification workflows."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_permission, write_audit
from app.core.security import get_password_hash
from app.models.entities import Institution, InstitutionDocument, Role, Staff, User, SubscriptionPlan, InstitutionSubscription
from app.schemas import (
    InstitutionCreate,
    InstitutionDocOut,
    InstitutionOut,
    InstitutionUpdate,
    Page,
    VerificationAction,
)

router = APIRouter(prefix="/institutions", tags=["Institutions"])

VALID_STATUSES = [
    "Draft", "Pending Verification", "Under Review", "More Information Required",
    "Approved", "Rejected", "Suspended",
]


@router.post("/register", response_model=InstitutionOut, status_code=status.HTTP_201_CREATED)
def register_institution(payload: InstitutionCreate, request: Request, db: Session = Depends(get_db)):
    if db.query(Institution).filter(Institution.crn == payload.crn).first():
        raise HTTPException(status_code=409, detail="CRN already registered")
    institution = Institution(
        name=payload.name, crn=payload.crn, email=payload.email,
        phone=payload.phone, address=payload.address, status="Draft",
    )
    db.add(institution)
    db.flush()

    # Bootstrapping administrator for the institution.
    role = db.query(Role).filter(Role.code == "INSTITUTION_ADMIN").first()
    if role:
        admin_user = User(
            email=str(payload.email or f"admin-{payload.crn.lower()}@court.local"),
            password_hash=get_password_hash(payload.admin_password or "ChangeMe123!"),
            full_name=f"{payload.name} Administrator",
        )
        db.add(admin_user)
        db.flush()
        db.add(Staff(user_id=admin_user.id, institution_id=institution.id, role_id=role.id))
    db.commit()
    db.refresh(institution)
    return institution


@router.get("", response_model=Page[InstitutionOut])
def list_institutions(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    status_filter: str | None = Query(None, alias="status"),
    search: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.view")),
):
    query = db.query(Institution)
    if not current.is_superadmin:
        query = query.filter(Institution.id.in_(current.institution_ids))
    if status_filter:
        query = query.filter(Institution.status == status_filter)
    if search:
        query = query.filter(Institution.name.ilike(f"%{search}%"))
    total = query.count()
    items = query.order_by(Institution.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


@router.get("/{institution_id}", response_model=InstitutionOut)
def get_institution(
    institution_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.view")),
):
    institution_scope(institution_id, current)
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if not institution:
        raise HTTPException(status_code=404, detail="Institution not found")
    return institution


@router.patch("/{institution_id}", response_model=InstitutionOut)
def update_institution(
    institution_id: UUID,
    payload: InstitutionUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    institution_scope(institution_id, current)
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if not institution:
        raise HTTPException(status_code=404, detail="Institution not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "status" and value not in VALID_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid institution status")
        setattr(institution, field, value)
    write_audit(db, current, "INSTITUTION_UPDATED", request, "institution", institution_id)
    db.commit()
    db.refresh(institution)
    return institution


@router.get("/{institution_id}/documents", response_model=list[InstitutionDocOut])
def list_verification_documents(
    institution_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.view")),
):
    institution_scope(institution_id, current)
    return db.query(InstitutionDocument).filter(
        InstitutionDocument.institution_id == institution_id
    ).order_by(InstitutionDocument.created_at.desc()).all()


@router.post("/{institution_id}/documents", response_model=InstitutionDocOut, status_code=201)
def register_verification_document(
    institution_id: UUID,
    document_type: str,
    storage_key: str,
    file_name: str | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    institution_scope(institution_id, current)
    if document_type not in {"business_licence", "nin", "certificate_of_incorporation"}:
        raise HTTPException(status_code=422, detail="Invalid verification document type")
    if not storage_key:
        raise HTTPException(status_code=422, detail="storage_key is required")
    doc = InstitutionDocument(
        institution_id=institution_id,
        document_type=document_type,
        storage_key=storage_key,
        file_name=file_name,
    )
    db.add(doc)
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if institution and institution.status == "Draft":
        institution.status = "Pending Verification"
    write_audit(db, current, "VERIFICATION_DOCUMENT_SUBMITTED", request, "institution_document", doc.id)
    db.commit()
    db.refresh(doc)
    return doc


verification_router = APIRouter(prefix="/verification", tags=["Verification"])


@verification_router.post("/documents/{document_id}", response_model=InstitutionDocOut)
def verify_document(
    document_id: UUID,
    payload: VerificationAction,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.verify")),
):
    doc = db.query(InstitutionDocument).filter(InstitutionDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if payload.action == "approve":
        doc.status = "Approved"
        doc.rejection_reason = None
    elif payload.action == "reject":
        if not payload.reason:
            raise HTTPException(status_code=422, detail="Rejection reason required")
        doc.status = "Rejected"
        doc.rejection_reason = payload.reason
    else:
        if not payload.reason:
            raise HTTPException(status_code=422, detail="Reason required")
        doc.status = "More Information Required"
        doc.rejection_reason = payload.reason
    doc.verified_by = current.id
    doc.verified_at = datetime.now(timezone.utc)

    institution = db.query(Institution).filter(Institution.id == doc.institution_id).first()
    if institution:
        docs = db.query(InstitutionDocument).filter(
            InstitutionDocument.institution_id == institution.id
        ).all()
        if docs and all(d.status == "Approved" for d in docs):
            institution.status = "Approved"
        elif any(d.status == "Rejected" or d.status == "More Information Required" for d in docs):
            institution.status = "More Information Required"

    write_audit(
        db, current, f"VERIFICATION_{payload.action.upper()}", request,
        "institution_document", document_id, details={"reason": payload.reason},
    )
    db.commit()
    db.refresh(doc)
    return doc
