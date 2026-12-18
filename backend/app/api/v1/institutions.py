"""Institution registration, directory and verification workflows."""

from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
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

STORAGE_DIR = Path(__file__).resolve().parents[3] / "private_storage"
STORAGE_DIR.mkdir(exist_ok=True)
MAX_VERIFICATION_FILE_BYTES = 10 * 1024 * 1024
ALLOWED_VERIFICATION_MIME = {
    "application/pdf", "image/jpeg", "image/png",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
REQUIRED_VERIFICATION_DOCS = {"business_licence", "nin", "certificate_of_incorporation"}

router = APIRouter(prefix="/institutions", tags=["Institutions"])

VALID_STATUSES = [
    "Draft", "Submitted", "Pending Verification", "Under Review",
    "More Information Required", "Additional Information Required",
    "Approved", "Rejected", "Suspended",
]


def _hash_nin(nin: str) -> str:
    return hashlib.sha256(nin.strip().encode("utf-8")).hexdigest()


def _mask_nin(nin: str) -> str:
    cleaned = nin.strip()
    if len(cleaned) <= 4:
        return "*" * len(cleaned)
    return f"{'*' * (len(cleaned) - 4)}{cleaned[-4:]}"


@router.post("/register", response_model=InstitutionOut, status_code=status.HTTP_201_CREATED)
def register_institution(payload: InstitutionCreate, request: Request, db: Session = Depends(get_db)):
    if db.query(Institution).filter(Institution.crn == payload.crn).first():
        raise HTTPException(status_code=409, detail="CRN already registered")
    # Never log or persist raw NIN beyond hashed/masked derivation.
    nin_hash = _hash_nin(payload.applicant_nin) if payload.applicant_nin else None
    nin_masked = _mask_nin(payload.applicant_nin) if payload.applicant_nin else None
    institution = Institution(
        name=payload.name, crn=payload.crn, email=payload.email,
        phone=payload.phone, address=payload.address, status="Draft",
        applicant_full_name=payload.applicant_full_name,
        applicant_phone=payload.applicant_phone,
        applicant_email=payload.applicant_email,
        applicant_nin_hash=nin_hash,
        applicant_nin_masked=nin_masked,
        business_licence_details=payload.business_licence_details,
        company_registration_details=payload.company_registration_details,
        professional_credentials=payload.professional_credentials,
    )
    db.add(institution)
    db.flush()

    # Bootstrapping administrator for the institution (restricted until approved).
    role = db.query(Role).filter(Role.code == "INSTITUTION_ADMIN").first()
    if role:
        admin_email = payload.applicant_email or payload.email or f"admin-{payload.crn.lower()}@court.local"
        if db.query(User).filter(User.email == admin_email).first():
            raise HTTPException(status_code=409, detail="Administrator email already registered")
        if not payload.admin_password:
            raise HTTPException(status_code=422, detail="admin_password is required for legal official registration")
        admin_user = User(
            email=str(admin_email),
            password_hash=get_password_hash(payload.admin_password),
            full_name=payload.applicant_full_name or f"{payload.name} Administrator",
            phone=payload.applicant_phone or payload.phone,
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


@router.post("/{institution_id}/documents/upload", response_model=InstitutionDocOut, status_code=201)
async def upload_verification_document(
    institution_id: UUID,
    document_type: str = Query(...),
    file: UploadFile = File(...),
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    """Secure verification document upload (SRS 3.1)."""
    institution_scope(institution_id, current)
    if document_type not in REQUIRED_VERIFICATION_DOCS:
        raise HTTPException(status_code=422, detail="Invalid verification document type")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=422, detail="Empty file")
    if len(content) > MAX_VERIFICATION_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File too large (max 10MB)")
    if file.content_type not in ALLOWED_VERIFICATION_MIME:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    suffix = Path(file.filename or "document").suffix[:10].lower()
    safe_name = f"verification_{uuid.uuid4().hex}{suffix}"
    path = STORAGE_DIR / safe_name
    path.write_bytes(content)

    doc = InstitutionDocument(
        institution_id=institution_id,
        document_type=document_type,
        storage_key=safe_name,
        file_name=(file.filename or safe_name)[:255],
        mime_type=file.content_type,
        size_bytes=len(content),
        status="Pending",
    )
    db.add(doc)
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if institution and institution.status == "Draft":
        institution.status = "Draft"  # remains draft until explicit submission
    write_audit(db, current, "VERIFICATION_DOCUMENT_UPLOADED", request, "institution_document", None,
                details={"document_type": document_type, "size_bytes": len(content)})
    db.commit()
    db.refresh(doc)
    return doc


@router.post("/{institution_id}/submit", response_model=InstitutionOut)
def submit_institution_registration(
    institution_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    """Submit registration for admin review. Requires all 3 mandatory documents."""
    institution_scope(institution_id, current)
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if not institution:
        raise HTTPException(status_code=404, detail="Institution not found")
    # Required personal/institutional fields (SRS 3.1)
    missing = []
    for field in ["applicant_full_name", "applicant_phone", "applicant_email",
                  "business_licence_details", "company_registration_details", "professional_credentials"]:
        if not getattr(institution, field):
            missing.append(field)
    if not institution.applicant_nin_hash:
        missing.append("applicant_nin")
    if missing:
        raise HTTPException(status_code=422, detail={"message": "Missing required registration fields", "missing": missing})
    docs = db.query(InstitutionDocument).filter(InstitutionDocument.institution_id == institution_id).all()
    present_types = {d.document_type for d in docs}
    missing_docs = sorted(REQUIRED_VERIFICATION_DOCS - present_types)
    if missing_docs:
        raise HTTPException(status_code=422, detail={"message": "All 3 verification documents are required before submission", "missing_documents": missing_docs})
    institution.status = "Submitted"
    write_audit(db, current, "INSTITUTION_SUBMITTED", request, "institution", institution_id)
    db.commit()
    db.refresh(institution)
    return institution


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
    """Legacy metadata registration (kept for compatibility). Prefer /documents/upload."""
    institution_scope(institution_id, current)
    if document_type not in REQUIRED_VERIFICATION_DOCS:
        raise HTTPException(status_code=422, detail="Invalid verification document type")
    if not storage_key:
        raise HTTPException(status_code=422, detail="storage_key is required")
    # Only allow reference to an existing managed storage object name (no paths).
    if "/" in storage_key or "\\" in storage_key or ".." in storage_key:
        raise HTTPException(status_code=422, detail="Invalid storage key")
    doc = InstitutionDocument(
        institution_id=institution_id,
        document_type=document_type,
        storage_key=storage_key,
        file_name=file_name,
    )
    db.add(doc)
    write_audit(db, current, "VERIFICATION_DOCUMENT_SUBMITTED", request, "institution_document", doc.id,
                details={"document_type": document_type})
    db.commit()
    db.refresh(doc)
    return doc


verification_router = APIRouter(prefix="/verification", tags=["Verification"])


@verification_router.post("/institutions/{institution_id}/review", response_model=InstitutionOut)
def review_institution(
    institution_id: UUID,
    action: str = Query(..., pattern="^(under_review|approve|reject|request_info)$"),
    reason: str | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.verify")),
):
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if not institution:
        raise HTTPException(status_code=404, detail="Institution not found")
    if action == "under_review":
        if institution.status not in {"Submitted", "Pending Verification", "More Information Required"}:
            raise HTTPException(status_code=409, detail="Institution cannot be moved to under review from current status")
        institution.status = "Under Review"
    elif action == "approve":
        docs = db.query(InstitutionDocument).filter(InstitutionDocument.institution_id == institution.id).all()
        present = {d.document_type for d in docs}
        if not REQUIRED_VERIFICATION_DOCS.issubset(present):
            raise HTTPException(status_code=422, detail="Cannot approve: all 3 verification documents are required")
        if not all(d.status == "Approved" for d in docs if d.document_type in REQUIRED_VERIFICATION_DOCS):
            raise HTTPException(status_code=422, detail="Cannot approve: all required documents must be approved")
        institution.status = "Approved"
    elif action == "reject":
        if not reason:
            raise HTTPException(status_code=422, detail="Rejection reason required")
        institution.status = "Rejected"
    else:
        if not reason:
            raise HTTPException(status_code=422, detail="Reason required")
        institution.status = "Additional Information Required"
    write_audit(db, current, f"INSTITUTION_REVIEW_{action.upper()}", request, "institution", institution_id,
                details={"reason": reason, "status": institution.status})
    db.commit()
    db.refresh(institution)
    return institution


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
        present = {d.document_type for d in docs}
        required_docs = [d for d in docs if d.document_type in REQUIRED_VERIFICATION_DOCS]
        if REQUIRED_VERIFICATION_DOCS.issubset(present) and required_docs and all(d.status == "Approved" for d in required_docs):
            # Final approval is an explicit admin action; keep under review/submitted until reviewed.
            if institution.status in {"Under Review", "Submitted", "Pending Verification"}:
                institution.status = "Under Review"
        elif any(d.status == "Rejected" for d in required_docs):
            institution.status = "Rejected"
        elif any(d.status == "More Information Required" for d in required_docs):
            institution.status = "Additional Information Required"

    write_audit(
        db, current, f"VERIFICATION_{payload.action.upper()}", request,
        "institution_document", document_id, details={"reason": payload.reason, "document_type": doc.document_type},
    )
    db.commit()
    db.refresh(doc)
    return doc
