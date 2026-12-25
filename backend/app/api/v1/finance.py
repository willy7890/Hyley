"""Invoices, payments, append-only ledger and subscription management."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_approved_institution, require_permission, require_system_permission, write_audit
from sqlalchemy import func

from app.models.entities import (
    Case, Client, DisbursementRequest, Document, FinancialTransaction, Institution, InstitutionSubscription, Invoice,
    Notification, Payment, Refund, Role, Staff, SubscriptionPayment, SubscriptionPlan, SupportMessage, SupportTicket, User,
)
from app.schemas import InvoiceCreate, InvoiceOut, Page, PaymentVerify, SubscriptionPlanOut

router = APIRouter(prefix="/finance", tags=["Finance"])
subscriptions_router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


def _refresh_invoice_expiry(invoice: Invoice) -> None:
    # SRS 5.3 A4: unpaid invoice expires after one month (due_at or issued_at+30 days).
    if invoice.status in {"Paid", "Voided", "Expired", "Reissued"}:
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
    enforce_feature(db, institution_id, "invoices")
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
    if invoice.status == "Reissued":
        raise HTTPException(status_code=409, detail="Invoice has been reissued; use the new payment reference")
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
    enforce_feature(db, invoice.institution_id, "invoice_reissue")
    _refresh_invoice_expiry(invoice)
    if invoice.status == "Paid":
        raise HTTPException(status_code=409, detail="Paid invoice cannot be reissued")
    if invoice.status not in {"Expired", "Voided"}:
        raise HTTPException(status_code=409, detail="Only expired or voided invoices can be reissued")
    old_number = invoice.number
    count = db.query(Invoice).filter(Invoice.institution_id == invoice.institution_id).count() + 1
    new_number = f"INV-{datetime.now(timezone.utc).year}-{count:05d}"
    from datetime import timedelta
    # Preserve original invoice history (SRS 5.3/10.3.3). Mark original as Reissued and create a new invoice.
    invoice.status = "Reissued"
    new_invoice = Invoice(
        institution_id=invoice.institution_id,
        client_id=invoice.client_id,
        case_id=invoice.case_id,
        number=new_number,
        amount=invoice.amount,
        currency=invoice.currency,
        status="Pending",
        description=(invoice.description or "") + f"\n[REISSUED_FROM {old_number}]",
        issued_at=datetime.now(timezone.utc),
        due_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add(new_invoice)
    db.flush()
    write_audit(db, current, "INVOICE_REISSUED", request, "invoice", invoice.id,
                details={"old_invoice_id": str(invoice.id), "old_reference": old_number, "new_invoice_id": str(new_invoice.id), "new_reference": new_number})
    db.commit()
    db.refresh(new_invoice)
    return {"id": new_invoice.id, "status": new_invoice.status, "number": new_invoice.number, "old_reference": old_number, "reissued_from_invoice_id": invoice.id}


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
# Subscriptions — backend-enforced plan limits (SRS 9 supplied values)
# --------------------------------------------------------------------------- #

DEFAULT_LIMITS = {
    # SRS 9: Free 0 TZS/mo, 1 legal official, 1 registered client
    "FREE": {"storage_mb": 0, "legal_officers": 1, "clients": 1, "signatures_per_month": 5},
    # SRS 9: Compact 200,000 TZS/mo, 10 legal officials, 100 clients, 100 MB storage
    "COMPACT": {"storage_mb": 100, "legal_officers": 10, "clients": 100, "signatures_per_month": 50},
    # SRS 9: Ultimate 350,000 TZS/mo, 50 legal officials, 500 clients, 1 GB storage
    "ULTIMATE": {"storage_mb": 1024, "legal_officers": 50, "clients": 500, "signatures_per_month": 500},
    # SRS 9: Enterprise custom pricing, unlimited legal officials, custom registered clients/storage
    "ENTERPRISE": {"storage_mb": None, "legal_officers": -1, "clients": None, "signatures_per_month": -1},
}


def enforce_limit(db: Session, institution_id: UUID, limit_name: str, current_value: int) -> None:
    enforce_subscription_writable(db, institution_id)
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id,
        InstitutionSubscription.status.notin_(["Pending", "Cancelled"]),
    ).order_by(InstitutionSubscription.is_current.desc(), InstitutionSubscription.created_at.desc()).first()
    code = subscription.plan.code if subscription and subscription.plan else "FREE"
    limits = (subscription.custom_limits or {}) if subscription else {}
    aliases = {"clients": ["clients", "registered_clients"], "legal_officers": ["legal_officers", "legal_officials"]}
    keys = aliases.get(limit_name, [limit_name])
    maximum = None
    found = False
    for k in keys:
        if k in limits:
            maximum = limits.get(k)
            found = True
            break
    if not found:
        plan_limits = DEFAULT_LIMITS.get(code, DEFAULT_LIMITS["FREE"])
        for k in keys:
            if k in plan_limits:
                maximum = plan_limits.get(k)
                found = True
                break
    if not found:
        maximum = 0
    if maximum is None:
        # Custom limit must be configured (e.g., Enterprise registered clients) - do not invent.
        raise HTTPException(status_code=400, detail=f"Plan limit requires configuration: {limit_name}")
    if maximum < 0:
        return  # unlimited
    if current_value >= maximum:
        raise HTTPException(status_code=400, detail=f"Plan limit exceeded: {limit_name} ({current_value}/{maximum})")

SIGNATURE_PLAN_CODES = {"COMPACT", "ULTIMATE", "ENTERPRISE"}

PLAN_FEATURE_MATRIX = {
    # SRS 9 complete matrix
    "FREE":     {"meetings": False, "invoices": False, "invoice_reissue": False, "chat": False, "chat_internal": False, "chat_external": False, "law_search": False, "signatures": False, "eoffice": False},
    "COMPACT":  {"meetings": True,  "invoices": True,  "invoice_reissue": False, "chat": True,  "chat_internal": True,  "chat_external": False, "law_search": True,  "signatures": True,  "eoffice": True},
    "ULTIMATE": {"meetings": True,  "invoices": True,  "invoice_reissue": True,  "chat": True,  "chat_internal": True,  "chat_external": True,  "law_search": True,  "signatures": True,  "eoffice": True},
    "ENTERPRISE":{"meetings": True, "invoices": True,  "invoice_reissue": True,  "chat": True,  "chat_internal": True,  "chat_external": True,  "law_search": True,  "signatures": True,  "eoffice": True},
}

# SRS 9 eOffice Libraries storage: Free None, Compact 100MB, Ultimate 1GB, Enterprise custom
STORAGE_LIMIT_BYTES = {
    "FREE": 0,
    "COMPACT": 100 * 1024 * 1024,
    "ULTIMATE": 1024 * 1024 * 1024,
    "ENTERPRISE": None,  # custom
}


def get_subscription_state(db: Session, institution_id: UUID) -> dict:
    # Pending (unpaid) and cancelled purchases must never take effect.
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id,
        InstitutionSubscription.status.notin_(["Pending", "Cancelled"]),
    ).order_by(InstitutionSubscription.is_current.desc(), InstitutionSubscription.created_at.desc()).first()
    now = datetime.now(timezone.utc)
    if not subscription:
        return {"code": "FREE", "status": "Active", "mode": "active", "grace_days_remaining": None, "subscription": None}
    code = subscription.plan.code if subscription.plan else "FREE"
    end = subscription.current_period_end
    if end and end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    mode = "active"
    grace_days_remaining = None
    if end and now > end:
        from datetime import timedelta as _td
        grace_end = end + _td(days=10)
        if now <= grace_end:
            mode = "grace"
            grace_days_remaining = max(0, (grace_end.date() - now.date()).days)
        else:
            mode = "read_only"
            grace_days_remaining = 0
    return {"code": code, "status": subscription.status, "mode": mode, "grace_days_remaining": grace_days_remaining, "subscription": subscription}


def enforce_subscription_writable(db: Session, institution_id: UUID) -> dict:
    state = get_subscription_state(db, institution_id)
    if state["mode"] == "read_only":
        raise HTTPException(status_code=403, detail={"code": "SUBSCRIPTION_READ_ONLY", "message": "Subscription grace period has ended. Account is read-only until renewal.", "upgrade_required": True})
    return state


def enforce_feature(db: Session, institution_id: UUID, feature: str, *, allow_read_only: bool = False) -> None:
    state = get_subscription_state(db, institution_id)
    if not allow_read_only:
        enforce_subscription_writable(db, institution_id)
    code = state["code"]
    features = {}
    sub = state["subscription"]
    if sub and sub.plan and isinstance(sub.plan.features, dict):
        features = sub.plan.features
    matrix = PLAN_FEATURE_MATRIX.get(code, PLAN_FEATURE_MATRIX["FREE"])
    # explicit feature flags in DB can override to False, but must not grant beyond SRS matrix when matrix denies
    matrix_allows = matrix.get(feature)
    if matrix_allows is None:
        # fallback for legacy feature names
        if feature == "eoffice":
            matrix_allows = matrix.get("eoffice", False)
        else:
            matrix_allows = bool(features.get(feature, False))
    allowed = bool(matrix_allows)
    # DB feature flag can only further restrict, not grant a plan-disallowed feature
    if feature in features and features.get(feature) is False:
        allowed = False
    # signature explicit fallback for configured plans
    if feature == "signatures":
        allowed = bool(matrix.get("signatures", False))
        if feature in features and features.get(feature) is False:
            allowed = False
    if not allowed:
        raise HTTPException(status_code=403, detail={"code": "FEATURE_NOT_AVAILABLE", "feature": feature, "plan": code, "message": f"Feature not available on current plan: {feature}", "upgrade_required": True})


def enforce_chat_mode(db: Session, institution_id: UUID, *, is_external: bool) -> None:
    # SRS 9: Free no chat; Compact internal only; Ultimate internal+external; Enterprise full
    enforce_feature(db, institution_id, "chat")
    if is_external:
        enforce_feature(db, institution_id, "chat_external")


def enforce_eoffice_storage(db: Session, institution_id: UUID, additional_bytes: int) -> None:
    enforce_feature(db, institution_id, "eoffice")
    state = get_subscription_state(db, institution_id)
    code = state["code"]
    sub = state["subscription"]
    limit = None
    if sub and sub.custom_limits and "eoffice_storage_bytes" in (sub.custom_limits or {}):
        limit = sub.custom_limits.get("eoffice_storage_bytes")
    elif sub and sub.custom_limits and "eoffice_storage_mb" in (sub.custom_limits or {}):
        mb = sub.custom_limits.get("eoffice_storage_mb")
        limit = None if mb is None else int(mb) * 1024 * 1024
    else:
        limit = STORAGE_LIMIT_BYTES.get(code, 0)
    if limit is None:
        raise HTTPException(status_code=400, detail={"code": "PLAN_LIMIT_CONFIGURATION_REQUIRED", "limit": "eoffice_storage_bytes", "message": "Custom eOffice storage limit must be configured."})
    if limit < 0:
        return
    used = db.query(func.coalesce(func.sum(Document.size_bytes), 0)).filter(Document.institution_id == institution_id, Document.category.in_(["library", "eoffice", "record"])).scalar() or 0
    if int(used) + int(additional_bytes) > int(limit):
        raise HTTPException(status_code=403, detail={"code": "PLAN_LIMIT_EXCEEDED", "limit": "eoffice_storage_bytes", "used": int(used), "requested": int(additional_bytes), "maximum": int(limit), "message": "eOffice Libraries storage limit reached.", "upgrade_required": True})



@subscriptions_router.get("/plans")
def list_plans(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    plans = db.query(SubscriptionPlan).filter(SubscriptionPlan.is_active.is_(True)).all()
    out = []
    for p in plans:
        limits = dict(p.limits or {})
        limits.pop("storage_gb", None)  # superseded by storage_mb (official spec)
        defaults = DEFAULT_LIMITS.get(p.code, {})
        for key in ("legal_officers", "clients", "signatures_per_month"):
            limits.setdefault(key, defaults.get(key))
        storage_bytes = STORAGE_LIMIT_BYTES.get(p.code)
        limits["storage_mb"] = (storage_bytes // (1024 * 1024)) if storage_bytes is not None else None
        custom = p.code == "ENTERPRISE" or p.price_monthly is None or float(p.price_monthly) < 0
        out.append({
            "id": p.id, "code": p.code, "name": p.name, "description": p.description,
            "price_monthly": None if custom else int(float(p.price_monthly)),
            "price_monthly_custom": custom,
            "currency": getattr(p, "currency", None) or "TZS",
            "billing_period": "monthly",
            "features": p.features or {},
            "limits": limits,
            "is_active": p.is_active,
        })
    return out


@subscriptions_router.post("/plans", status_code=201)
def create_plan(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("subscriptions.manage"))):
    code = (payload.get("code") or "").strip().upper()
    if code not in {"FREE","COMPACT","ULTIMATE","ENTERPRISE"} and not code:
        raise HTTPException(status_code=422, detail="code is required")
    if db.query(SubscriptionPlan).filter(SubscriptionPlan.code == code).first():
        raise HTTPException(status_code=409, detail="Plan code already exists")
    price = payload.get("price_monthly")
    if code == "ENTERPRISE" and (price is None or price == "custom"):
        price = -1
    plan = SubscriptionPlan(
        code=code,
        name=payload.get("name") or code.title(),
        description=payload.get("description"),
        price_monthly=price if price is not None else 0,
        currency="TZS",
        features=payload.get("features") or {},
        limits=payload.get("limits") or {},
        is_active=bool(payload.get("is_active", True)),
    )
    db.add(plan)
    write_audit(db, current, "SUBSCRIPTION_PLAN_CREATED", request, "subscription_plan", details={"code": code, "price_monthly": price, "limits": plan.limits})
    db.commit()
    db.refresh(plan)
    return {"id": plan.id, "code": plan.code}


@subscriptions_router.patch("/plans/{code}")
def update_plan(code: str, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("subscriptions.manage"))):
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == code.upper()).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    before = {"price_monthly": float(plan.price_monthly) if plan.price_monthly is not None else None, "limits": plan.limits, "features": plan.features, "is_active": plan.is_active}
    if "name" in payload: plan.name = payload["name"]
    if "description" in payload: plan.description = payload["description"]
    if "price_monthly" in payload:
        pm = payload["price_monthly"]
        plan.price_monthly = -1 if (plan.code == "ENTERPRISE" and (pm is None or pm == "custom")) else pm
    if "features" in payload and isinstance(payload["features"], dict): plan.features = payload["features"]
    if "limits" in payload and isinstance(payload["limits"], dict): plan.limits = payload["limits"]
    if "is_active" in payload: plan.is_active = bool(payload["is_active"])
    write_audit(db, current, "SUBSCRIPTION_PLAN_UPDATED", request, "subscription_plan", plan.id,
                details={"before": before, "after": {"price_monthly": float(plan.price_monthly) if plan.price_monthly is not None else None, "limits": plan.limits, "features": plan.features, "is_active": plan.is_active}})
    db.commit()
    return {"id": plan.id, "code": plan.code, "status": "updated"}


# --------------------------------------------------------------------------- #
# Subscription lifecycle: prepaid monthly billing in TZS.
# Paid plans activate ONLY after payment verification (system-admin manual
# review, or provider webhook when SUBSCRIPTION_PAYMENT_WEBHOOK_SECRET is
# configured). The frontend reporting success never activates anything.
# --------------------------------------------------------------------------- #

GRACE_DAYS = 10


def _add_month(dt: datetime) -> datetime:
    from dateutil.relativedelta import relativedelta
    return dt + relativedelta(months=1)


def _current_subscription(db: Session, institution_id: UUID) -> InstitutionSubscription | None:
    return db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id,
        InstitutionSubscription.is_current.is_(True),
    ).order_by(InstitutionSubscription.created_at.desc()).first()


def _latest_subscription(db: Session, institution_id: UUID) -> InstitutionSubscription | None:
    return db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
    ).order_by(InstitutionSubscription.is_current.desc(), InstitutionSubscription.created_at.desc()).first()


def _plan_price_tzs(plan: SubscriptionPlan) -> int | None:
    """Integer TZS amount, or None for custom-priced Enterprise."""
    if plan.code == "ENTERPRISE" or plan.price_monthly is None or float(plan.price_monthly) < 0:
        return None
    return int(float(plan.price_monthly))


def _activate_subscription(db: Session, institution_id: UUID, plan: SubscriptionPlan, *, renewal: bool = False, custom_limits: dict | None = None) -> InstitutionSubscription:
    now = datetime.now(timezone.utc)
    current = _current_subscription(db, institution_id)
    start = now
    if renewal and current and current.current_period_end:
        current_end = current.current_period_end
        if current_end.tzinfo is None:
            current_end = current_end.replace(tzinfo=timezone.utc)
        if current_end > now:
            start = current_end  # renewal extends, never truncates paid time
    if current:
        current.is_current = False
        if current.status == "Active":
            current.status = "Superseded"
    sub = InstitutionSubscription(
        institution_id=institution_id, plan_id=plan.id, status="Active", is_current=True,
        custom_limits=custom_limits,
        current_period_start=start, current_period_end=_add_month(start),
    )
    db.add(sub)
    db.flush()
    return sub


def _usage(db: Session, institution_id: UUID, plan_code: str, limits: dict) -> dict:
    legal_used = db.query(Staff).filter(
        Staff.institution_id == institution_id, Staff.is_active == True,  # noqa: E712
    ).count()
    clients_used = db.query(Client).filter(Client.institution_id == institution_id).count()
    storage_used = int(db.query(func.coalesce(func.sum(Document.size_bytes), 0)).filter(
        Document.institution_id == institution_id, Document.category.in_(["library", "eoffice", "record"])
    ).scalar() or 0)
    storage_limit = STORAGE_LIMIT_BYTES.get(plan_code)
    return {
        "legal_officers": {"used": legal_used, "limit": limits.get("legal_officers")},
        "clients": {"used": clients_used, "limit": limits.get("clients")},
        "storage": {"used_bytes": storage_used, "limit_bytes": storage_limit},
    }


def _payment_view(p: SubscriptionPayment, plan_code: str | None = None) -> dict:
    sub = p.subscription
    return {
        "id": p.id,
        "subscription_id": p.subscription_id,
        "plan": plan_code or (sub.plan.code if sub and sub.plan else None),
        "institution_id": sub.institution_id if sub else None,
        "amount": int(float(p.amount)),
        "currency": getattr(p, "currency", None) or "TZS",
        "status": p.status,
        "method": p.method,
        "transaction_id": p.transaction_id,
        "created_at": p.created_at,
    }


def _notify_grace(db: Session, institution_id: UUID, state: dict, current: CurrentUser) -> None:
    """Expiry notifications during grace/read-only, deduped per user per day."""
    if state["mode"] not in {"grace", "read_only"}:
        return
    today = datetime.now(timezone.utc).date()
    title = "Subscription expiry grace period" if state["mode"] == "grace" else "Subscription expired — read-only mode"
    body = (
        f"Your subscription has expired. You have {state.get('grace_days_remaining')} day(s) of grace remaining; "
        "renew to keep full access. Existing records remain viewable."
        if state["mode"] == "grace" else
        "Your subscription grace period has ended and your institution is in read-only mode. "
        "Renew to restore creating and editing records; existing records remain viewable."
    )
    recipients = {current.id}
    admin_users = db.query(Staff.user_id).join(
        Role, Role.id == Staff.role_id
    ).filter(
        Staff.institution_id == institution_id, Staff.is_active == True,  # noqa: E712
        Role.code.in_(["INSTITUTION_ADMIN", "MANAGING_PARTNER"]),
    ).all()
    for (uid,) in admin_users:
        recipients.add(uid)
    for uid in recipients:
        already = db.query(Notification).filter(
            Notification.user_id == uid,
            Notification.institution_id == institution_id,
            Notification.title == title,
        ).order_by(Notification.created_at.desc()).first()
        if already and already.created_at and already.created_at.date() == today:
            continue
        db.add(Notification(user_id=uid, institution_id=institution_id, title=title, body=body, type="in_app"))


@subscriptions_router.get("/mine")
def my_subscription(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.institution_ids:
        raise HTTPException(status_code=403, detail="No institution context")
    institution_id = current.institution_ids[0]
    state = get_subscription_state(db, institution_id)
    _notify_grace(db, institution_id, state, current)
    db.commit()
    subscription = state["subscription"]
    plan_code = state["code"]
    plan = subscription.plan if subscription else db.query(SubscriptionPlan).filter(SubscriptionPlan.code == plan_code).first()
    limits = (subscription.custom_limits or subscription.plan.limits) if subscription else DEFAULT_LIMITS.get(plan_code, {})
    payments = (
        db.query(SubscriptionPayment)
        .join(InstitutionSubscription, InstitutionSubscription.id == SubscriptionPayment.subscription_id)
        .filter(InstitutionSubscription.institution_id == institution_id)
        .order_by(SubscriptionPayment.created_at.desc()).limit(50).all()
    )
    pending = next((p for p in payments if p.status == "Pending"), None)
    now = datetime.now(timezone.utc)
    result = {
        "plan": plan_code,
        "price_monthly": _plan_price_tzs(plan) if plan else (0 if plan_code == "FREE" else None),
        "price_monthly_custom": plan_code == "ENTERPRISE",
        "currency": "TZS",
        "billing_period": "monthly",
        "status": subscription.status if subscription else "Active",
        "mode": state["mode"],
        "grace_days_remaining": state["grace_days_remaining"],
        "grace_period_days": GRACE_DAYS,
        "limits": limits,
        "usage": _usage(db, institution_id, plan_code, limits),
        "payments": [_payment_view(p) for p in payments],
        "pending_payment": _payment_view(pending) if pending else None,
    }
    if subscription:
        end = subscription.current_period_end
        if end is not None and end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        result["current_period_start"] = subscription.current_period_start
        result["current_period_end"] = end
        result["days_remaining"] = int((end - now).total_seconds() // 86400) if end else None
        result["grace_ends_at"] = (end + timedelta(days=GRACE_DAYS)) if end else None
    return result


def _start_subscription_purchase(
    db: Session, institution_id: UUID, plan: SubscriptionPlan, current: CurrentUser, request: Request, *, renewal: bool,
) -> dict:
    """FREE activates immediately (no payment). Paid plans create a Pending
    payment; activation happens only in _verify_pending_payment."""
    if plan.code == "ENTERPRISE":
        raise HTTPException(status_code=400, detail={
            "code": "ENTERPRISE_QUOTATION_REQUIRED",
            "message": "Enterprise uses custom pricing. Request a quotation instead of selecting a fixed price.",
        })
    price = _plan_price_tzs(plan)
    if price is None:
        raise HTTPException(status_code=400, detail={
            "code": "ENTERPRISE_QUOTATION_REQUIRED",
            "message": "Enterprise uses custom pricing. Request a quotation instead of selecting a fixed price.",
        })
    if price == 0:
        sub = _activate_subscription(db, institution_id, plan)
        write_audit(db, current, "SUBSCRIPTION_CHANGED", request, "institution_subscription", sub.id,
                    details={"plan": plan.code, "amount_tzs": 0, "currency": "TZS"})
        db.commit()
        return {"plan": plan.code, "status": "Active", "payment_required": False, "amount": 0, "currency": "TZS"}

    provider = os.getenv("SUBSCRIPTION_PAYMENT_PROVIDER", "manual").strip().lower() or "manual"
    now = datetime.now(timezone.utc)
    pending_sub = InstitutionSubscription(
        institution_id=institution_id, plan_id=plan.id, status="Pending", is_current=False,
        current_period_start=now, current_period_end=_add_month(now),
    )
    db.add(pending_sub)
    db.flush()
    payment = SubscriptionPayment(
        subscription_id=pending_sub.id, amount=price, currency="TZS", status="Pending",
        method=provider, transaction_id=f"sub-{uuid4().hex[:20]}",
    )
    db.add(payment)
    db.flush()
    write_audit(db, current, "SUBSCRIPTION_PAYMENT_INITIATED", request, "subscription_payment", payment.id,
                details={"plan": plan.code, "amount_tzs": price, "currency": "TZS", "renewal": renewal, "provider": provider})
    db.commit()
    return {
        "plan": plan.code, "status": "Pending", "payment_required": True,
        "payment_id": payment.id, "amount": price, "currency": "TZS",
        "billing_period": "monthly", "provider": provider,
        "message": "Payment initiated. Your subscription activates only after the payment is verified.",
    }


def _verify_pending_payment(db: Session, payment: SubscriptionPayment, current: CurrentUser | None, request: Request | None, *, approve: bool, transaction_id: str | None = None, method: str | None = None) -> dict:
    if payment.status != "Pending":
        raise HTTPException(status_code=409, detail=f"Payment is not pending (current status: {payment.status})")
    pending_sub = payment.subscription
    if not pending_sub:
        raise HTTPException(status_code=404, detail="Subscription record not found")
    plan = pending_sub.plan
    if not approve:
        payment.status = "Rejected"
        if transaction_id:
            payment.transaction_id = transaction_id
        pending_sub.status = "Cancelled"
        write_audit(db, current, "SUBSCRIPTION_PAYMENT_REJECTED", request, "subscription_payment", payment.id,
                    details={"plan": plan.code if plan else None, "amount_tzs": int(float(payment.amount)), "currency": "TZS"})
        db.commit()
        return {"id": payment.id, "status": "Rejected", "plan": plan.code if plan else None}
    # Verify amount/currency against the authoritative plan price before activating.
    # Enterprise is custom-priced: the amount was fixed by a system admin when
    # the manual payment was initiated (after quotation), so it is the expected amount.
    expected = _plan_price_tzs(plan) if plan else None
    if expected is None:
        expected = int(float(payment.amount))
    if int(float(payment.amount)) != expected or (getattr(payment, "currency", "TZS") or "TZS") != "TZS":
        raise HTTPException(status_code=422, detail="Payment amount/currency does not match the plan price in TZS")
    if transaction_id:
        clash = db.query(SubscriptionPayment).filter(
            SubscriptionPayment.transaction_id == transaction_id, SubscriptionPayment.id != payment.id,
        ).first()
        if clash:
            raise HTTPException(status_code=409, detail="transaction_id already recorded for another payment")
        payment.transaction_id = transaction_id
    if method:
        payment.method = method
    payment.status = "Paid"
    renewal = False
    current_sub = _current_subscription(db, pending_sub.institution_id)
    if current_sub and plan and current_sub.plan_id == plan.id:
        renewal = True
    pending_sub.status = "Cancelled"  # superseded by the activated row below
    activated = _activate_subscription(db, pending_sub.institution_id, plan, renewal=renewal, custom_limits=pending_sub.custom_limits)
    write_audit(db, current, "SUBSCRIPTION_PAYMENT_VERIFIED", request, "subscription_payment", payment.id,
                details={"plan": plan.code, "amount_tzs": expected, "currency": "TZS", "renewal": renewal,
                         "subscription_id": str(activated.id)})
    db.commit()
    return {"id": payment.id, "status": "Paid", "plan": plan.code, "amount": expected, "currency": "TZS",
            "current_period_start": activated.current_period_start, "current_period_end": activated.current_period_end}


@subscriptions_router.post("/mine/upgrade")
def change_plan(
    plan_code: str,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("subscriptions.manage")),
):
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == plan_code.upper()).first()
    if not plan or not plan.is_active:
        raise HTTPException(status_code=404, detail="Plan not found")
    institution_id = current.institution_ids[0] if current.institution_ids else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    current_sub = _current_subscription(db, institution_id)
    renewal = bool(current_sub and current_sub.plan_id == plan.id)
    return _start_subscription_purchase(db, institution_id, plan, current, request, renewal=renewal)


@subscriptions_router.post("/mine/renew")
def renew_subscription(
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("subscriptions.manage")),
):
    if not current.institution_ids:
        raise HTTPException(status_code=400, detail="No institution context")
    institution_id = current.institution_ids[0]
    current_sub = _current_subscription(db, institution_id)
    if not current_sub or not current_sub.plan or _plan_price_tzs(current_sub.plan) in (None, 0):
        raise HTTPException(status_code=400, detail="The FREE plan does not require renewal; select a paid plan to upgrade.")
    return _start_subscription_purchase(db, institution_id, current_sub.plan, current, request, renewal=True)


@subscriptions_router.post("/mine/enterprise-quote", status_code=201)
def request_enterprise_quote(
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    if not current.institution_ids and not current.is_superadmin:
        raise HTTPException(status_code=403, detail="No institution context")
    institution_id = current.institution_ids[0] if current.institution_ids else None
    institution = db.query(Institution).filter(Institution.id == institution_id).first() if institution_id else None
    message = (payload.get("message") or "").strip()
    contact = (payload.get("contact_email") or current.email or "").strip()
    contact_name = (payload.get("contact_name") or current.full_name or "").strip()
    expected_officials = payload.get("expected_legal_officials")
    expected_clients = payload.get("expected_clients")
    body_lines = [
        "Enterprise quotation request (custom pricing — no fixed price applies).",
        f"Institution: {institution.name if institution else '—'}",
        f"Contact: {contact_name} <{contact}>",
    ]
    if expected_officials not in (None, ""):
        body_lines.append(f"Expected legal officials: {expected_officials}")
    if expected_clients not in (None, ""):
        body_lines.append(f"Expected clients: {expected_clients}")
    if message:
        body_lines.append(f"Requirements: {message[:2000]}")
    ticket = SupportTicket(
        institution_id=institution_id, requester_id=current.id,
        subject="Enterprise quotation request", category="subscription", priority="Medium",
    )
    db.add(ticket)
    db.flush()
    db.add(SupportMessage(ticket_id=ticket.id, sender_id=current.id, content="\n".join(body_lines)))
    write_audit(db, current, "ENTERPRISE_QUOTE_REQUESTED", request, "support_ticket", ticket.id,
                details={"institution_id": str(institution_id) if institution_id else None})
    db.commit()
    db.refresh(ticket)
    return {"id": ticket.id, "status": ticket.status, "message": "Quotation request submitted. Our team will prepare custom Enterprise pricing."}


@subscriptions_router.get("", response_model=list)
def list_institution_subscriptions(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("subscriptions.view")),
):
    """System-admin overview: every institution's current plan, status and usage."""
    rows = []
    for inst in db.query(Institution).all():
        state = get_subscription_state(db, inst.id)
        sub = state["subscription"]
        limits = (sub.custom_limits or sub.plan.limits) if sub else DEFAULT_LIMITS.get(state["code"], {})
        rows.append({
            "institution_id": inst.id, "institution_name": inst.name, "institution_status": inst.status,
            "plan": state["code"], "status": sub.status if sub else "Active", "mode": state["mode"],
            "current_period_start": sub.current_period_start if sub else None,
            "current_period_end": sub.current_period_end if sub else None,
            "grace_days_remaining": state["grace_days_remaining"],
            "usage": _usage(db, inst.id, state["code"], limits),
        })
    return rows


