"""LiveKit meetings: creation, tenant isolation, authorization, token grants."""

from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import jwt as pyjwt
import pytest

from app.core import config as app_config
from app.core.security import get_password_hash
from app.models.entities import (
    Client, Institution, InstitutionSubscription, Meeting, MeetingParticipant,
    Role, Staff, SubscriptionPlan, User,
)

API_KEY = "test-api-key"
API_SECRET = "test-secret-for-livekit-token-tests-only-0123456789"


@pytest.fixture(autouse=True)
def livekit_env(monkeypatch):
    monkeypatch.setattr(app_config, "LIVEKIT_URL", "wss://example.livekit.cloud")
    monkeypatch.setattr(app_config, "LIVEKIT_API_KEY", API_KEY)
    monkeypatch.setattr(app_config, "LIVEKIT_API_SECRET", API_SECRET)


def _firm(db, name="Firm A", crn="CRN-LK-A"):
    inst = Institution(name=name, crn=crn, status="Approved")
    db.add(inst)
    db.flush()
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.code == "COMPACT").first()
    now = datetime.now(timezone.utc)
    db.add(InstitutionSubscription(
        institution_id=inst.id, plan_id=plan.id, status="Active",
        current_period_start=now, current_period_end=now + timedelta(days=30),
    ))
    db.flush()
    return inst


def _staff(db, email, institution_id, role_code="LEGAL_OFFICER"):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = User(email=email, full_name=email.split("@")[0].title(),
                password_hash=get_password_hash("Password123!"))
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=institution_id, role_id=role.id))
    db.commit()
    return user


def _client_user(db, email, institution_id, crn="CLI-LK-1"):
    user = User(email=email, full_name="Client One",
                password_hash=get_password_hash("Password123!"), crn=crn)
    db.add(user)
    db.flush()
    record = Client(user_id=user.id, institution_id=institution_id)
    db.add(record)
    db.commit()
    return user


def _token(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Password123!"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def _future(hours=2):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def _payload(**over):
    body = {
        "title": "Client consultation",
        "scheduled_start": _future(2),
        "scheduled_end": _future(3),
        "participant_ids": [],
    }
    body.update(over)
    return body


def _setup_world(db):
    inst = _firm(db)
    host = _staff(db, "host@firm.com", inst.id)
    officer = _staff(db, "officer@firm.com", inst.id)
    accountant = _staff(db, "acct@firm.com", inst.id, "ACCOUNTANT")
    client_user = _client_user(db, "client@firm.com", inst.id)
    other_inst = _firm(db, "Firm B", "CRN-LK-B")
    outsider = _staff(db, "outsider@other.com", other_inst.id)
    return inst, host, officer, accountant, client_user, outsider


def test_create_meeting_generates_opaque_room_and_host_participant(client, db):
    inst, host, *_ = _setup_world(db)
    r = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "scheduled"
    assert body["room_name"].startswith("hyley-")
    assert "consultation" not in body["room_name"]  # no confidential title data
    assert body["host_id"] == str(host.id)
    assert body["is_host"] is True
    assert any(p["user_id"] == str(host.id) and p["status"] == "Accepted" for p in body["participants"])


def test_create_validates_dates(client, db):
    _setup_world(db)
    token = _token(client, "host@firm.com")
    r = client.post("/api/v1/meetings/", json=_payload(
        scheduled_start=_future(3), scheduled_end=_future(2)), headers=_h(token))
    assert r.status_code == 422
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    r = client.post("/api/v1/meetings/", json=_payload(
        scheduled_start=past, scheduled_end=_future(1)), headers=_h(token))
    assert r.status_code == 422
    r = client.post("/api/v1/meetings/", json=_payload(
        scheduled_start=_future(1), scheduled_end=_future(30)), headers=_h(token))
    assert r.status_code == 422  # > 12h duration


def test_only_authorized_staff_can_host(client, db):
    _setup_world(db)
    # Client role carries meetings.manage (calendar visibility) but must not host.
    r = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "client@firm.com")))
    assert r.status_code == 403
    assert "cannot host meetings" in r.text
    # Accountant lacks meetings.manage.
    r = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "acct@firm.com")))
    assert r.status_code == 403
    assert "meetings.manage" in r.text
    # Cross-tenant institution spoofing is denied.
    r = client.post("/api/v1/meetings/", json=_payload(institution_id=str(uuid4())), headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 403
    # Unknown participant is rejected.
    r = client.post("/api/v1/meetings/", json=_payload(participant_ids=[str(uuid4())]), headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 422
    # Unauthenticated.
    r = client.post("/api/v1/meetings/", json=_payload())
    assert r.status_code == 401


def test_create_blocked_on_free_plan_with_explanatory_403(client, db):
    """Authorized host role, but institution has no paid subscription:
    meetings are not on the FREE plan (SRS 9, same gate as legacy meetings)."""
    inst = Institution(name="Free Firm", crn="CRN-LK-FREE", status="Approved")
    db.add(inst)
    db.commit()
    _staff(db, "freehost@firm.com", inst.id, "LEGAL_OFFICER")
    r = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "freehost@firm.com")))
    assert r.status_code == 403
    detail = r.json()["detail"]
    assert detail["code"] == "FEATURE_NOT_AVAILABLE"
    assert "plan" in detail["message"].lower()


