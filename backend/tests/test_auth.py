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
