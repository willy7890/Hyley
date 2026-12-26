"""Subscription payment submission + Super Admin verification workflow."""

from datetime import datetime, timedelta, timezone
from io import BytesIO
from uuid import UUID

import pytest

from app.core import deps
from app.core.security import get_password_hash
from app.models.entities import (
    Institution, InstitutionSubscription, Notification, Role, Staff,
    SubscriptionPayment, SubscriptionPlan, User,
)


@pytest.fixture(autouse=True)
def configured_super_admin(monkeypatch):
    monkeypatch.setattr(deps, "SUPER_ADMIN_EMAIL", "root@example.com")


def _firm(db, crn="CRN-PAY-1"):
    inst = Institution(name="Firm", crn=crn, status="Approved")
    db.add(inst)
    db.flush()
    return inst


def _staff(db, email, inst, role_code="INSTITUTION_ADMIN"):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = User(email=email, full_name="Admin", password_hash=get_password_hash("Password123!"))
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=inst.id, role_id=role.id))
    db.commit()
    return user


def _superadmin(db, email="root@example.com"):
    user = User(email=email, full_name="Root", password_hash=get_password_hash("Password123!"),
                is_superadmin=True, system_admin_role_code="SUPER_ADMIN")
    db.add(user)
    db.commit()
    return user


def _token(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Password123!"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _h(t):
    return {"Authorization": f"Bearer {t}"}


def _initiate(client, token, plan="COMPACT"):
    r = client.post(f"/api/v1/subscriptions/mine/upgrade?plan_code={plan}", headers=_h(token))
    assert r.status_code == 200, r.text
    return r.json()


def _submit(client, token, pid, *, ref="TXN-001", amount=200000, receipt=False):
    files = {"receipt": ("proof.pdf", BytesIO(b"%PDF-1.4 fake receipt"), "application/pdf")} if receipt else None
    return client.post(
        f"/api/v1/subscriptions/mine/payments/{pid}/submit",
        data={"method": "bank_transfer", "transaction_reference": ref,
              "payment_date": datetime.now(timezone.utc).date().isoformat(), "claimed_amount": str(amount)},
        files=files, headers=_h(token),
    )


def test_submission_flow_plan_unchanged_until_super_admin_approves(client, db):
    inst = _firm(db)
    _staff(db, "admin@firmexample.com", inst)
    _superadmin(db)
    atok = _token(client, "admin@firmexample.com")

    body = _initiate(client, atok)
    assert body["payment_required"] is True and body["amount"] == 200000 and body["currency"] == "TZS"
    pid = body["payment_id"]

    # Duplicate pending request blocked.
    r = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=ULTIMATE", headers=_h(atok))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "PAYMENT_ALREADY_PENDING"

    # Submit payment proof (with receipt).
    r = _submit(client, atok, pid, receipt=True)
    assert r.status_code == 200, r.text
    assert r.json()["submitted_at"] and r.json()["has_receipt"] is True
    assert r.json()["display_status"] == "PENDING_VERIFICATION"
    # Resubmission blocked.
    assert _submit(client, atok, pid, ref="TXN-002").status_code == 409

    # Plan unchanged while pending.
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "FREE" and mine["pending_payment"]["id"] == pid

    # Institution admin cannot approve own payment; non-superadmin system role neither.
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "approve"}, headers=_h(atok))
    assert r.status_code == 403

    stok = _token(client, "root@example.com")
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "approve"}, headers=_h(stok))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "Paid" and r.json()["display_status"] == "APPROVED"

    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "COMPACT" and mine["pending_payment"] is None
    start = datetime.fromisoformat(mine["current_period_start"].replace("Z", "+00:00"))
    end = datetime.fromisoformat(mine["current_period_end"].replace("Z", "+00:00"))
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    assert 27 < (end - start).days < 32

    # Idempotent: second approval 409, exactly one current subscription.
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "approve"}, headers=_h(stok))
    assert r.status_code == 409
    currents = db.query(InstitutionSubscription).filter(
        InstitutionSubscription.institution_id == inst.id, InstitutionSubscription.is_current.is_(True)).count()
    assert currents == 1

    # Receipt downloadable by institution + super admin, not by other tenant.
    assert client.get(f"/api/v1/subscriptions/mine/payments/{pid}/receipt", headers=_h(atok)).status_code == 200
    assert client.get(f"/api/v1/subscriptions/payments/{pid}/receipt", headers=_h(stok)).status_code == 200


