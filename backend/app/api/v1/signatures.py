"""Electronic signature workflow foundation (SRS 5.7 / 3.18 continuation).

Implements: status machine, multi-signer records, OTP verification, append-only
events, checksum capture, subscription gating. PDF field rendering/certificate
PDF generation and external SMS/email delivery are partially implemented/pending.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.config import DEBUG, ENVIRONMENT
from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_approved_institution, require_permission, write_audit
from app.api.v1.finance import enforce_feature
from app.models.entities import Document, SignatureEvent, SignatureField, SignatureRequest, SignatureSigner

router = APIRouter(prefix="/signatures", tags=["Signatures"])

STATUSES = {"Draft", "Sent", "In Progress", "Completed", "Declined", "Voided", "Expired"}
ALLOWED_TRANSITIONS = {
    "Draft": {"Sent", "Voided"},
    "Sent": {"In Progress", "Completed", "Declined", "Voided", "Expired"},
    "In Progress": {"Completed", "Declined", "Voided", "Expired"},
    "Completed": set(),
    "Declined": set(),
    "Voided": set(),
    "Expired": set(),
}
STORAGE_DIR = Path(__file__).resolve().parents[3] / "private_storage"


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _event(db: Session, req: SignatureRequest, event_type: str, *, actor_id=None, signer_id=None, outcome="success", request: Request | None = None, checksum=None, metadata=None):
    db.add(SignatureEvent(
        request_id=req.id,
        signer_id=signer_id,
        actor_id=actor_id,
        institution_id=req.institution_id,
        event_type=event_type,
        outcome=outcome,
        ip_address=request.client.host if request and request.client else None,
        device_info=request.headers.get("user-agent") if request else None,
        document_checksum=checksum,
        metadata_json=metadata or {},
    ))


def _transition(req: SignatureRequest, new_status: str):
    if new_status == req.status:
        return
    if new_status not in STATUSES:
        raise HTTPException(status_code=422, detail="Invalid signature status")
    if new_status not in ALLOWED_TRANSITIONS.get(req.status, set()):
        raise HTTPException(status_code=409, detail=f"Invalid signature status transition: {req.status} -> {new_status}")
    req.status = new_status


def _refresh_expiry(db: Session, req: SignatureRequest):
    if req.status in {"Completed", "Declined", "Voided", "Expired"}:
        return
    if req.expires_at and datetime.now(timezone.utc) > req.expires_at:
        req.status = "Expired"


def _get_request(db: Session, request_id: UUID, current: CurrentUser) -> SignatureRequest:
    sr = db.query(SignatureRequest).filter(SignatureRequest.id == request_id).first()
    if not sr:
        raise HTTPException(status_code=404, detail="Signature request not found")
    if not current.is_superadmin and sr.institution_id not in current.institution_ids and not (current.email and sr.signer_email.lower() == current.email.lower()):
        # also allow signer by signer record
        signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.email == current.email).first()
        if not signer:
            raise HTTPException(status_code=403, detail="Not authorized")
    return sr


@router.get("")
def list_signature_requests(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    query = db.query(SignatureRequest)
    if current.is_superadmin:
        pass
    elif current.is_staff:
        query = query.filter(SignatureRequest.institution_id.in_(current.institution_ids))
    else:
        # Clients see only requests addressed to them (SRS 5.7 privacy)
        query = query.filter(SignatureRequest.signer_email == current.email)
    items = query.order_by(SignatureRequest.created_at.desc()).limit(200).all()
    for sr in items:
        before = sr.status
        _refresh_expiry(db, sr)
        if sr.status != before:
            _event(db, sr, "REQUEST_EXPIRED", actor_id=current.id, checksum=sr.original_checksum)
    db.commit()
    return items


@router.post("", status_code=201)
def create_signature_request(
    document_id: UUID,
    signer_email: str,
    case_id: UUID | None = None,
    signing_mode: str = Query("parallel", pattern="^(parallel|sequential)$"),
    expires_at: datetime | None = None,
    records_folder: str | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("signatures.manage")),
):
    require_approved_institution(db, current)
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    institution_scope(document.institution_id, current)
    enforce_feature(db, document.institution_id, "signatures")
    sr = SignatureRequest(
        document_id=document.id,
        institution_id=document.institution_id,
        case_id=case_id or document.case_id,
        requested_by=current.id,
        signer_email=signer_email.lower().strip(),
        status="Draft",
        signing_mode=signing_mode,
        expires_at=expires_at,
        records_folder=records_folder,
    )
    db.add(sr)
    db.flush()
    db.add(SignatureSigner(
        request_id=sr.id,
        signer_type="external" if "@" in signer_email else "external",
        email=signer_email.lower().strip(),
        full_name=signer_email.lower().strip(),
        order_index=1,
        status="Pending",
    ))
    _event(db, sr, "REQUEST_CREATED", actor_id=current.id, request=request, metadata={"document_id": str(document.id)})
    write_audit(db, current, "SIGNATURE_REQUEST_CREATED", request, "signature_request", sr.id,
                details={"signer_email": sr.signer_email, "document_id": str(document.id)})
    db.commit()
    db.refresh(sr)
    return sr


@router.post("/{request_id}/send")
def send_signature_request(request_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("signatures.manage"))):
    sr = _get_request(db, request_id, current)
    institution_scope(sr.institution_id, current)
    enforce_feature(db, sr.institution_id, "signatures")
    if sr.status != "Draft":
        raise HTTPException(status_code=409, detail="Only draft requests can be sent")
    doc = db.query(Document).filter(Document.id == sr.document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    path = STORAGE_DIR / doc.storage_key
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored document missing")
    sr.original_checksum = _sha256_bytes(path.read_bytes())
    _transition(sr, "Sent")
    _event(db, sr, "REQUEST_SENT", actor_id=current.id, request=request, checksum=sr.original_checksum)
    # Notification metadata only (no confidential content). Actual SMS/email delivery provider is integration-dependent.
    _event(db, sr, "NOTIFICATION_QUEUED", actor_id=current.id, request=request, checksum=sr.original_checksum,
           metadata={"channels": ["in_app", "sms", "email"], "privacy": "no_confidential_content"})
    db.commit()
    return {"id": sr.id, "status": sr.status, "original_checksum": sr.original_checksum}


@router.post("/{request_id}/otp/request")
def request_signer_otp(request_id: UUID, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    sr = _get_request(db, request_id, current)
    _refresh_expiry(db, sr)
    if sr.status in {"Expired", "Voided", "Completed", "Declined"}:
        raise HTTPException(status_code=409, detail=f"Request is {sr.status}")
    signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.email == current.email).first()
    if not signer and current.email and sr.signer_email.lower() == current.email.lower():
        signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id).order_by(SignatureSigner.order_index.asc()).first()
    if not signer:
        raise HTTPException(status_code=403, detail="Not an authorized signer for this request")
    code = f"{secrets.randbelow(1_000_000):06d}"
    signer.otp_hash = _sha256_text(code)
    signer.otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    signer.otp_attempts = 0
    _event(db, sr, "SIGNER_OTP_REQUESTED", actor_id=current.id, signer_id=signer.id, request=request)
    db.commit()
    result = {"sent": True, "expires_in": 600}
    if DEBUG and ENVIRONMENT == "development":
        result["dev_code"] = code
    return result


@router.post("/{request_id}/otp/verify")
def verify_signer_otp(request_id: UUID, code: str = Query(..., min_length=4, max_length=10), request: Request = None, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    sr = _get_request(db, request_id, current)
    signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.email == current.email).first()
    if not signer:
        raise HTTPException(status_code=403, detail="Not an authorized signer")
    if not signer.otp_hash or not signer.otp_expires_at or signer.otp_expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="OTP expired or not requested")
    if signer.otp_attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many OTP attempts")
    if _sha256_text(code) != signer.otp_hash:
        signer.otp_attempts += 1
        _event(db, sr, "SIGNER_OTP_FAILED", actor_id=current.id, signer_id=signer.id, outcome="failed", request=request)
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid OTP")
    signer.otp_verified_at = datetime.now(timezone.utc)
    signer.otp_hash = None
    _event(db, sr, "SIGNER_OTP_VERIFIED", actor_id=current.id, signer_id=signer.id, request=request)
    db.commit()
    return {"verified": True}


@router.post("/{request_id}/sign")
def sign_request(request_id: UUID, signature_data: str, signature_method: str = Query("draw", pattern="^(draw|type|saved|in_person)$"), request: Request = None, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    sr = _get_request(db, request_id, current)
    _refresh_expiry(db, sr)
    if sr.status == "Expired":
        db.commit()
        raise HTTPException(status_code=409, detail="Request is expired")
    if sr.status in {"Voided", "Completed", "Declined"}:
        raise HTTPException(status_code=409, detail=f"Request is {sr.status}")
    signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.email == current.email).first()
    if not signer:
        # legacy fallback
        if current.email and sr.signer_email.lower() == current.email.lower():
            signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id).first()
        else:
            raise HTTPException(status_code=403, detail="Not authorized to sign this request")
    if not signer.otp_verified_at:
        raise HTTPException(status_code=403, detail="OTP verification required before signing")
    # Sequential order enforcement
    if sr.signing_mode == "sequential":
        prior_pending = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.order_index < signer.order_index, SignatureSigner.status != "Signed").first()
        if prior_pending:
            raise HTTPException(status_code=409, detail="Previous signer must sign first")
    if sr.status == "Draft":
        raise HTTPException(status_code=409, detail="Request must be sent before signing")
    if sr.status == "Sent":
        _transition(sr, "In Progress")
    signer.status = "Signed"
    signer.signature_method = signature_method
    signer.signature_data = signature_data
    signer.signed_at = datetime.now(timezone.utc)
    _event(db, sr, "SIGNATURE_SUBMITTED", actor_id=current.id, signer_id=signer.id, request=request, checksum=sr.original_checksum,
           metadata={"method": signature_method})
    # Complete if all signed
    all_signers = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id).all()
    if all_signers and all(s.status == "Signed" for s in all_signers):
        sr.status = "Completed"
        sr.signed_at = datetime.now(timezone.utc)
        sr.signed_checksum = sr.original_checksum  # placeholder: signed PDF generation pending
        sr.certificate_checksum = _sha256_text(f"{sr.id}:{sr.original_checksum}:{sr.signed_at.isoformat() if sr.signed_at else ''}")
        _event(db, sr, "REQUEST_COMPLETED", actor_id=current.id, request=request, checksum=sr.signed_checksum,
               metadata={"certificate_checksum": sr.certificate_checksum})
    db.commit()
    return {"id": sr.id, "status": sr.status, "signed_at": signer.signed_at}


@router.post("/{request_id}/decline")
def decline_request(request_id: UUID, reason: str = Query(..., min_length=3), request: Request = None, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    sr = _get_request(db, request_id, current)
    _refresh_expiry(db, sr)
    if sr.status in {"Completed", "Voided", "Expired"}:
        raise HTTPException(status_code=409, detail=f"Cannot decline request in status {sr.status}")
    signer = db.query(SignatureSigner).filter(SignatureSigner.request_id == sr.id, SignatureSigner.email == current.email).first()
    if not signer and not (current.email and sr.signer_email.lower() == current.email.lower()):
        raise HTTPException(status_code=403, detail="Not authorized to decline this request")
    if signer:
        signer.status = "Declined"
        signer.declined_at = datetime.now(timezone.utc)
        signer.decline_reason = reason
    sr.status = "Declined"
    sr.void_reason = reason
    _event(db, sr, "SIGNATURE_DECLINED", actor_id=current.id, signer_id=signer.id if signer else None, request=request,
           metadata={"reason": reason})
    db.commit()
    return {"id": sr.id, "status": sr.status}


@router.post("/{request_id}/void")
def void_request(request_id: UUID, reason: str = Query(..., min_length=3), request: Request = None, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("signatures.manage"))):
    sr = _get_request(db, request_id, current)
    institution_scope(sr.institution_id, current)
    if sr.status == "Completed":
        raise HTTPException(status_code=409, detail="Completed request cannot be voided")
    if sr.status == "Voided":
        return {"id": sr.id, "status": sr.status}
    sr.status = "Voided"
    sr.void_reason = reason
    _event(db, sr, "REQUEST_VOIDED", actor_id=current.id, request=request, checksum=sr.original_checksum, metadata={"reason": reason})
    write_audit(db, current, "SIGNATURE_REQUEST_VOIDED", request, "signature_request", sr.id, details={"reason": reason})
    db.commit()
    return {"id": sr.id, "status": sr.status}


@router.get("/{request_id}/events")
def list_signature_events(request_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    sr = _get_request(db, request_id, current)
    if not current.is_superadmin and not current.is_staff:
        # client can only see own request
        if not (current.email and sr.signer_email.lower() == current.email.lower()):
            raise HTTPException(status_code=403, detail="Not authorized")
    events = db.query(SignatureEvent).filter(SignatureEvent.request_id == sr.id).order_by(SignatureEvent.created_at.asc()).all()
    return events
