"""Subscription plans (TZS), payment-verified activation, grace/read-only, limits, admin."""

from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import pytest

from app.core import deps
from app.core.security import get_password_hash
from app.models.entities import (
    Institution, InstitutionSubscription, Notification, Role, Staff,
    SubscriptionPlan, SupportTicket, User,
)


@pytest.fixture(autouse=True)
def configured_super_admin(monkeypatch):
    monkeypatch.setattr(deps, "SUPER_ADMIN_EMAIL", "sysadmin@hyley.example.com")


def _firm(db, name="Firm A", crn="CRN-SUB-A", status="Approved"):
    inst = Institution(name=name, crn=crn, status=status)
    db.add(inst)
    db.flush()
    return inst


def _staff(db, email, institution_id, role_code="INSTITUTION_ADMIN"):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = User(email=email, full_name="Admin", password_hash=get_password_hash("Password123!"))
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=institution_id, role_id=role.id))
    db.commit()
    return user


def _superadmin(db, email="sysadmin@hyley.example.com"):
    user = User(email=email, full_name="System Admin", password_hash=get_password_hash("Password123!"),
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


def _subscribe(db, inst, code, *, start=None, end=None):
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == code).first()
    now = datetime.now(timezone.utc)
    sub = InstitutionSubscription(
        institution_id=inst.id, plan_id=plan.id, status="Active", is_current=True,
        current_period_start=start or (now - timedelta(days=25)),
        current_period_end=end or (now + timedelta(days=5)),
    )
    db.add(sub)
    db.commit()
    return sub


def test_official_plans_prices_and_limits_tzs(client, db):
    inst = _firm(db)
    _staff(db, "admin@firm.com", inst.id)
    r = client.get("/api/v1/subscriptions/plans", headers=_h(_token(client, "admin@firm.com")))
    assert r.status_code == 200, r.text
    plans = {p["code"]: p for p in r.json()}
    assert plans["FREE"]["price_monthly"] == 0
    assert plans["COMPACT"]["price_monthly"] == 200000 and isinstance(plans["COMPACT"]["price_monthly"], int)
    assert plans["ULTIMATE"]["price_monthly"] == 350000
    assert plans["ENTERPRISE"]["price_monthly"] is None and plans["ENTERPRISE"]["price_monthly_custom"] is True
    assert all(p["currency"] == "TZS" and p["billing_period"] == "monthly" for p in plans.values())
    assert plans["FREE"]["limits"]["legal_officers"] == 1 and plans["FREE"]["limits"]["clients"] == 1
    assert plans["COMPACT"]["limits"] == {**plans["COMPACT"]["limits"], "legal_officers": 10, "clients": 100, "storage_mb": 100}
    assert plans["ULTIMATE"]["limits"]["legal_officers"] == 50 and plans["ULTIMATE"]["limits"]["clients"] == 500
    assert plans["ULTIMATE"]["limits"]["storage_mb"] == 1024
    assert plans["ENTERPRISE"]["limits"]["legal_officers"] == -1


def test_upgrade_creates_pending_payment_and_activates_only_on_verification(client, db):
    inst = _firm(db)
    admin = _staff(db, "admin@firm.com", inst.id)
    sysadmin = _superadmin(db)
    atok = _token(client, "admin@firm.com")

    r = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=COMPACT", headers=_h(atok))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["payment_required"] is True and body["status"] == "Pending"
    assert body["amount"] == 200000 and body["currency"] == "TZS"
    payment_id = body["payment_id"]

    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "FREE"  # not activated yet
    assert mine["pending_payment"]["id"] == payment_id

    # Institution admin cannot verify their own payment (system permission).
    r = client.post(f"/api/v1/subscriptions/payments/{payment_id}/verify",
                    json={"decision": "approve"}, headers=_h(atok))
    assert r.status_code == 403

    # System admin approves after manual review.
    stok = _token(client, "sysadmin@hyley.example.com")
    r = client.post(f"/api/v1/subscriptions/payments/{payment_id}/verify",
                    json={"decision": "approve", "transaction_id": "bank-ref-001", "method": "bank_transfer"},
                    headers=_h(stok))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "Paid" and r.json()["amount"] == 200000

    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "COMPACT" and mine["price_monthly"] == 200000 and mine["currency"] == "TZS"
    def _parse(v):
        dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    start = _parse(mine["current_period_start"])
    end = _parse(mine["current_period_end"])
    assert 27 < (end - start).days < 32  # monthly period, not a year
    assert mine["payments"][0]["status"] == "Paid"

    # Replay is rejected.
    r = client.post(f"/api/v1/subscriptions/payments/{payment_id}/verify",
                    json={"decision": "approve"}, headers=_h(stok))
    assert r.status_code == 409


