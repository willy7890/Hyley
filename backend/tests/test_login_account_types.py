"""Main-portal login by account type: legal official, client (password + CRN),
institution admin (pending vs approved), super admin, inactive/no-membership."""

import hashlib
from datetime import datetime, timedelta, timezone

from app.core.security import get_password_hash
from app.models.entities import Client, Institution, OtpCode, Role, Staff, User


def _sha(v):
    return hashlib.sha256(v.encode()).hexdigest()


def _user(db, email, *, password="Password123!", is_active=True, is_superadmin=False, crn=None):
    user = User(email=email, full_name="Test User", password_hash=get_password_hash(password),
                is_active=is_active, is_superadmin=is_superadmin, crn=crn)
    db.add(user)
    db.flush()
    return user


def _firm(db, crn="CRN-LT-1"):
    inst = Institution(name="Firm", crn=crn, status="Approved")
    db.add(inst)
    db.flush()
    return inst


def _staff(db, user, inst, role_code="LEGAL_OFFICER", *, active=True):
    role = db.query(Role).filter(Role.code == role_code).first()
    row = Staff(user_id=user.id, institution_id=inst.id, role_id=role.id, is_active=active)
    db.add(row)
    db.flush()
    return row


def _login(client, email, password="Password123!"):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password, "platform": "legal_web"})


def _me(client, token):
    return client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})


def test_legal_official_login_and_me(client, db):
    inst = _firm(db)
    user = _user(db, "officer@firmexample.com")
    _staff(db, user, inst, "ASSOCIATE_ADVOCATE")
    db.commit()
    r = _login(client, "officer@firmexample.com")
    assert r.status_code == 200, r.text  # ENVIRONMENT=test: MFA bypassed
    me = _me(client, r.json()["access_token"])
    assert me.status_code == 200 and me.json()["roles"] == ["ASSOCIATE_ADVOCATE"]


def test_super_admin_login_and_me(client, db):
    _user(db, "root@example.com", is_superadmin=True)
    db.commit()
    r = _login(client, "root@example.com")
    assert r.status_code == 200, r.text
    me = _me(client, r.json()["access_token"])
    assert me.status_code == 200 and me.json()["is_superadmin"] is True
    assert "SUPER_ADMIN" in me.json()["roles"]


def test_client_password_login_and_me(client, db):
    inst = _firm(db, "CRN-LT-2")
    user = _user(db, "client@example.com", crn="CLI-1001")
    db.add(Client(user_id=user.id, institution_id=inst.id))
    db.commit()
    r = _login(client, "client@example.com")
    assert r.status_code == 200, r.text
    me = _me(client, r.json()["access_token"])
    assert me.status_code == 200 and me.json()["roles"] == ["CLIENT"]


def test_client_crn_otp_login_separate_flow(client, db):
    inst = _firm(db, "CRN-LT-3")
    user = _user(db, "crnclient@example.com", crn="CLI-2002")
    db.add(Client(user_id=user.id, institution_id=inst.id))
    db.add(OtpCode(destination="CLI-2002", code_hash=_sha("123456"), purpose="login",
                   expires_at=datetime.utcnow() + timedelta(minutes=10)))  # naive for SQLite test DB
    db.commit()
    bad = client.post("/api/v1/auth/client/login", json={"crn": "CLI-2002", "otp": "000000", "platform": "client_web"})
    assert bad.status_code == 400
    r = client.post("/api/v1/auth/client/login", json={"crn": "CLI-2002", "otp": "123456", "platform": "client_web"})
    assert r.status_code == 200, r.text
    me = _me(client, r.json()["access_token"])
    assert me.status_code == 200 and me.json()["roles"] == ["CLIENT"]


def test_inactive_account_login_is_403_with_reason(client, db):
    inst = _firm(db, "CRN-LT-4")
    user = _user(db, "disabled@firmexample.com", is_active=False)
    _staff(db, user, inst)
    db.commit()
    r = _login(client, "disabled@firmexample.com")
    assert r.status_code == 403, r.text
    assert r.json()["detail"] == "Account inactive"


def test_user_without_any_membership_is_pending_403(client, db):
    _user(db, "orphan@example.com")
    db.commit()
    r = _login(client, "orphan@example.com")
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "ACCOUNT_PENDING_VERIFICATION"


def test_institution_admin_pending_then_approved(client, db):
    inst = _firm(db, "CRN-LT-5")
    inst.status = "Pending Verification"
    user = _user(db, "instadmin@firmexample.com")
    _staff(db, user, inst, "INSTITUTION_ADMIN", active=False)
    db.commit()
    r = _login(client, "instadmin@firmexample.com")
    assert r.status_code == 403 and r.json()["detail"]["code"] == "ACCOUNT_PENDING_VERIFICATION"

    # Approval workflow effect (institutions.py review approve): activate staff.
    inst.status = "Approved"
    db.query(Staff).filter(Staff.user_id == user.id).first().is_active = True
    db.commit()
    r = _login(client, "instadmin@firmexample.com")
    assert r.status_code == 200, r.text
    me = _me(client, r.json()["access_token"])
    assert me.status_code == 200 and "INSTITUTION_ADMIN" in me.json()["roles"]
