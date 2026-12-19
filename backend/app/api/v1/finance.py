"""Invoices, payments, append-only ledger and subscription management."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, institution_scope, require_approved_institution, require_permission, require_system_permission, write_audit
from app.models.entities import (
    Case, Client, DisbursementRequest, Document, FinancialTransaction, InstitutionSubscription, Invoice,
    Notification, Payment, Refund, Staff, SubscriptionPlan, User,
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
    "FREE": {"storage_gb": 1, "legal_officers": 1, "clients": 1, "signatures_per_month": 5},
    # SRS 9: Compact 200,000 TZS/mo, 10 legal officials, 100 registered clients
    "COMPACT": {"storage_gb": 10, "legal_officers": 10, "clients": 100, "signatures_per_month": 50},
    # SRS 9: Ultimate 350,000 TZS/mo, 50 legal officials, 500 registered clients
    "ULTIMATE": {"storage_gb": 100, "legal_officers": 50, "clients": 500, "signatures_per_month": 500},
    # SRS 9: Enterprise custom pricing, unlimited legal officials, custom registered clients
    "ENTERPRISE": {"storage_gb": 1000, "legal_officers": -1, "clients": None, "signatures_per_month": -1},
}


def enforce_limit(db: Session, institution_id: UUID, limit_name: str, current_value: int) -> None:
    enforce_subscription_writable(db, institution_id)
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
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
    subscription = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == institution_id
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
    return [{
        "id": p.id, "code": p.code, "name": p.name, "description": p.description,
        "price_monthly": float(p.price_monthly) if p.price_monthly is not None and float(p.price_monthly) >= 0 else None,
        "price_monthly_custom": p.code == "ENTERPRISE" and (p.price_monthly is None or float(p.price_monthly) < 0),
        "currency": "TZS",
        "features": p.features or {},
        "limits": p.limits or {},
        "is_active": p.is_active,
    } for p in plans]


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


@subscriptions_router.get("/mine")
def my_subscription(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    if not current.institution_ids:
        raise HTTPException(status_code=403, detail="No institution context")
    state = get_subscription_state(db, current.institution_ids[0])
    subscription = state["subscription"]
    if not subscription:
        return {"plan": "FREE", "limits": DEFAULT_LIMITS["FREE"], "status": "Active", "mode": "active", "grace_days_remaining": None}
    return {
        "plan": subscription.plan.code,
        "status": subscription.status,
        "mode": state["mode"],
        "grace_days_remaining": state["grace_days_remaining"],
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
    ).order_by(InstitutionSubscription.is_current.desc(), InstitutionSubscription.created_at.desc()).first()
    now = datetime.now(timezone.utc)
    if subscription:
        # Preserve historical subscription record (SRS 10.1). Mark old as not current.
        subscription.is_current = False
        subscription.status = "Superseded" if subscription.status == "Active" else subscription.status
    db.add(InstitutionSubscription(
        institution_id=institution_id,
        plan_id=plan.id,
        status="Active",
        is_current=True,
        current_period_start=now,
        current_period_end=now.replace(year=now.year + 1) if now.month != 2 or now.day != 29 else now.replace(year=now.year + 1, day=28),
    ))
    write_audit(db, current, "SUBSCRIPTION_CHANGED", request, "institution_subscription",
                details={"plan": plan_code})
    db.commit()
    return {"plan": plan_code, "status": "Active"}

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
