"""Electronic signature workflow (requests, OTP verification hook, sign/decline, audit)."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_approved_institution, require_permission, write_audit
from app.models.entities import Document, SignatureRequest

router = APIRouter(prefix="/signatures", tags=["Signatures"])


@router.get("")
def list_signature_requests(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    query = db.query(SignatureRequest)
    if current.is_superadmin:
        pass
    elif current.is_staff:
        query = query.filter(SignatureRequest.institution_id.in_(current.institution_ids))
    else:
        # Clients see requests addressed to their email.
        query = query.filter(SignatureRequest.signer_email == current.email)
    return query.order_by(SignatureRequest.created_at.desc()).limit(200).all()


@router.post("", status_code=201)
def create_signature_request(
    document_id: UUID,
    signer_email: str,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("signatures.manage")),
):
    require_approved_institution(db, current)
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    institution_scope(document.institution_id, current)
    sr = SignatureRequest(
        document_id=document.id,
        institution_id=document.institution_id,
        signer_email=signer_email.lower().strip(),
        status="Pending",
    )
    db.add(sr)
    write_audit(db, current, "SIGNATURE_REQUEST_CREATED", request, "signature_request", sr.id,
                details={"signer_email": sr.signer_email, "document_id": str(document.id)})
    db.commit()
    db.refresh(sr)
    return sr


@router.post("/{request_id}/sign")
def sign_request(
    request_id: UUID,
    signature_data: str,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    sr = db.query(SignatureRequest).filter(SignatureRequest.id == request_id).first()
    if not sr:
        raise HTTPException(status_code=404, detail="Signature request not found")
    # Only the addressed signer (or staff admin for the institution) can sign.
    if not current.is_superadmin and current.email.lower() != sr.signer_email.lower():
        if not (current.is_staff and sr.institution_id in current.institution_ids):
            raise HTTPException(status_code=403, detail="Not authorized to sign this request")
    if sr.status not in {"Pending", "Sent"}:
        raise HTTPException(status_code=400, detail=f"Cannot sign request in status {sr.status}")
    sr.status = "Signed"
    sr.signature_data = signature_data
    sr.signed_at = datetime.now(timezone.utc)
    write_audit(db, current, "SIGNATURE_SIGNED", request, "signature_request", sr.id)
    db.commit()
    return {"id": sr.id, "status": sr.status, "signed_at": sr.signed_at}


@router.post("/{request_id}/decline")
def decline_request(
    request_id: UUID,
    reason: str,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    sr = db.query(SignatureRequest).filter(SignatureRequest.id == request_id).first()
    if not sr:
        raise HTTPException(status_code=404, detail="Signature request not found")
    if not current.is_superadmin and current.email.lower() != sr.signer_email.lower():
        raise HTTPException(status_code=403, detail="Not authorized to decline this request")
    sr.status = "Declined"
    sr.signature_data = f"DECLINED: {reason}"
    write_audit(db, current, "SIGNATURE_DECLINED", request, "signature_request", sr.id,
                details={"reason": reason})
    db.commit()
    return {"id": sr.id, "status": sr.status}