def test_rejected_payment_does_not_activate(client, db):
    inst = _firm(db)
    _staff(db, "admin@firm.com", inst.id)
    _superadmin(db)
    atok = _token(client, "admin@firm.com")
    body = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=ULTIMATE", headers=_h(atok)).json()
    stok = _token(client, "sysadmin@hyley.example.com")
    r = client.post(f"/api/v1/subscriptions/payments/{body['payment_id']}/verify",
                    json={"decision": "reject", "rejection_reason": "Payment not received"}, headers=_h(stok))
    assert r.status_code == 200 and r.json()["status"] == "Rejected"
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "FREE" and mine["pending_payment"] is None


def test_webhook_activation_requires_secret_and_correct_amount(client, db, monkeypatch):
    monkeypatch.setenv("SUBSCRIPTION_PAYMENT_WEBHOOK_SECRET", "whsec-test")
    inst = _firm(db)
    _staff(db, "admin@firm.com", inst.id)
    atok = _token(client, "admin@firm.com")
    body = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=ULTIMATE", headers=_h(atok)).json()
    pid = body["payment_id"]

    r = client.post(f"/api/v1/subscriptions/payments/webhook/{pid}",
                    json={"status": "paid", "amount": 350000, "currency": "TZS"})
    assert r.status_code == 403
    r = client.post(f"/api/v1/subscriptions/payments/webhook/{pid}",
                    json={"status": "paid", "amount": 999, "currency": "TZS", "transaction_id": "gw-1"},
                    headers={"X-Subscription-Payment-Secret": "whsec-test"})
    assert r.status_code == 422
    r = client.post(f"/api/v1/subscriptions/payments/webhook/{pid}",
                    json={"status": "paid", "amount": 350000, "currency": "TZS", "transaction_id": "gw-1"},
                    headers={"X-Subscription-Payment-Secret": "whsec-test"})
    assert r.status_code == 200, r.text
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "ULTIMATE"


def test_enterprise_requires_quotation(client, db):
    inst = _firm(db, crn="CRN-SUB-E")
    admin = _staff(db, "admin@firm.com", inst.id)
    atok = _token(client, "admin@firm.com")
    r = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=ENTERPRISE", headers=_h(atok))
    assert r.status_code == 400
    assert r.json()["detail"]["code"] == "ENTERPRISE_QUOTATION_REQUIRED"

    r = client.post("/api/v1/subscriptions/mine/enterprise-quote", json={
        "contact_name": "Admin", "contact_email": "admin@firm.com",
        "expected_legal_officials": 80, "expected_clients": 2000, "message": "Custom integrations needed.",
    }, headers=_h(atok))
    assert r.status_code == 201, r.text
    ticket = db.query(SupportTicket).filter(SupportTicket.id == UUID(r.json()["id"])).first()
    assert ticket is not None and ticket.category == "subscription"
    assert "Enterprise quotation" in ticket.messages[0].content


def test_manual_enterprise_activation_after_quotation(client, db):
    inst = _firm(db, crn="CRN-SUB-ENT")
    _staff(db, "admin@firm.com", inst.id)
    _superadmin(db)
    stok = _token(client, "sysadmin@hyley.example.com")
    r = client.post("/api/v1/subscriptions/payments/manual", json={
        "institution_id": str(inst.id), "plan_code": "ENTERPRISE", "amount_tzs": 900000,
        "legal_officers": 80, "clients": 2000, "storage_mb": 5120,
    }, headers=_h(stok))
    assert r.status_code == 201, r.text
    pid = r.json()["payment_id"]
    atok = _token(client, "admin@firm.com")
    assert client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()["plan"] == "FREE"
    r = client.post(f"/api/v1/subscriptions/payments/{pid}/verify",
                    json={"decision": "approve", "transaction_id": "ent-bank-1"}, headers=_h(stok))
    assert r.status_code == 200, r.text
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["plan"] == "ENTERPRISE" and mine["price_monthly_custom"] is True
    assert mine["limits"]["legal_officers"] == 80 and mine["limits"]["clients"] == 2000