@subscriptions_router.get("/payments")
def list_subscription_payments(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("subscriptions.view")),
):
    payments = (
        db.query(SubscriptionPayment)
        .order_by(SubscriptionPayment.created_at.desc()).limit(200).all()
    )
    return [_payment_view(p) for p in payments]


@subscriptions_router.post("/payments/manual", status_code=201)
def initiate_manual_subscription_payment(
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("subscriptions.manage")),
):
    """System admin initiates a subscription payment after manual review —
    primarily for Enterprise quotations (custom TZS amount and limits).
    Activation still occurs only via the verify endpoint."""
    try:
        institution_id = UUID(str(payload.get("institution_id")))
        amount = int(float(payload.get("amount_tzs")))
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="institution_id and amount_tzs (integer TZS) are required")
    if amount <= 0:
        raise HTTPException(status_code=422, detail="amount_tzs must be positive")
    plan_code = str(payload.get("plan_code") or "ENTERPRISE").upper()
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == plan_code).first()
    if not plan or not plan.is_active:
        raise HTTPException(status_code=404, detail="Plan not found")
    price = _plan_price_tzs(plan)
    if price is not None and price != amount:
        raise HTTPException(status_code=422, detail=f"Amount must match the {plan_code} price of TZS {price}")
    institution = db.query(Institution).filter(Institution.id == institution_id).first()
    if not institution:
        raise HTTPException(status_code=404, detail="Institution not found")
    custom_limits = {}
    for key in ("legal_officers", "clients", "storage_mb"):
        if payload.get(key) is not None:
            custom_limits[key] = payload.get(key)
    now = datetime.now(timezone.utc)
    pending_sub = InstitutionSubscription(
        institution_id=institution_id, plan_id=plan.id, status="Pending", is_current=False,
        custom_limits=custom_limits or None,
        current_period_start=now, current_period_end=_add_month(now),
    )
    db.add(pending_sub)
    db.flush()
    payment = SubscriptionPayment(
        subscription_id=pending_sub.id, amount=amount, currency="TZS", status="Pending",
        method="manual", transaction_id=f"sub-{uuid4().hex[:20]}",
    )
    db.add(payment)
    db.flush()
    write_audit(db, current, "SUBSCRIPTION_PAYMENT_INITIATED", request, "subscription_payment", payment.id,
                details={"plan": plan_code, "amount_tzs": amount, "currency": "TZS", "manual": True, "institution_id": str(institution_id)})
    db.commit()
    return {"id": payment.id, "payment_id": payment.id, "status": "Pending", "plan": plan_code,
            "amount": amount, "currency": "TZS", "institution_id": str(institution_id)}


