"""Test fixtures — isolated in-memory database, no production data."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Force a disposable test database before app import.
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.seed import seed_database
from app.main import app


@pytest.fixture(autouse=True)
def reset_rate_limiters():
    """Clear in-process login/OTP rate limiters between tests.

    The limiters are module-level singletons shared by the whole app process, so
    attempts made by one test would otherwise block the next test's login with a
    429. Production behaviour is unchanged; only the test session is reset.
    """
    from app.api.v1 import auth as auth_api

    auth_api._login_limiter.attempts.clear()
    auth_api._otp_limiter.requests.clear()
    yield
    auth_api._login_limiter.attempts.clear()
    auth_api._otp_limiter.requests.clear()


@pytest.fixture()
def engine():
    eng = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture()
def db(engine):
    Session = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    session = Session()
    seed_database(session)
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture()
def client(db):
    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
