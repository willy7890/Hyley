"""Super-admin email gate: only the SUPER_ADMIN_EMAIL account gets admin access."""

from pathlib import Path
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.core import deps
from app.core.deps import CurrentUser, require_system_admin_account
from app.core.security import get_password_hash
from app.models.entities import Institution, Role, Staff, User

CONFIGURED = "admin@example.com"


@pytest.fixture(autouse=True)
def configured_super_admin(monkeypatch):
    monkeypatch.setattr(deps, "SUPER_ADMIN_EMAIL", CONFIGURED)


def _user(db, email, *, is_superadmin=False, system_role=None):
    user = User(email=email, full_name="Test", password_hash=get_password_hash("Password123!"),
                is_superadmin=is_superadmin, system_admin_role_code=system_role)
    db.add(user)
    db.commit()
    return user


def _staff(db, email, institution_id, role_code="LEGAL_OFFICER"):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = _user(db, email)
    db.add(Staff(user_id=user.id, institution_id=institution_id, role_id=role.id))
    db.commit()
    return user


def _token(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Password123!"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _h(t):
    return {"Authorization": f"Bearer {t}"}


def _fake_current(email, *, is_superadmin=True, roles=("SUPER_ADMIN",)):
    return CurrentUser(
        id=uuid4(), email=email, full_name="Fake", role_codes=list(roles),
        institution_ids=[], client_id=None, staff_profiles=[],
        is_superadmin=is_superadmin, platform="admin_web", jti="jti-1",
    )


def test_dependency_normalizes_email_and_rejects_mismatch():
    dep = require_system_admin_account()
    assert dep(current=_fake_current("  ADMIN@Example.COM  ")) is not None
    with pytest.raises(HTTPException) as exc:
        dep(current=_fake_current("other@example.com"))
    assert exc.value.status_code == 403


def test_dependency_fails_closed_when_unconfigured(monkeypatch):
    monkeypatch.setattr(deps, "SUPER_ADMIN_EMAIL", "")
    dep = require_system_admin_account()
    with pytest.raises(HTTPException) as exc:
        dep(current=_fake_current(CONFIGURED))
    assert exc.value.status_code == 403


def test_admin_dashboard_only_for_configured_super_admin(client, db):
    _user(db, CONFIGURED, is_superadmin=True, system_role="SUPER_ADMIN")
    # Even a DB-flagged superadmin is rejected when the email does not match.
    _user(db, "impostor@example.com", is_superadmin=True, system_role="SUPER_ADMIN")
    inst = Institution(name="Firm", crn="CRN-ADM-1", status="Approved")
    db.add(inst)
    db.flush()
    _staff(db, "officer@firm.com", inst.id)

    r = client.get("/api/v1/admin/dashboard", headers=_h(_token(client, CONFIGURED)))
    assert r.status_code == 200, r.text
    r = client.get("/api/v1/admin/dashboard", headers=_h(_token(client, "impostor@example.com")))
    assert r.status_code == 403
    r = client.get("/api/v1/admin/dashboard", headers=_h(_token(client, "officer@firm.com")))
    assert r.status_code == 403
    r = client.get("/api/v1/admin/dashboard")
    assert r.status_code == 401


def test_no_hardcoded_super_admin_email_in_code():
    repo = Path(__file__).resolve().parents[2]
    config_src = (repo / "backend" / "app" / "core" / "config.py").read_text()
    assert "wilbardmagaso777" not in config_src
    assert "SUPER_ADMIN_EMAIL" in config_src
    admin_login = (repo / "portals" / "admin" / "src" / "pages" / "public" / "Login.tsx").read_text()
    assert "wilbardmagaso777" not in admin_login
    assert "AUTHORIZED_SYSTEM_ADMIN_EMAIL" not in admin_login