def test_create_blocked_until_institution_approved(client, db):
    inst = _firm(db, "Draft Firm", "CRN-LK-DRAFT")
    inst.status = "Draft"
    db.commit()
    _staff(db, "drafthost@firm.com", inst.id, "LEGAL_OFFICER")
    r = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "drafthost@firm.com")))
    assert r.status_code == 403
    assert "approved" in r.text.lower()


def test_list_and_detail_are_tenant_scoped(client, db):
    inst, host, officer, accountant, client_user, outsider = _setup_world(db)
    created = client.post("/api/v1/meetings/", json=_payload(
        participant_ids=[str(client_user.id)]), headers=_h(_token(client, "host@firm.com"))).json()
    other = client.post("/api/v1/meetings/", json=_payload(title="Other firm mtg"),
                        headers=_h(_token(client, "outsider@other.com"))).json()

    listing = client.get("/api/v1/meetings/", headers=_h(_token(client, "host@firm.com"))).json()
    ids = {m["id"] for m in listing}
    assert created["id"] in ids and other["id"] not in ids

    # Invited client sees the meeting; an uninvited meeting stays invisible.
    client_listing = client.get("/api/v1/meetings/", headers=_h(_token(client, "client@firm.com"))).json()
    assert {m["id"] for m in client_listing} == {created["id"]}

    # Cross-tenant detail is 404 (existence not leaked).
    r = client.get(f"/api/v1/meetings/{created['id']}", headers=_h(_token(client, "outsider@other.com")))
    assert r.status_code == 404


def test_join_issues_room_scoped_tokens_for_authorized_participants(client, db):
    inst, host, officer, accountant, client_user, outsider = _setup_world(db)
    created = client.post("/api/v1/meetings/", json=_payload(
        participant_ids=[str(client_user.id)]), headers=_h(_token(client, "host@firm.com"))).json()

    host_join = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert host_join.status_code == 200, host_join.text
    host_body = host_join.json()
    assert host_body["room_name"] == created["room_name"]
    assert host_body["url"] == "wss://example.livekit.cloud"
    assert host_body["is_host"] is True

    claims = pyjwt.decode(host_body["token"], API_SECRET, algorithms=["HS256"],
                          options={"verify_aud": False})
    assert claims["iss"] == API_KEY
    assert claims["sub"] == str(host.id)
    assert claims["video"]["room"] == created["room_name"]
    assert claims["video"]["roomJoin"] is True
    assert claims["video"]["canPublish"] is True and claims["video"]["canSubscribe"] is True
    assert claims["video"]["roomAdmin"] is True
    # Short-lived: expires within the configured maximum TTL.
    assert 0 < claims["exp"] - claims["nbf"] <= app_config.LIVEKIT_TOKEN_MAX_TTL_SECONDS + 60

    # A second, invited participant gets a token for the SAME room, no admin grant.
    client_join = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "client@firm.com")))
    assert client_join.status_code == 200, client_join.text
    client_claims = pyjwt.decode(client_join.json()["token"], API_SECRET, algorithms=["HS256"],
                                 options={"verify_aud": False})
    assert client_claims["video"]["room"] == created["room_name"]
    assert client_claims["sub"] == str(client_user.id)
    assert not client_claims["video"].get("roomAdmin")

    # Token is never persisted on the meeting row.
    stored = db.query(Meeting).filter(Meeting.id == UUID(created["id"])).first()
    assert stored.status == "live"  # first join started the meeting
    assert host_body["token"] not in (stored.room_name or "")


def test_join_rejects_unauthorized_declined_and_cross_tenant(client, db):
    inst, host, officer, accountant, client_user, outsider = _setup_world(db)
    created = client.post("/api/v1/meetings/", json=_payload(
        participant_ids=[str(client_user.id)]), headers=_h(_token(client, "host@firm.com"))).json()

    # Cross-tenant staff: 404.
    r = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "outsider@other.com")))
    assert r.status_code == 404
    # Same-tenant accountant (no meetings.manage, not invited): 404 (cannot view).
    r = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "acct@firm.com")))
    assert r.status_code == 404
    # Declined invitee: 403.
    _only = db.query(MeetingParticipant).filter(
        MeetingParticipant.meeting_id == UUID(created["id"]), MeetingParticipant.user_id == client_user.id).first()
    _only.status = "Declined"
    db.commit()
    r = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "client@firm.com")))
    assert r.status_code == 403
    # Unauthenticated: 401.
    r = client.post(f"/api/v1/meetings/{created['id']}/join", json={})
    assert r.status_code == 401