@subscriptions_router.post("/payments/{payment_id}/verify")
def verify_subscription_payment_manual(
    payment_id: UUID,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_system_permission("subscriptions.manage")),
):
    """Manual verification after reviewing a real bank/gateway payment."""
    payment = db.query(SubscriptionPayment).filter(SubscriptionPayment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    decision = (payload.get("decision") or "").strip().lower()
    if decision not in {"approve", "reject"}:
        raise HTTPException(status_code=422, detail="decision must be approve or reject")
    return _verify_pending_payment(
        db, payment, current, request, approve=(decision == "approve"),
        transaction_id=(payload.get("transaction_id") or None),
        method=(payload.get("method") or None),
    )


@subscriptions_router.post("/payments/webhook/{payment_id}")
def verify_subscription_payment_webhook(
    payment_id: UUID,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
):
    """Provider callback. Requires SUBSCRIPTION_PAYMENT_WEBHOOK_SECRET and a
    matching X-Subscription-Payment-Secret header; amount/currency must match
    the plan price in TZS. No gateway is bundled — configure when selected."""
    secret = os.getenv("SUBSCRIPTION_PAYMENT_WEBHOOK_SECRET", "").strip()
    if not secret:
        raise HTTPException(status_code=503, detail="Payment provider webhook is not configured on this server.")
    if request.headers.get("X-Subscription-Payment-Secret", "") != secret:
        raise HTTPException(status_code=403, detail="Invalid payment webhook credentials")
    payment = db.query(SubscriptionPayment).filter(SubscriptionPayment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    provider_status = str(payload.get("status") or "").strip().lower()
    if provider_status in {"failed", "failed_payment", "cancelled", "canceled"}:
        return _verify_pending_payment(db, payment, None, request, approve=False,
                                       transaction_id=(payload.get("transaction_id") or None))
    if provider_status not in {"success", "paid", "completed", "confirmed"}:
        raise HTTPException(status_code=422, detail="Unsupported payment status in webhook payload")
    if payload.get("currency") not in (None, "TZS"):
        raise HTTPException(status_code=422, detail="Payment currency must be TZS")
    amount = payload.get("amount")
    if amount is not None and int(float(amount)) != int(float(payment.amount)):
        raise HTTPException(status_code=422, detail="Payment amount does not match the subscription amount")
    return _verify_pending_payment(
        db, payment, None, request, approve=True,
        transaction_id=(payload.get("transaction_id") or None),
        method=(payload.get("method") or "webhook"),
    )




# --------------------------------------------------------------------------- #
# Refunds / reversals (SRS 8.2/8.4) - workflow only, no fake gateway execution
# --------------------------------------------------------------------------- #

def _is_working_day(d: datetime) -> bool:
    # Mon-Fri are treated as working days. Public holiday calendar is not configured;
    # dependency documented (do not invent holidays).
    return d.weekday() < 5


def _working_days_elapsed(start: datetime, end: datetime) -> int:
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    if end <= start:
        return 0
    days = 0
    cur = start.date()
    end_date = end.date()
    # count working days after payment day up to request day
    from datetime import timedelta as _td
    cur = cur + _td(days=1)
    while cur <= end_date:
        if cur.weekday() < 5:
            days += 1
        cur += _td(days=1)
    return days


@router.post("/payments/{payment_id}/refund-requests", status_code=201)
def create_refund_request(payment_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    payment = db.query(Payment).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    invoice = db.query(Invoice).filter(Invoice.id == payment.invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    # Only client owner or institution/system staff may request
    if not current.is_superadmin:
        if current.is_staff:
            if invoice.institution_id not in current.institution_ids:
                raise HTTPException(status_code=403, detail="Not authorized")
        elif current.is_client:
            if invoice.client_id != current.client_id:
                raise HTTPException(status_code=403, detail="Not authorized")
        else:
            raise HTTPException(status_code=403, detail="Not authorized")

    reason = (payload.get("reason") or "").strip()
    if not reason:
        raise HTTPException(status_code=422, detail="reason is required")
    existing = db.query(Refund).filter(Refund.payment_id == payment.id, Refund.status.in_(["Pending", "Eligible", "InstitutionApproved", "AuthorizedForReversal"])).first()
    if existing:
        raise HTTPException(status_code=409, detail="An active refund request already exists for this payment")

    paid_at = payment.verified_at or payment.created_at or datetime.now(timezone.utc)
    now = datetime.now(timezone.utc)
    working_days = _working_days_elapsed(paid_at, now)
    within_window = working_days <= 5
    status_value = "Eligible" if within_window else "RejectedWindow"
    refund = Refund(
        payment_id=payment.id,
        amount=payment.amount,
        reason=reason,
        status=status_value,
        requested_by=current.id,
        requested_at=now,
        eligibility_result="within_5_working_days" if within_window else "outside_5_working_days",
    )
    db.add(refund)
    db.flush()
    write_audit(db, current, "REFUND_REQUESTED", request, "refund", refund.id,
                details={"payment_id": str(payment.id), "invoice_id": str(invoice.id), "working_days_elapsed": working_days,
                         "within_window": within_window, "holiday_calendar_configured": False})
    if within_window:
        # Route to institution and system admin (in-app notifications).
        staff_users = db.query(User.id).join(Staff, Staff.user_id == User.id).filter(Staff.institution_id == invoice.institution_id, Staff.is_active == True).all()  # noqa: E712
        for (uid,) in staff_users:
            db.add(Notification(user_id=uid, institution_id=invoice.institution_id, title="Refund request submitted",
                                body=f"A refund request was submitted for invoice {invoice.number}.", type="in_app"))
    db.commit()
    db.refresh(refund)
    return {
        "id": refund.id,
        "status": refund.status,
        "eligibility_result": refund.eligibility_result,
        "working_days_elapsed": working_days,
        "holiday_calendar_configured": False,
        "message": "Request routed for review." if within_window else "Request is outside the 5-working-day window and cannot enter the normal refund process. Handle under Privacy Policy and Customer Policy.",
    }


@router.post("/refunds/{refund_id}/institution-decision")
def refund_institution_decision(refund_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("finance.view"))):
    refund = db.query(Refund).filter(Refund.id == refund_id).first()
    if not refund:
        raise HTTPException(status_code=404, detail="Refund request not found")
    payment = db.query(Payment).filter(Payment.id == refund.payment_id).first()
    invoice = db.query(Invoice).filter(Invoice.id == payment.invoice_id).first() if payment else None
    if not current.is_superadmin and (not invoice or invoice.institution_id not in current.institution_ids):
        raise HTTPException(status_code=403, detail="Not authorized")
    decision = (payload.get("decision") or "").strip().lower()
    if decision not in {"approve", "reject"}:
        raise HTTPException(status_code=422, detail="decision must be approve or reject")
    if refund.status not in {"Pending", "Eligible"}:
        raise HTTPException(status_code=409, detail="Refund request is not awaiting institution decision")
    refund.institution_decision = "Approved" if decision == "approve" else "Rejected"
    refund.institution_decided_by = current.id
    refund.institution_decided_at = datetime.now(timezone.utc)
    refund.status = "InstitutionApproved" if decision == "approve" else "InstitutionRejected"
    write_audit(db, current, "REFUND_INSTITUTION_DECISION", request, "refund", refund.id,
                details={"decision": refund.institution_decision})
    db.commit()
    return {"id": refund.id, "status": refund.status, "institution_decision": refund.institution_decision}


@router.post("/refunds/{refund_id}/reverse")
def execute_refund_reversal(refund_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("finance.view"))):
    refund = db.query(Refund).filter(Refund.id == refund_id).first()
    if not refund:
        raise HTTPException(status_code=404, detail="Refund request not found")
    payment = db.query(Payment).filter(Payment.id == refund.payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    invoice = db.query(Invoice).filter(Invoice.id == payment.invoice_id).first()
    if not current.is_superadmin and (not invoice or invoice.institution_id not in current.institution_ids):
        raise HTTPException(status_code=403, detail="Not authorized")
    if refund.institution_decision != "Approved":
        raise HTTPException(status_code=409, detail="Reversal cannot execute without institution approval")
    if refund.status in {"Reversed"}:
        return {"id": refund.id, "status": refund.status}
    # No fake gateway reversal. Record as authorized/pending gateway confirmation.
    refund.admin_decision = "Authorized"
    refund.admin_decided_by = current.id
    refund.admin_decided_at = datetime.now(timezone.utc)
    refund.status = "AuthorizedForReversal"
    refund.gateway_reference = (payload.get("gateway_reference") or None)
    write_audit(db, current, "REFUND_REVERSAL_AUTHORIZED", request, "refund", refund.id,
                details={"gateway_reference": refund.gateway_reference, "note": "Gateway reversal execution/confirmation not performed by this endpoint."})
    db.commit()
    return {"id": refund.id, "status": refund.status, "message": "Reversal authorized. Actual gateway reversal/confirmation must be processed and reconciled before marking complete."}


@router.get("/refunds")
def list_refunds(db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("finance.view"))):
    q = db.query(Refund).order_by(Refund.created_at.desc())
    return q.limit(200).all()


# --------------------------------------------------------------------------- #
# Disbursements (SRS 8.2/8.4) - workflow/audit, no fake settlement
# --------------------------------------------------------------------------- #

@router.post("/disbursements", status_code=201)
def create_disbursement_request(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_permission("finance.view"))):
    if not current.institution_ids and not current.is_superadmin:
        raise HTTPException(status_code=403, detail="No institution context")
    institution_id = current.institution_ids[0] if current.institution_ids else payload.get("institution_id")
    if not institution_id:
        raise HTTPException(status_code=422, detail="institution_id required")
    institution_scope(UUID(str(institution_id)), current)
    amount = payload.get("amount")
    reason = (payload.get("reason") or "").strip()
    if not amount or not reason:
        raise HTTPException(status_code=422, detail="amount and reason are required")
    row = DisbursementRequest(
        institution_id=UUID(str(institution_id)),
        bank_account_id=UUID(str(payload["bank_account_id"])) if payload.get("bank_account_id") else None,
        amount=amount,
        reason=reason,
        supporting_document_ids=payload.get("supporting_document_ids") or [],
        status="Pending",
    )
    db.add(row)
    db.flush()
    write_audit(db, current, "DISBURSEMENT_REQUESTED", request, "disbursement_request", row.id,
                details={"amount": str(amount), "institution_id": str(institution_id)})
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/disbursements")
def list_disbursements(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    q = db.query(DisbursementRequest)
    if not current.is_superadmin:
        if current.is_staff and current.institution_ids:
            q = q.filter(DisbursementRequest.institution_id.in_(current.institution_ids))
        else:
            raise HTTPException(status_code=403, detail="Not authorized")
    return q.order_by(DisbursementRequest.created_at.desc()).limit(200).all()


@router.post("/disbursements/{request_id}/review")
def review_disbursement(request_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("finance.view"))):
    row = db.query(DisbursementRequest).filter(DisbursementRequest.id == request_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Disbursement request not found")
    action = (payload.get("action") or "").strip().lower()
    if action not in {"approve", "reject", "review"}:
        raise HTTPException(status_code=422, detail="action must be approve/reject/review")
    if action == "review":
        row.status = "UnderReview"
    elif action == "approve":
        row.status = "Approved"
        row.account_approved_by = current.id
        row.account_approved_at = datetime.now(timezone.utc)
    else:
        row.status = "Rejected"
    row.reviewed_by = current.id
    row.reviewed_at = datetime.now(timezone.utc)
    write_audit(db, current, "DISBURSEMENT_REVIEWED", request, "disbursement_request", row.id,
                details={"action": action, "status": row.status})
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/disbursements/{request_id}/settle")
def settle_disbursement(request_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(require_system_permission("finance.view"))):
    row = db.query(DisbursementRequest).filter(DisbursementRequest.id == request_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Disbursement request not found")
    if row.status != "Approved":
        raise HTTPException(status_code=409, detail="Disbursement must be approved before settlement")
    if not row.account_approved_at:
        raise HTTPException(status_code=409, detail="Receiving account approval is required before settlement")
    settlement_reference = (payload.get("settlement_reference") or "").strip()
    if not settlement_reference:
        raise HTTPException(status_code=422, detail="settlement_reference is required (gateway/banking confirmation)")
    if row.status == "Settled" and row.settlement_reference == settlement_reference:
        return {"id": row.id, "status": row.status}
    # Do not claim settlement without confirmed reference.
    row.status = "Settled"
    row.settlement_reference = settlement_reference
    row.processed_by = current.id
    row.processed_at = datetime.now(timezone.utc)
    write_audit(db, current, "DISBURSEMENT_SETTLED", request, "disbursement_request", row.id,
                details={"settlement_reference": settlement_reference})
    db.commit()
    return {"id": row.id, "status": row.status}