def test_grace_readonly_and_restoration_after_renewal(client, db):
    inst = _firm(db, crn="CRN-SUB-G")
    admin = _staff(db, "admin@firm.com", inst.id)
    _superadmin(db)
    now = datetime.now(timezone.utc)
    sub = _subscribe(db, inst, "COMPACT", start=now - timedelta(days=35), end=now - timedelta(days=5))
    atok = _token(client, "admin@firm.com")

    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["mode"] == "grace" and mine["grace_days_remaining"] == 5
    # Grace notification issued (deduped per day).
    client.get("/api/v1/subscriptions/mine", headers=_h(atok))
    notes = db.query(Notification).filter(
        Notification.user_id == admin.id, Notification.title == "Subscription expiry grace period").all()
    assert len(notes) == 1
    # Writes still allowed during grace.
    r = client.post("/api/v1/cases", json={"title": "Grace case"}, headers=_h(atok))
    assert r.status_code == 201, r.text

    # Past grace -> read-only: writes blocked, reads fine.
    sub.current_period_end = now - timedelta(days=15)
    db.commit()
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["mode"] == "read_only"
    r = client.post("/api/v1/cases", json={"title": "Blocked case"}, headers=_h(atok))
    assert r.status_code == 403 and r.json()["detail"]["code"] == "SUBSCRIPTION_READ_ONLY"
    r = client.get("/api/v1/cases", headers=_h(atok))
    assert r.status_code == 200

    # Renew + verify restores write access.
    body = client.post("/api/v1/subscriptions/mine/renew", headers=_h(atok)).json()
    assert body["payment_required"] is True and body["amount"] == 200000
    stok = _token(client, "sysadmin@hyley.example.com")
    r = client.post(f"/api/v1/subscriptions/payments/{body['payment_id']}/verify",
                    json={"decision": "approve", "transaction_id": "renew-ref-1"}, headers=_h(stok))
    assert r.status_code == 200, r.text
    mine = client.get("/api/v1/subscriptions/mine", headers=_h(atok)).json()
    assert mine["mode"] == "active" and mine["plan"] == "COMPACT"
    r = client.post("/api/v1/cases", json={"title": "Restored case"}, headers=_h(atok))
    assert r.status_code == 201, r.text


def test_client_limit_enforced_on_free_plan(client, db):
    inst = _firm(db, crn="CRN-SUB-L")
    _staff(db, "admin@firm.com", inst.id)
    atok = _token(client, "admin@firm.com")
    r1 = client.post("/api/v1/clients", json={
        "full_name": "Client One", "email": "one@clientexample.com", "institution_id": str(inst.id)}, headers=_h(atok))
    assert r1.status_code == 201, r1.text
    r2 = client.post("/api/v1/clients", json={
        "full_name": "Client Two", "email": "two@clientexample.com", "institution_id": str(inst.id)}, headers=_h(atok))
    assert r2.status_code == 400 and "clients (1/1)" in r2.text


def test_admin_subscription_controls_and_tenant_isolation(client, db):
    inst_a = _firm(db, "Firm A", "CRN-SUB-IA")
    inst_b = _firm(db, "Firm B", "CRN-SUB-IB")
    _staff(db, "a@firm.com", inst_a.id)
    _staff(db, "b@firm.com", inst_b.id)
    _superadmin(db)
    _subscribe(db, inst_a, "ULTIMATE")
    atok_a = _token(client, "a@firm.com")
    body = client.post("/api/v1/subscriptions/mine/upgrade?plan_code=COMPACT", headers=_h(atok_a)).json()

    # System admin sees both institutions and the pending payment.
    stok = _token(client, "sysadmin@hyley.example.com")
    r = client.get("/api/v1/subscriptions", headers=_h(stok))
    assert r.status_code == 200, r.text
    ids = {row["institution_id"] for row in r.json()}
    assert str(inst_a.id) in ids and str(inst_b.id) in ids
    r = client.get("/api/v1/subscriptions/payments", headers=_h(stok))
    assert any(p["id"] == body["payment_id"] and p["amount"] == 200000 for p in r.json())

    # Institution admin cannot use system endpoints; B cannot see A's payments.
    assert client.get("/api/v1/subscriptions", headers=_h(atok_a)).status_code == 403
    btok = _token(client, "b@firm.com")
    mine_b = client.get("/api/v1/subscriptions/mine", headers=_h(btok)).json()
    assert mine_b["payments"] == []