def test_join_fails_closed_when_livekit_unconfigured(client, db, monkeypatch):
    _setup_world(db)
    meeting = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "host@firm.com"))).json()
    monkeypatch.setattr(app_config, "LIVEKIT_API_SECRET", None)
    r = client.post(f"/api/v1/meetings/{meeting['id']}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 503


def test_cancel_permissions_and_cancelled_meeting_cannot_be_joined(client, db):
    inst, host, officer, accountant, client_user, outsider = _setup_world(db)
    created = client.post("/api/v1/meetings/", json=_payload(
        participant_ids=[str(client_user.id)]), headers=_h(_token(client, "host@firm.com"))).json()

    # Invited client (participant, not host/manager) cannot cancel.
    r = client.post(f"/api/v1/meetings/{created['id']}/cancel", headers=_h(_token(client, "client@firm.com")))
    assert r.status_code == 403
    # Cross-tenant cancel: 404.
    r = client.post(f"/api/v1/meetings/{created['id']}/cancel", headers=_h(_token(client, "outsider@other.com")))
    assert r.status_code == 404
    # Host cancels.
    r = client.post(f"/api/v1/meetings/{created['id']}/cancel", headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "cancelled"
    # Cancelled meeting can no longer be joined.
    r = client.post(f"/api/v1/meetings/{created['id']}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 409


def test_join_status_ordering_auth_then_404_then_config(client, db, monkeypatch):
    """401 (auth) and 404 (missing meeting) take precedence over 503 (config)."""
    _setup_world(db)
    monkeypatch.setattr(app_config, "LIVEKIT_API_SECRET", None)
    # Unauthenticated -> 401 even though LiveKit is unconfigured.
    r = client.post(f"/api/v1/meetings/{uuid4()}/join", json={})
    assert r.status_code == 401
    r = client.post(f"/api/v1/meetings/{uuid4()}/join", json={}, headers=_h("not-a-token"))
    assert r.status_code == 401
    # Authenticated but meeting does not exist -> 404, not 503.
    r = client.post(f"/api/v1/meetings/{uuid4()}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 404


def test_join_unconfigured_503_lists_missing_names_without_values(client, db, monkeypatch):
    _setup_world(db)
    meeting = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "host@firm.com"))).json()
    monkeypatch.setattr(app_config, "LIVEKIT_API_SECRET", None)
    r = client.post(f"/api/v1/meetings/{meeting['id']}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 503
    assert "LIVEKIT_API_SECRET" in r.text  # name only, for operability
    assert API_SECRET not in r.text  # never leak the configured secret value


def test_token_generation_failure_is_safe_503(client, db, monkeypatch):
    _setup_world(db)
    meeting = client.post("/api/v1/meetings/", json=_payload(), headers=_h(_token(client, "host@firm.com"))).json()

    class BrokenToken:
        def __init__(self, *a, **kw): pass
        def with_identity(self, *a, **kw): return self
        def with_name(self, *a, **kw): return self
        def with_metadata(self, *a, **kw): return self
        def with_ttl(self, *a, **kw): return self
        def with_grants(self, *a, **kw): return self
        def to_jwt(self): raise RuntimeError("boom-internal-detail")

    monkeypatch.setattr("livekit.api.AccessToken", BrokenToken)
    r = client.post(f"/api/v1/meetings/{meeting['id']}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 503
    assert "boom-internal-detail" not in r.text
    assert API_SECRET not in r.text


def test_legacy_meeting_gets_room_on_first_join(client, db):
    inst, host, *_ = _setup_world(db)
    now = datetime.now(timezone.utc)
    legacy = Meeting(institution_id=inst.id, title="Legacy calendar meeting",
                     starts_at=now, ends_at=now + timedelta(hours=1), created_by=host.id)
    db.add(legacy)
    db.commit()
    r = client.post(f"/api/v1/meetings/{legacy.id}/join", json={}, headers=_h(_token(client, "host@firm.com")))
    assert r.status_code == 200, r.text
    assert r.json()["room_name"].startswith("hyley-")
    db.refresh(legacy)
    assert legacy.room_name == r.json()["room_name"]
    assert legacy.host_id == host.id
