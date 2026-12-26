"""Authentication and shared-identity tests."""

from app.models.entities import Role, Staff, User
from app.core.security import get_password_hash


def _make_user(db, email, crn=None, pin=None, phone=None):
    user = User(
        email=email,
        phone=phone,
        full_name="Test User",
        password_hash=get_password_hash("Password123!"),
        crn=crn,
        pin_hash=get_password_hash(pin) if pin else None,
        is_active=True,
        is_superadmin=True,
    )
    db.add(user)
    db.commit()
    return user


def test_login_success(client, db):
    _make_user(db, "user@example.com")
    response = client.post("/api/v1/auth/login", json={
        "email": "user@example.com", "password": "Password123!",
    })
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["access_token"] and body["refresh_token"]


def test_login_wrong_password(client, db):
    _make_user(db, "user2@example.com")
    response = client.post("/api/v1/auth/login", json={
        "email": "user2@example.com", "password": "wrong",
    })
    assert response.status_code == 401


def test_staff_login_sends_mfa_code_to_registered_email(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "mfa@example.com")
    delivered = []
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "_send_mfa_email", lambda destination, code: delivered.append((destination, code)) or True)
    monkeypatch.setattr(auth, "DEBUG", False)

    response = client.post("/api/v1/auth/login", json={
        "email": "mfa@example.com",
        "password": "Password123!",
        "platform": "legal_web",
    })

    assert response.status_code == 200, response.text
    assert response.json()["mfa_required"] is True
    assert "dev_code" not in response.json()
    assert delivered[0][0] == "mfa@example.com"
    assert len(delivered[0][1]) == 6 and delivered[0][1].isdigit()


def test_staff_can_login_with_phone_and_receive_otp_by_email(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "phone-login@example.com", phone="+255700123456")
    delivered = []
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "_send_mfa_email", lambda destination, code: delivered.append((destination, code)) or True)
    monkeypatch.setattr(auth, "DEBUG", False)

    challenge = client.post("/api/v1/auth/login", json={
        "email": "  +255700123456  ",
        "password": "Password123!",
        "platform": "legal_web",
    })

    assert challenge.status_code == 200, challenge.text
    assert challenge.json()["destination_hint"] == "p***@example.com"
    assert delivered[0][0] == "phone-login@example.com"

    verified = client.post("/api/v1/auth/login/mfa", json={
        "email": "+255700123456",
        "password": "Password123!",
        "otp": delivered[0][1],
        "platform": "legal_web",
    })
    assert verified.status_code == 200, verified.text
    assert verified.json()["access_token"]


def test_development_login_uses_dev_code_for_placeholder_smtp(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "local-mfa@example.com")
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "SMTP_HOST", "smtp.example.com")
    monkeypatch.setattr(auth, "DEBUG", True)
    monkeypatch.setattr(auth, "ENVIRONMENT", "development")

    response = client.post("/api/v1/auth/login", json={
        "email": "local-mfa@example.com",
        "password": "Password123!",
        "platform": "legal_web",
    })

    assert response.status_code == 200, response.text
    assert len(response.json()["dev_code"]) == 6


def test_staff_login_fails_if_mfa_email_cannot_be_delivered(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "mfa-undeliverable@example.com")
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "_send_mfa_email", lambda _destination, _code: False)
    monkeypatch.setattr(auth, "DEBUG", False)
    monkeypatch.setattr(auth, "ENVIRONMENT", "production")

    response = client.post("/api/v1/auth/login", json={
        "email": "mfa-undeliverable@example.com",
        "password": "Password123!",
        "platform": "legal_web",
    })

    assert response.status_code == 503
    assert "Email delivery is not configured" in response.json()["detail"]


def test_staff_login_requires_a_valid_one_time_code(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "mfa-verify@example.com")
    delivered = []
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "_send_mfa_email", lambda destination, code: delivered.append((destination, code)) or True)
    monkeypatch.setattr(auth, "DEBUG", False)

    challenge = client.post("/api/v1/auth/login", json={
        "email": "mfa-verify@example.com",
        "password": "Password123!",
        "platform": "legal_web",
    })
    assert challenge.status_code == 200, challenge.text
    assert "access_token" not in challenge.json()

    wrong_code = f"{(int(delivered[0][1]) + 1) % 1_000_000:06d}"
    invalid = client.post("/api/v1/auth/login/mfa", json={
        "email": "mfa-verify@example.com",
        "password": "Password123!",
        "otp": wrong_code,
        "platform": "legal_web",
    })
    assert invalid.status_code == 400

    verified = client.post("/api/v1/auth/login/mfa", json={
        "email": "mfa-verify@example.com",
        "password": "Password123!",
        "otp": delivered[0][1],
        "platform": "legal_web",
    })
    assert verified.status_code == 200, verified.text
    assert verified.json()["access_token"] and verified.json()["refresh_token"]

    reused = client.post("/api/v1/auth/login/mfa", json={
        "email": "mfa-verify@example.com",
        "password": "Password123!",
        "otp": delivered[0][1],
        "platform": "legal_web",
    })
    assert reused.status_code == 400


