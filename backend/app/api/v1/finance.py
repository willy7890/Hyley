"""Invoices, payments, append-only ledger and subscription management."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_approved_institution, require_permission, write_audit
from app.models.entities import (
    Case, Client, FinancialTransaction, InstitutionSubscription, Invoice,
    Payment, SubscriptionPlan,
)
from app.schemas import InvoiceCreate, InvoiceOut, Page, PaymentVerify, SubscriptionPlanOut

router = APIRouter(prefix="/finance", tags=["Finance"])
subscriptions_router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


def _refresh_invoice_expiry(invoice: Invoice) -> None:
    # SRS 5.3 A4: unpaid invoice expires after one month (due_at or issued_at+30 days).
    if invoice.status in {"Paid", "Voided", "Expired"}:
        return
    now = datetime.now(timezone.utc)
    due = invoice.due_at
    if due is None and invoice.issued_at:
        from datetime import timedelta
        due = invoice.issued_at + timedelta(days=30)
    if due is not None and due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)
    if due is not None and now > due:
        invoice.status = "Expired"


@router.get("/invoices", response_model=Page[InvoiceOut])
def list_invoices(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    status_filter: str | None = Query(None, alias="status"),
    search: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("invoices.view")),
):
    query = db.query(Invoice)
    if not current.is_superadmin:
        query = query.filter(Invoice.institution_id.in_(current.institution_ids))
    if current.is_client:
        query = query.filter(Invoice.client_id == current.client_id)
    if status_filter:
        query = query.filter(Invoice.status == status_filter)
    if search:
        like = f"%{search}%"
        query = query.filter((Invoice.number.ilike(like)) | (Invoice.description.ilike(like)))
    items_for_expiry = query.order_by(Invoice.issued_at.desc()).limit(500).all()
    changed = False
    for inv in items_for_expiry:
        before = inv.status
        _refresh_invoice_expiry(inv)
        if inv.status != before:
            changed = True
    if changed:
        db.commit()
    total = query.count()
    items = query.order_by(Invoice.issued_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=items, total=total, page=page, size=size)


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
def create_invoice(
    payload: InvoiceCreate,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("invoices.manage")),
):
    require_approved_institution(db, current)
    institution_id = current.institution_ids[0] if not current.is_superadmin else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    if payload.case_id:
        case = db.query(Case).filter(Case.id == payload.case_id).first()
        if not case or case.institution_id != institution_id:
            raise HTTPException(status_code=403, detail="Case belongs to another institution")
    count = db.query(Invoice).filter(Invoice.institution_id == institution_id).count() + 1
    invoice = Invoice(
        institution_id=institution_id,
        client_id=payload.client_id,
        case_id=payload.case_id,
        number=f"INV-{datetime.now(timezone.utc).year}-{count:05d}",
        amount=payload.amount,
        currency=payload.currency,
        description=payload.description,
        due_at=payload.due_at,
    )
    db.add(invoice)
    if payload.case_id:
        case = db.query(Case).filter(Case.id == payload.case_id).first()
        if case and case.status == "Registered":
            case.status = "Invoiced"
    write_audit(db, current, "INVOICE_CREATED", request, "invoice", invoice.id)
    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/invoices/{invoice_id}/payments", status_code=201)
def record_payment(
    invoice_id: UUID,
    payload: PaymentVerify,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("payments.verify")),
):
    require_approved_institution(db, current)
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    institution_scope(invoice.institution_id, current)
    _refresh_invoice_expiry(invoice)
    if invoice.status == "Expired":
        db.commit()
        raise HTTPException(status_code=409, detail="Invoice is expired; payment reference is invalid")
    if invoice.status == "Voided":
        raise HTTPException(status_code=409, detail="Invoice is voided and cannot be paid")
    if invoice.status == "Paid":
        raise HTTPException(status_code=409, detail="Invoice is already paid")
    if db.query(Payment).filter(Payment.transaction_id == payload.transaction_id).first():
        raise HTTPException(status_code=409, detail="Duplicate transaction (idempotency)")
    payment = Payment(
        invoice_id=invoice.id,
        amount=invoice.amount,
        status="Completed",
        method=payload.method,
        transaction_id=payload.transaction_id,
        verified_by=current.id,
        verified_at=datetime.now(timezone.utc),
    )
    db.add(payment)
    invoice.status = "Paid"
    invoice.paid_at = datetime.now(timezone.utc)
    # Auto-log case after verified payment (SRS 5 C4) - idempotent.
    if invoice.case_id:
        case = db.query(Case).filter(Case.id == invoice.case_id).first()
        if case and case.status in {"Registered", "Invoiced", "Paid (Awaiting Logging)", "Open"}:
            case.status = "Open"
    # Append-only ledger entry — client funds, never mixed with platform revenue.
    db.add(FinancialTransaction(
        institution_id=invoice.institution_id,
        kind="institution_funds",
        direction="credit",
        amount=invoice.amount,
        reference_type="payment",
        reference_id=payment.id,
        description=f"Payment for invoice {invoice.number}",
    ))
    write_audit(db, current, "PAYMENT_VERIFIED", request, "payment", payment.id)
    db.commit()
    return {"payment_id": payment.id, "status": payment.status, "case_status": "Open" if invoice.case_id else None}


@router.post("/invoices/{invoice_id}/void", status_code=200)
def void_invoice(
    invoice_id: UUID,
    reason: str = Query(..., min_length=3, max_length=500),
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("invoices.manage")),
):
    require_approved_institution(db, current)
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    institution_scope(invoice.institution_id, current)
    _refresh_invoice_expiry(invoice)
    if invoice.status == "Paid":
        raise HTTPException(status_code=409, detail="Paid invoice cannot be voided; use refund/reversal process")
    if invoice.status == "Voided":
        return {"id": invoice.id, "status": invoice.status}
    old_status = invoice.status
    invoice.status = "Voided"
    invoice.description = (invoice.description or "") + f"\n[VOIDED] {reason}"
    write_audit(db, current, "INVOICE_VOIDED", request, "invoice", invoice.id, details={"reason": reason, "from": old_status})
    db.commit()
    return {"id": invoice.id, "status": invoice.status}


@router.post("/invoices/{invoice_id}/reissue", status_code=200)
def reissue_invoice(
    invoice_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("invoices.manage")),
):
    require_approved_institution(db, current)
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    institution_scope(invoice.institution_id, current)
    _refresh_invoice_expiry(invoice)
    if invoice.status == "Paid":
        raise HTTPException(status_code=409, detail="Paid invoice cannot be reissued")
    if invoice.status not in {"Expired", "Voided"}:
        raise HTTPException(status_code=409, detail="Only expired or voided invoices can be reissued")
    old_number = invoice.number
    count = db.query(Invoice).filter(Invoice.institution_id == invoice.institution_id).count() + 1
    invoice.number = f"INV-{datetime.now(timezone.utc).year}-{count:05d}"
    invoice.status = "Pending"
    from datetime import timedelta
    invoice.issued_at = datetime.now(timezone.utc)
    invoice.due_at = datetime.now(timezone.utc) + timedelta(days=30)
    invoice.paid_at = None
    write_audit(db, current, "INVOICE_REISSUED", request, "invoice", invoice.id,
                details={"old_reference": old_number, "new_reference": invoice.number})
    db.commit()
    db.refresh(invoice)
    return {"id": invoice.id, "status": invoice.status, "number": invoice.number, "old_reference": old_number}


@router.get("/ledger", response_model=list)
def list_ledger(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("finance.view")),
):
    query = db.query(FinancialTransaction)
    if not current.is_superadmin:
        query = query.filter(FinancialTransaction.institution_id.in_(current.institution_ids))
    return query.order_by(FinancialTransaction.created_at.desc()).limit(200).all()


@router.post("/ledger/{transaction_id}/reverse", status_code=201)
def reverse_ledger_entry(
    transaction_id: UUID,
    reason: str = Query(..., min_length=3, max_length=500),
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("finance.view")),
):
    """Create a reversal/adjustment entry. Ledger is append-only (SRS 2.3B)."""
    original = db.query(FinancialTransaction).filter(FinancialTransaction.id == transaction_id).first()
    if not original:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if original.institution_id and not current.is_superadmin:
        institution_scope(original.institution_id, current)
    existing_reversal = db.query(FinancialTransaction).filter(
        FinancialTransaction.reference_type == "reversal",
        FinancialTransaction.reference_id == original.id,
    ).first()
    if existing_reversal:
        raise HTTPException(status_code=409, detail="Transaction already reversed")
    reversal = FinancialTransaction(
        institution_id=original.institution_id,
        kind="reversal",
        direction="debit" if original.direction == "credit" else "credit",
        amount=original.amount,
        reference_type="reversal",
        reference_id=original.id,
        description=f"Reversal: {reason}",
    )
    db.add(reversal)
    write_audit(db, current, "FINANCIAL_REVERSAL_CREATED", request, "financial_transaction", original.id,
                details={"reason": reason, "reversal_of": str(original.id)})
    db.commit()
    db.refresh(reversal)
    return {"id": reversal.id, "reversal_of": original.id, "amount": str(reversal.amount), "kind": reversal.kind}


# --------------------------------------------------------------------------- #
# Subscriptions — backend-enforced plan limits
# --------------------------------------------------------------------------- #

DEFAULT_LIMITS = {
    "FREE": {"storage_gb": 1, "legal_officers": 1, "clients": 10, "signatures_per_month": 5},
    "COMPACT": {"storage_gb": 10, "legal_officers": 5, "clients": 100, "signatures_per_month": 50},
    "ULTIMATE": {"storage_gb": 100, "legal_officers": 25, "clients": 1000, "signatures_per_month": 500},
    "ENTERPRISE": {"storage_gb": 1000, "legal_officers": -1, "clients": -1, "signatures_per_month": -1},
}


def enforce_limit(db: Session, institution_id: UUID, limit_name: str, current_value: int) -> None:
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
    ).first()
    code = subscription.plan.code if subscription else "FREE"
    limits = (subscription.custom_limits or {}) if subscription else {}
    maximum = limits.get(limit_name, DEFAULT_LIMITS.get(code, {}).get(limit_name, 0))
    if maximum >= 0 and current_value >= maximum:
        raise HTTPException(status_code=400, detail=f"Plan limit exceeded: {limit_name} ({current_value}/{maximum})")

SIGNATURE_PLAN_CODES = {"COMPACT", "ULTIMATE", "ENTERPRISE"}

def enforce_feature(db: Session, institution_id: UUID, feature: str) -> None:
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
    ).first()
    code = subscription.plan.code if subscription and subscription.plan else "FREE"
    features = {}
    if subscription and subscription.plan and isinstance(subscription.plan.features, dict):
        features = subscription.plan.features
    # Explicit fallback for known SRS rule (5.7/3.18): signatures not on Free.
    if feature == "signatures":
        allowed = bool(features.get("signatures")) or code in SIGNATURE_PLAN_CODES
        if not allowed:
            raise HTTPException(status_code=403, detail="Electronic signatures are not available on the current subscription plan")
        return
    if features and features.get(feature) is False:
        raise HTTPException(status_code=403, detail=f"Feature not available on current plan: {feature}")



@subscriptions_router.get("/plans", response_model=list[SubscriptionPlanOut])
def list_plans(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    return db.query(SubscriptionPlan).filter(SubscriptionPlan.is_active.is_(True)).all()


@subscriptions_router.get("/mine")
def my_subscription(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.institution_ids:
        raise HTTPException(status_code=403, detail="No institution context")
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == current.institution_ids[0]
    ).first()
    if not subscription:
        return {"plan": "FREE", "limits": DEFAULT_LIMITS["FREE"], "status": "Active"}
    return {
        "plan": subscription.plan.code,
        "status": subscription.status,
        "limits": subscription.custom_limits or subscription.plan.limits,
        "current_period_end": subscription.current_period_end,
    }


@subscriptions_router.post("/mine/upgrade")
def change_plan(
    plan_code: str,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("subscriptions.manage")),
):
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == plan_code).first()
    if not plan or not plan.is_active:
        raise HTTPException(status_code=404, detail="Plan not found")
    institution_id = current.institution_ids[0] if not current.is_superadmin else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
    ).first()
    now = datetime.now(timezone.utc)
    if subscription:
        subscription.plan_id = plan.id
        subscription.status = "Active"
        subscription.current_period_start = now
        subscription.current_period_end = now.replace(year=now.year + 1)
    else:
        db.add(InstitutionSubscription(
            institution_id=institution_id,
            plan_id=plan.id,
            status="Active",
            current_period_start=now,
            current_period_end=now.replace(year=now.year + 1),
        ))
    write_audit(db, current, "SUBSCRIPTION_CHANGED", request, "institution_subscription",
                details={"plan": plan_code})
    db.commit()
    return {"plan": plan_code, "status": "Active"}
