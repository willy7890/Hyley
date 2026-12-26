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
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_permission, require_system_permission, write_audit
from app.core.security import create_access_token, decode_token, get_password_hash
from app.models.entities import (
    DocumentSubmissionVersion, Institution, InstitutionDocument, Notification, Role, SecurityEvent, Staff, User,
    SubscriptionPlan, InstitutionSubscription,
)
from app.schemas import (
    InstitutionCreate,
    InstitutionDocOut,
    InstitutionOut,
    InstitutionRegistrationOut,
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
REGISTRATION_UPLOAD_TOKEN_MINUTES = 24 * 60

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


def _registration_conflict(code: str, field: str, message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail={"code": code, "field": field, "message": message})


@router.post("/register", response_model=InstitutionRegistrationOut, status_code=status.HTTP_201_CREATED)
def register_institution(payload: InstitutionCreate, request: Request, db: Session = Depends(get_db)):
    from sqlalchemy import func as _func
    # Field-specific duplicate checks before creating anything (case-insensitive
    # for CRN/email so near-duplicates cannot slip past the unique constraints).
    crn_clean = payload.crn.strip()
    if db.query(Institution).filter(_func.lower(Institution.crn) == crn_clean.lower()).first():
        raise _registration_conflict(
            "CRN_ALREADY_REGISTERED", "crn",
            "An institution with this CRN / registration number is already registered. "
            "If this is your institution, sign in with the administrator account you created — it activates once approved.",
        )
    admin_email = payload.applicant_email or payload.email or f"admin-{crn_clean.lower()}@court.local"
    if db.query(User).filter(_func.lower(User.email) == str(admin_email).strip().lower()).first():
        raise _registration_conflict(
            "ADMIN_EMAIL_ALREADY_REGISTERED", "applicant_email",
            "An account with this administrator email is already registered. Sign in with that account or use a different email.",
        )
    admin_phone = payload.applicant_phone or payload.phone
    if admin_phone and db.query(User).filter(User.phone == admin_phone.strip()).first():
        raise _registration_conflict(
            "PHONE_ALREADY_REGISTERED", "applicant_phone",
            "An account with this phone number is already registered. Sign in or use a different phone number.",
        )
    if not payload.admin_password:
        raise HTTPException(status_code=422, detail="admin_password is required for legal official registration")
    role = db.query(Role).filter(Role.code == "INSTITUTION_ADMIN").first()
    if not role:
        raise HTTPException(status_code=503, detail="Institution registration is not available right now.")

    # Never log or persist raw NIN beyond hashed/masked derivation.
    nin_hash = _hash_nin(payload.applicant_nin) if payload.applicant_nin else None
    nin_masked = _mask_nin(payload.applicant_nin) if payload.applicant_nin else None
    institution = Institution(
        name=payload.name, crn=payload.crn, email=payload.email,
        phone=payload.phone, address=payload.address,
        status="Pending Verification",  # SRS 3.1.1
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

    # Bootstrapping registrant account (Institution Administrator role assigned only after approval - SRS 3.1.4).
    # Account is created but staff membership is inactive until approval.
    admin_user = User(
        email=str(admin_email),
        password_hash=get_password_hash(payload.admin_password),
        full_name=payload.applicant_full_name or f"{payload.name} Administrator",
        phone=payload.applicant_phone or payload.phone,
    )
    db.add(admin_user)
    db.flush()
    db.add(Staff(user_id=admin_user.id, institution_id=institution.id, role_id=role.id, is_active=False))

    # Notify system admins / verification officers (SRS 3.1.1/3.1.5).
    for sa in db.query(User).filter(User.is_superadmin == True).all():  # noqa: E712
        db.add(Notification(
            user_id=sa.id,
            title="New institution registration submitted",
            body=f"Institution '{institution.name}' submitted registration and is pending verification.",
            type="in_app",
        ))
    db.add(SecurityEvent(
        event_type="INSTITUTION_REGISTRATION_SUBMITTED",
        severity="LOW",
        details={"institution_crn": institution.crn, "status": institution.status},
        ip_address=request.client.host if request and request.client else None,
    ))
    db.commit()
    db.refresh(institution)
    response = InstitutionOut.model_validate(institution).model_dump()
    response["registration_upload_token"] = create_access_token(
        {
            "sub": str(admin_user.id),
            "jti": str(uuid.uuid4()),
            "purpose": "institution_registration_upload",
            "institution_id": str(institution.id),
        },
        expires_minutes=REGISTRATION_UPLOAD_TOKEN_MINUTES,
    )
    response["registration_token_expires_in"] = REGISTRATION_UPLOAD_TOKEN_MINUTES * 60
    return response


def _registration_upload_user(
    institution_id: UUID,
    request: Request,
    db: Session,
) -> tuple[CurrentUser, Institution]:
    authorization = request.headers.get("authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="Registration upload token required")

    claims = decode_token(token.strip())
    if claims.get("purpose") != "institution_registration_upload" or claims.get("institution_id") != str(institution_id):
        raise HTTPException(status_code=403, detail="Registration upload token is not valid for this institution")
    try:
        user_id = UUID(claims.get("sub", ""))
    except (TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid registration upload token")
    jti = claims.get("jti")
    if not jti:
        raise HTTPException(status_code=401, detail="Invalid registration upload token")

    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    staff = db.query(Staff).filter(
        Staff.institution_id == institution_id,
        Staff.user_id == user_id,
    ).first()
    if (
        not institution
        or not user
        or not staff
        or staff.is_active
        or user.email != (institution.applicant_email or institution.email)
        or institution.status != "Pending Verification"
    ):
        raise HTTPException(status_code=403, detail="Registration upload is no longer available")

    current = CurrentUser(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role_codes=[],
        institution_ids=[institution.id],
        client_id=None,
        staff_profiles=[staff.id],
        is_superadmin=False,
        platform="registration",
        jti=jti,
    )
    return current, institution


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
    # Keep status/membership consistent with the verification-review path:
    # an Approved institution must not leave its staff inactive (that strands
    # the institution admin with no active role and a 403 on every login).
    if institution.status == "Approved":
        for staff in db.query(Staff).filter(Staff.institution_id == institution.id).all():
            staff.is_active = True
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


@router.get("/{institution_id}/documents/{document_id}/versions")
def list_verification_document_versions(
    institution_id: UUID,
    document_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.view")),
):
    institution_scope(institution_id, current)
    doc = db.query(InstitutionDocument).filter(
        InstitutionDocument.id == document_id,
        InstitutionDocument.institution_id == institution_id,
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    versions = db.query(DocumentSubmissionVersion).filter(
        DocumentSubmissionVersion.document_id == doc.id
    ).order_by(DocumentSubmissionVersion.version_number.desc()).all()
    return [
        {
            "id": v.id,
            "document_id": v.document_id,
            "version_number": v.version_number,
            "file_name": v.file_name,
            "mime_type": v.mime_type,
            "size_bytes": v.size_bytes,
            "submitted_at": v.submitted_at,
            "status": v.status,
            "reviewer_id": v.reviewer_id,
            "reviewed_at": v.reviewed_at,
            "review_reason": v.review_reason,
        }
        for v in versions
    ]


async def _store_verification_document(
    institution_id: UUID,
    document_type: str,
    file: UploadFile,
    request: Request,
    db: Session,
    current: CurrentUser,
) -> InstitutionDocument:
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

    doc = db.query(InstitutionDocument).filter(
        InstitutionDocument.institution_id == institution_id,
        InstitutionDocument.document_type == document_type,
    ).order_by(InstitutionDocument.created_at.desc()).first()

    if doc:
        # Preserve previous submission as history (SRS 3.1.2) - do not overwrite.
        prior_versions = db.query(DocumentSubmissionVersion).filter(DocumentSubmissionVersion.document_id == doc.id).count()
        db.add(DocumentSubmissionVersion(
            document_id=doc.id,
            version_number=prior_versions + 1,
            storage_key=doc.storage_key,
            file_name=doc.file_name,
            mime_type=doc.mime_type,
            size_bytes=doc.size_bytes,
            submitted_by=current.id,
            status=doc.status,
            reviewer_id=doc.verified_by,
            reviewed_at=doc.verified_at,
            review_reason=doc.rejection_reason,
        ))
        doc.storage_key = safe_name
        doc.file_name = (file.filename or safe_name)[:255]
        doc.mime_type = file.content_type
        doc.size_bytes = len(content)
        doc.status = "Pending"
        doc.rejection_reason = None
        doc.verified_by = None
        doc.verified_at = None
    else:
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
        db.flush()
        db.add(DocumentSubmissionVersion(
            document_id=doc.id,
            version_number=1,
            storage_key=safe_name,
            file_name=doc.file_name,
            mime_type=file.content_type,
            size_bytes=len(content),
            submitted_by=current.id,
            status="Submitted",
        ))

    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if institution and institution.status in {"Draft"}:
        institution.status = "Pending Verification"
    version_count = db.query(DocumentSubmissionVersion).filter(DocumentSubmissionVersion.document_id == doc.id).count()
    write_audit(db, current, "VERIFICATION_DOCUMENT_UPLOADED", request, "institution_document", doc.id,
                details={"document_type": document_type, "size_bytes": len(content), "version_count": version_count})
    db.commit()
    db.refresh(doc)
    return doc


@router.post("/registration/{institution_id}/documents/upload", response_model=InstitutionDocOut, status_code=201)
async def upload_registration_document(
    institution_id: UUID,
    document_type: str = Query(...),
    file: UploadFile = File(...),
    request: Request = None,
    db: Session = Depends(get_db),
):
    """Upload verification documents using a short-lived, institution-scoped registration token."""
    current, _institution = _registration_upload_user(institution_id, request, db)
    return await _store_verification_document(institution_id, document_type, file, request, db, current)


@router.post("/{institution_id}/documents/upload", response_model=InstitutionDocOut, status_code=201)
async def upload_verification_document(
    institution_id: UUID,
    document_type: str = Query(...),
    file: UploadFile = File(...),
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    """Secure verification document upload/resubmission (SRS 3.1)."""
    institution_scope(institution_id, current)
    return await _store_verification_document(institution_id, document_type, file, request, db, current)


def _submit_institution_registration(
    institution_id: UUID,
    request: Request,
    db: Session,
    current: CurrentUser,
) -> Institution:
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


@router.post("/registration/{institution_id}/submit", response_model=InstitutionOut)
def submit_registration_documents(
    institution_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
):
    current, _institution = _registration_upload_user(institution_id, request, db)
    return _submit_institution_registration(institution_id, request, db, current)


@router.post("/{institution_id}/submit", response_model=InstitutionOut)
def submit_institution_registration(
    institution_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("institutions.manage")),
):
    """Submit registration for admin review. Requires all 3 mandatory documents."""
    return _submit_institution_registration(institution_id, request, db, current)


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
        if not all(d.status in {"Approved", "VERIFIED"} for d in docs if d.document_type in REQUIRED_VERIFICATION_DOCS):
            raise HTTPException(status_code=422, detail="Cannot approve: all required documents must be approved")
        if not institution.institution_code:
            institution.institution_code = f"INST-{datetime.now(timezone.utc).year}-{uuid.uuid4().hex[:8].upper()}"
        institution.status = "Approved"
        institution.approved_at = datetime.now(timezone.utc)
        institution.approved_by = current.id
        # Activate registrant/institution admin staff only after approval (SRS 3.1.4).
        for staff in db.query(Staff).filter(Staff.institution_id == institution.id).all():
            staff.is_active = True
        # Notify institution users.
        staff_users = db.query(User).join(Staff, Staff.user_id == User.id).filter(Staff.institution_id == institution.id).all()
        for u in staff_users:
            db.add(Notification(user_id=u.id, institution_id=institution.id, title="Institution approved",
                                body="Your institution registration has been approved. You may now access the institutional workspace.", type="in_app"))
    elif action == "reject":
        if not reason:
            raise HTTPException(status_code=422, detail="Rejection reason required")
        institution.status = "Rejected"
        for u in db.query(User).join(Staff, Staff.user_id == User.id).filter(Staff.institution_id == institution.id).all():
            db.add(Notification(user_id=u.id, institution_id=institution.id, title="Institution registration rejected",
                                body="Your institution registration was reviewed. Please contact support for details.", type="in_app"))
    else:
        if not reason:
            raise HTTPException(status_code=422, detail="Reason required")
        institution.status = "Additional Information Required"
        for u in db.query(User).join(Staff, Staff.user_id == User.id).filter(Staff.institution_id == institution.id).all():
            db.add(Notification(user_id=u.id, institution_id=institution.id, title="Additional information required",
                                body="Your institution registration requires additional information. Please review and resubmit.", type="in_app"))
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
    current: CurrentUser = Depends(require_system_permission("institutions.verify")),
):
    doc = db.query(InstitutionDocument).filter(InstitutionDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if payload.action == "approve":
        doc.status = "VERIFIED"
        doc.rejection_reason = None
    elif payload.action == "reject":
        if not payload.reason:
            raise HTTPException(status_code=422, detail="Rejection reason required")
        doc.status = "REJECTED"
        doc.rejection_reason = payload.reason
    else:
        if not payload.reason:
            raise HTTPException(status_code=422, detail="Reason required")
        doc.status = "MORE_INFORMATION_REQUIRED"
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
        approved_statuses = {"Approved", "VERIFIED"}
        rejected_statuses = {"Rejected", "REJECTED"}
        more_info_statuses = {"More Information Required", "MORE_INFORMATION_REQUIRED"}
        if REQUIRED_VERIFICATION_DOCS.issubset(present) and required_docs and all(d.status in approved_statuses for d in required_docs):
            # Final approval is an explicit admin action; keep under review/submitted until reviewed.
            if institution.status in {"Under Review", "Submitted", "Pending Verification", "PENDING_VERIFICATION"}:
                institution.status = "Under Review"
        elif any(d.status in rejected_statuses for d in required_docs):
            institution.status = "Rejected"
        elif any(d.status in more_info_statuses for d in required_docs):
            institution.status = "Additional Information Required"

    write_audit(
        db, current, f"VERIFICATION_{payload.action.upper()}", request,
        "institution_document", document_id, details={"reason": payload.reason, "document_type": doc.document_type},
    )
    db.commit()
    db.refresh(doc)
    return doc