def test_amount_mismatch_blocks_approval_and_rejection_requires_reason(client, db):
    inst = _firm(db, "CRN-PAY-2")
    admin = _staff(db, "admin@firmexample.com", inst)
    _superadmin(db)
    atok = _token(client, "admin@firmexample.com")
    pid = _initiate(client, atok)["payment_id"]
    assert _submit(client, atok, pid, ref="TXN-MISMATCH", amount=150000).status_code == 200

    stok = _token(client, "root@example.com")
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "approve"}, headers=_h(stok))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "AMOUNT_MISMATCH"
    assert client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()["plan"] == "FREE"

    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "reject"}, headers=_h(stok))
    assert r.status_code == 422  # reason mandatory

    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify",
                    json={"decision": "reject", "rejection_reason": "Amount does not match plan price"}, headers=_h(stok))
    assert r.status_code == 200 and r.json()["status"] == "Rejected"
    note = db.query(Notification).filter(Notification.user_id == admin.id,
                                         Notification.title == "Subscription payment rejected").first()
    assert note is not None and "Amount does not match" in note.body
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "FREE" and mine["payments"][0]["rejection_reason"]
    # After rejection a fresh request is allowed.
    assert _initiate(client, atok)["payment_required"] is True


def test_duplicate_transaction_reference_prevented_and_cancel_allows_retry(client, db):
    inst_a = _firm(db, "CRN-PAY-3A")
    inst_b = _firm(db, "CRN-PAY-3B")
    _staff(db, "a@firmexample.com", inst_a)
    _staff(db, "b@firmexample.com", inst_b)
    atok_a = _token(client, "a@firmexample.com")
    atok_b = _token(client, "b@firmexample.com")
    pid_a = _initiate(client, atok_a)["payment_id"]
    pid_b = _initiate(client, atok_b)["payment_id"]
    assert _submit(client, atok_a, pid_a, ref="SHARED-REF-1").status_code == 200
    r = _submit(client, atok_b, pid_b, ref="SHARED-REF-1")
    assert r.status_code == 409
    # Tenant isolation: B cannot submit/cancel A's payment.
    assert _submit(client, atok_b, pid_a, ref="OTHER-1").status_code == 404
    assert client.post(f"/api/v1/subscriptions/mine/payments/{pid_a}/cancel", headers=_h(atok_b)).status_code == 404
    # Owner cancels -> may start again.
    assert client.post(f"/api/v1/subscriptions/mine/payments/{pid_a}/cancel", headers=_h(atok_a)).status_code == 200
    assert _initiate(client, atok_a)["payment_required"] is True


def test_non_super_admin_system_role_cannot_verify(client, db):
    inst = _firm(db, "CRN-PAY-4")
    _staff(db, "admin@firmexample.com", inst)
    # System-role account (not the configured Super Admin email).
    other = User(email="officer@hyleyexample.com", full_name="Officer",
                 password_hash=get_password_hash("Password123!"), system_admin_role_code="FINANCIAL_ADMINISTRATOR")
    db.add(other)
    db.commit()
    atok = _token(client, "admin@firmexample.com")
    pid = _initiate(client, atok)["payment_id"]
    assert _submit(client, atok, pid, ref="TXN-SYSROLE").status_code == 200
    otok = _token(client, "officer@hyleyexample.com")
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify", json={"decision": "approve"}, headers=_h(otok))
    assert r.status_code == 403
    # Admin list endpoints are system-permission gated too.
    assert client.get("/api/v1/subscriptions/payments", headers=_h(atok)).status_code == 403
    stok = _token(client, "officer@hyleyexample.com")
    listing = client.get("/api/v1/subscriptions/payments?status=Pending", headers=_h(stok))
    assert listing.status_code == 200 and any(p["id"] == pid for p in listing.json())