def test_staff_login_limits_verification_code_resends(client, db, monkeypatch):
    from app.api.v1 import auth

    _make_user(db, "mfa-limited@example.com")
    monkeypatch.setattr(auth, "_mfa_required_for_user", lambda _user: True)
    monkeypatch.setattr(auth, "_send_mfa_email", lambda _destination, _code: True)

    request = {
        "email": "mfa-limited@example.com",
        "password": "Password123!",
        "platform": "legal_web",
    }
    for _ in range(auth.OTP_RATE_LIMIT):
        assert client.post("/api/v1/auth/login", json=request).status_code == 200

    limited = client.post("/api/v1/auth/login", json=request)
    assert limited.status_code == 429


def test_send_mfa_email_uses_configured_smtp(monkeypatch):
    from app.api.v1 import auth

    sent_messages = []

    class FakeSmtp:
        def __init__(self, host, port, timeout):
            assert (host, port, timeout) == ("smtp.test", 587, 10)

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def starttls(self, context):
            assert context is not None

        def login(self, _username, _password):
            pass

        def send_message(self, message):
            sent_messages.append(message)
            return {}

    monkeypatch.setattr(auth, "SMTP_HOST", "smtp.test")
    monkeypatch.setattr(auth, "SMTP_PORT", 587)
    monkeypatch.setattr(auth, "SMTP_USER", "mailer")
    monkeypatch.setattr(auth, "SMTP_PASSWORD", "test-password")
    monkeypatch.setattr(auth.smtplib, "SMTP", FakeSmtp)

    assert auth._send_mfa_email("user@example.com", "123456") is True
    assert sent_messages[0]["To"] == "user@example.com"
    assert "123456" in sent_messages[0].get_content()


def test_me_requires_token(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401


def test_me_with_token(client, db):
    _make_user(db, "me@example.com")
    login = client.post("/api/v1/auth/login", json={
        "email": "me@example.com", "password": "Password123!",
    }).json()
    response = client.get("/api/v1/auth/me", headers={
        "Authorization": f"Bearer {login['access_token']}"
    })
    assert response.status_code == 200, response.text
    assert response.json()["email"] == "me@example.com"


def test_refresh_rotation(client, db):
    _make_user(db, "refresh@example.com")
    login = client.post("/api/v1/auth/login", json={
        "email": "refresh@example.com", "password": "Password123!",
    }).json()
    refreshed = client.post("/api/v1/auth/refresh", json={
        "refresh_token": login["refresh_token"]
    })
    assert refreshed.status_code == 200, refreshed.text
    reuse = client.post("/api/v1/auth/refresh", json={
        "refresh_token": login["refresh_token"]
    })
    assert reuse.status_code == 401


def test_expired_access_token_recovers_via_refresh(client, db):
    """The flow the frontend interceptor depends on: expired access -> 401,
    refresh -> 200 (rotated), new access -> /auth/me 200."""
    from datetime import datetime, timedelta, timezone

    from jose import jwt as jose_jwt

    from app.core.config import SECRET_KEY

    _make_user(db, "expired@example.com")
    login = client.post("/api/v1/auth/login", json={
        "email": "expired@example.com", "password": "Password123!",
    }).json()
    claims = jose_jwt.get_unverified_claims(login["access_token"])
    expired = jose_jwt.encode(
        {**claims, "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
        SECRET_KEY, algorithm="HS256",
    )
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert r.status_code == 401
    refreshed = client.post("/api/v1/auth/refresh", json={"refresh_token": login["refresh_token"]})
    assert refreshed.status_code == 200, refreshed.text
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"})
    assert r.status_code == 200, r.text


def test_rotation_keeps_prior_access_valid_but_consumes_refresh(client, db):
    """Rotation must not instantly kill the previous access token (concurrent
    tabs/requests), while the used refresh token stays single-use and logout
    still revokes access immediately."""
    _make_user(db, "rotate@example.com")
    login = client.post("/api/v1/auth/login", json={
        "email": "rotate@example.com", "password": "Password123!",
    }).json()
    refreshed = client.post("/api/v1/auth/refresh", json={"refresh_token": login["refresh_token"]})
    assert refreshed.status_code == 200, refreshed.text
    new = refreshed.json()
    # Previous access token still works until its own expiry.
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {login['access_token']}"})
    assert r.status_code == 200, r.text
    # Used refresh token cannot be replayed.
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": login["refresh_token"]})
    assert r.status_code == 401
    # Chain: the new refresh token works.
    again = client.post("/api/v1/auth/refresh", json={"refresh_token": new["refresh_token"]})
    assert again.status_code == 200, again.text
    # Logout with the newest access token kills it immediately.
    r = client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {again.json()['access_token']}"})
    assert r.status_code == 204, r.text
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {again.json()['access_token']}"})
    assert r.status_code == 401


def test_otp_rate_limit(client, db):
    for i in range(4):
        response = client.post("/api/v1/auth/otp/request", json={
            "destination": "client@example.com", "purpose": "login",
        })
        if i < 3:
            assert response.status_code == 200
        else:
            assert response.status_code == 429


def test_login_rate_limit(client, db):
    """Repeated failed logins from one IP are throttled (10 per 5 minutes)."""
    _make_user(db, "ratelimited@example.com")
    for i in range(11):
        response = client.post("/api/v1/auth/login", json={
            "email": "ratelimited@example.com", "password": "wrong-password",
        })
        if i < 10:
            assert response.status_code == 401, response.text
        else:
            assert response.status_code == 429, response.text
            assert "Too many login attempts" in response.text
