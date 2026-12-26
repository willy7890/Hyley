# Core Configuration

import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
# Look for .env in the project root (2 levels up from app/core)
env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if env_path.exists():
    load_dotenv(dotenv_path=env_path)

# Base directory
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Environment
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
DEBUG = os.getenv("DEBUG", "True").lower() == "true"

# Security
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "30"))

def _normalize_database_url(url: str) -> str:
    """Normalize Render/Heroku-style postgres URLs for SQLAlchemy + psycopg2."""
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


# Database
DATABASE_URL = _normalize_database_url(
    os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/court")
)

# Redis
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

# S3 Storage
AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID")
AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY")
AWS_S3_BUCKET = os.getenv("AWS_S3_BUCKET")
AWS_S3_REGION = os.getenv("AWS_S3_REGION", "us-east-1")

# CORS
CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:3000"
).split(",")

# Payment Configuration
STRIPE_SECRET_KEY = os.getenv("STRIPE_SECRET_KEY")
STRIPE_WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET")
STRIPE_PUBLISHABLE_KEY = os.getenv("STRIPE_PUBLISHABLE_KEY")

# Email Configuration
SMTP_HOST = os.getenv("SMTP_HOST")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
EMAIL_FROM = os.getenv("EMAIL_FROM", "no-reply@courtplatform.com")

# Feature Flags
FEATURE_SMS_NOTIFICATIONS = os.getenv("FEATURE_SMS_NOTIFICATIONS", "False").lower() == "true"
FEATURE_PUSH_NOTIFICATIONS = os.getenv("FEATURE_PUSH_NOTIFICATIONS", "True").lower() == "true"
FEATURE_ENTERPRISE_FEATURES = os.getenv("FEATURE_ENTERPRISE_FEATURES", "False").lower() == "true"

# Case access sharing (SRS 7.1)
CASE_INVITE_EXPIRY_HOURS = int(os.getenv("CASE_INVITE_EXPIRY_HOURS", "72"))

# LiveKit (video meetings). LIVEKIT_API_SECRET is server-only: never expose it
# to the frontend. It is used solely to mint short-lived participant tokens.
# Super Administrator identity: only the account whose verified email matches
# SUPER_ADMIN_EMAIL (trimmed + lowercased) may use Super-Admin-only surfaces
# such as subscription payment verification. Never hardcode an email here.
def _clean_env(value: str | None) -> str | None:
    """Strip whitespace/surrounding quotes pasted in from hosting dashboards."""
    if value is None:
        return None
    value = value.strip().strip("\"'")
    return value or None


LIVEKIT_URL = _clean_env(os.getenv("LIVEKIT_URL"))
if LIVEKIT_URL:
    LIVEKIT_URL = LIVEKIT_URL.rstrip("/")
    # Dashboard values are sometimes pasted as https:// — LiveKit needs wss://.
    if LIVEKIT_URL.startswith("https://"):
        LIVEKIT_URL = "wss://" + LIVEKIT_URL[len("https://"):]
    elif LIVEKIT_URL.startswith("http://"):
        LIVEKIT_URL = "ws://" + LIVEKIT_URL[len("http://"):]
LIVEKIT_API_KEY = _clean_env(os.getenv("LIVEKIT_API_KEY"))
LIVEKIT_API_SECRET = _clean_env(os.getenv("LIVEKIT_API_SECRET"))
# Upper bound for a participant token lifetime, in seconds (default 2h, max 12h).
LIVEKIT_TOKEN_MAX_TTL_SECONDS = int(os.getenv("LIVEKIT_TOKEN_MAX_TTL_SECONDS", "7200"))

# Super Administrator identity (authorized provisioning only).
# The single account whose verified email matches SUPER_ADMIN_EMAIL receives
# SUPER_ADMIN privileges. Never hardcode an email here; normalize trim+lowercase.
# Legacy env names (SYSTEM_ADMIN_EMAIL / BOOTSTRAP_ADMIN_EMAIL) are accepted as
# fallbacks for existing deployments. When none is configured, no account is
# recognized as Super Admin (fail closed) and bootstrap provisioning is skipped.
SUPER_ADMIN_EMAIL = (
    _clean_env(os.getenv("SUPER_ADMIN_EMAIL"))
    or _clean_env(os.getenv("SYSTEM_ADMIN_EMAIL"))
    or _clean_env(os.getenv("BOOTSTRAP_ADMIN_EMAIL"))
    or ""
).lower()
SYSTEM_ADMIN_EMAIL = SUPER_ADMIN_EMAIL  # backwards-compatible alias
BOOTSTRAP_ADMIN_EMAIL = (_clean_env(os.getenv("BOOTSTRAP_ADMIN_EMAIL")) or SUPER_ADMIN_EMAIL or "").lower()
BOOTSTRAP_ADMIN_PASSWORD = os.getenv("BOOTSTRAP_ADMIN_PASSWORD") or None
BOOTSTRAP_ADMIN_FULL_NAME = (os.getenv("BOOTSTRAP_ADMIN_FULL_NAME") or "System Administrator").strip()