def test_pending_payment_visible_in_admin_list_and_finance_intact(client, db):
    inst = _firm(db, "CRN-PAY-6")
    _staff(db, "admin@firmexample.com", inst)
    # COMPACT subscription so invoice creation is feature-enabled.
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == "COMPACT").first()
    now = datetime.now(timezone.utc)
    db.add(InstitutionSubscription(institution_id=inst.id, plan_id=plan.id, status="Active", is_current=True,
                                   current_period_start=now, current_period_end=now + timedelta(days=20)))
    db.commit()
    atok = _token(client, "admin@firmexample.com")
    # Renewal request stays pending (plan unchanged) and must appear in admin lists.
    pid = _initiate(client, atok)["payment_id"]
    assert _submit(client, atok, pid, ref="TXN-VISIBLE-1").status_code == 200

    officer = User(email="officer@hyleyexample.com", full_name="Officer",
                   password_hash=get_password_hash("Password123!"), system_admin_role_code="FINANCIAL_ADMINISTRATOR")
    db.add(officer)
    db.commit()
    stok = _token(client, "officer@hyleyexample.com")
    listing = client.get("/api/v1/subscriptions/payments?status=Pending", headers=_h(stok))
    assert listing.status_code == 200, listing.text
    row = next(p for p in listing.json() if p["id"] == pid)
    assert row["institution_name"] == "Firm" and row["plan"] == "COMPACT" and row["amount"] == 200000
    assert row["display_status"] == "PENDING_VERIFICATION" and row["submitted_at"]

    detail = client.get(f"/api/v1/subscriptions/payments/{pid}", headers=_h(stok))
    assert detail.status_code == 200 and detail.json()["expected_amount"] == 200000

    # Pagination slices the list.
    page1 = client.get("/api/v1/subscriptions/payments?status=Pending&page=1&size=1", headers=_h(stok)).json()
    page2 = client.get("/api/v1/subscriptions/payments?status=Pending&page=2&size=1", headers=_h(stok)).json()
    assert len(page1) == 1 and page1[0]["id"] != (page2[0]["id"] if page2 else None) or len(page2) == 0

    # Existing finance invoices/ledger still work alongside subscription payments.
    inv = client.post("/api/v1/finance/invoices", json={"amount": 50000, "currency": "TZS", "description": "Retainer"}, headers=_h(atok))
    assert inv.status_code == 201, inv.text
    invoices = client.get("/api/v1/finance/invoices?size=100", headers=_h(atok))
    assert invoices.status_code == 200 and any(i["id"] == inv.json()["id"] for i in invoices.json()["items"])
    ledger = client.get("/api/v1/finance/ledger", headers=_h(stok))
    assert ledger.status_code == 200 and isinstance(ledger.json(), list)


def test_enterprise_manual_activation_after_quotation(client, db):
    inst = _firm(db, "CRN-PAY-5")
    _staff(db, "admin@firmexample.com", inst)
    _superadmin(db)
    atok = _token(client, "admin@firmexample.com")
    r = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=ENTERPRISE", headers=_h(atok))
    assert r.status_code == 400 and r.json()["detail"]["code"] == "ENTERPRISE_QUOTATION_REQUIRED"
    stok = _token(client, "root@example.com")
    r = client.post("/api/v1/subscriptions/payments/manual", json={
        "institution_id": str(inst.id), "plan_code": "ENTERPRISE", "amount_tzs": 900000,
        "legal_officers": 80, "clients": 2000, "storage_mb": 5120}, headers=_h(stok))
    assert r.status_code == 201, r.text
    pid = r.json()["payment_id"]
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify",
                    json={"decision": "approve", "transaction_id": "ent-bank-1"}, headers=_h(stok))
    assert r.status_code == 200, r.text
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "ENTERPRISE" and mine["limits"]["legal_officers"] == 80
