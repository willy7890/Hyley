"""Authentication and shared-identity tests."""

from app.models.entities import Role, Staff, User
from app.core.security import get_password_hash


def _make_user(db, email, crn=None, pin=None):
    user = User(
        email=email,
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
