# Security Module

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from jose import JWTError, jwt
from fastapi import HTTPException, Request
from fastapi.security import OAuth2PasswordBearer

from .config import (
    SECRET_KEY,
    ALGORITHM,
    ACCESS_TOKEN_EXPIRE_MINUTES,
    REFRESH_TOKEN_EXPIRE_DAYS,
)

# Password hasher using Argon2id
password_hasher = PasswordHasher()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash using Argon2id."""
    try:
        password_hasher.verify(hashed_password, plain_password)
        return True
    except (InvalidHashError, VerificationError, VerifyMismatchError):
        return False


def get_password_hash(password: str) -> str:
    """Generate an Argon2id hash for a password."""
    return password_hasher.hash(password)


# JWT Token Functions


def create_access_token(
    subject: str | dict,
    expires_minutes: int | None = None,
) -> str:
    """Create a JWT access token."""
    if isinstance(subject, dict):
        to_encode = subject.copy()
    else:
        to_encode = {"sub": subject}

    expires_delta = (
        timedelta(minutes=expires_minutes or ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    expire = datetime.now(timezone.utc) + expires_delta

    to_encode.update({"exp": expire, "iat": datetime.now(timezone.utc)})

    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def create_refresh_token(subject: str) -> str:
    """Create a JWT refresh token with rotation."""
    expires_delta = timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    expire = datetime.now(timezone.utc) + expires_delta

    to_encode = {
        "sub": subject,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
        "type": "refresh",
        "jti": str(uuid.uuid4()),
    }

    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> dict:
    """Decode and validate a JWT token."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError as e:
        raise HTTPException(
            status_code=401,
            detail=f"Could not validate credentials: {str(e)}",
        )


# Rate Limiting Functions


class LoginRateLimiter:
    """Rate limiter for login attempts."""

    def __init__(self, max_attempts: int = 5, window_minutes: int = 1):
        self.max_attempts = max_attempts
        self.window_minutes = window_minutes
        self.attempts = {}  # ip -> list of timestamps

    def is_allowed(self, ip: str) -> bool:
        """Check if the IP is allowed to attempt login."""
        from fastapi import Request
        from .security import get_client_ip

        now = datetime.now(timezone.utc)
        window_start = now - timedelta(minutes=self.window_minutes)

        # Clean old attempts
        if ip in self.attempts:
            self.attempts[ip] = [
                ts
                for ts in self.attempts[ip]
                if ts > window_start
            ]

        attempt_count = len(self.attempts.get(ip, []))

        if attempt_count >= self.max_attempts:
            return False

        self.attempts.setdefault(ip, []).append(now)
        return True

    def reset(self, ip: str):
        """Reset attempt counter for IP."""
        self.attempts.pop(ip, None)


class OTPRateLimiter:
    """Rate limiter for OTP requests."""

    def __init__(self, max_requests: int = 3, window_minutes: int = 60):
        self.max_requests = max_requests
        self.window_minutes = window_minutes
        self.requests = {}  # email/phone -> list of timestamps

    def is_allowed(self, key: str) -> bool:
        """Check if the key is allowed to request OTP."""
        now = datetime.now(timezone.utc)
        window_start = now - timedelta(minutes=self.window_minutes)

        if key in self.requests:
            self.requests[key] = [
                ts
                for ts in self.requests[key]
                if ts > window_start
            ]

        request_count = len(self.requests.get(key, []))

        if request_count >= self.max_requests:
            return False

        self.requests.setdefault(key, []).append(now)
        return True


# IP Extraction


def get_client_ip(request: Request) -> str:
    """Extract client IP from request, considering proxies."""
    # Check for forwarded IP headers (behind proxy/load balancer)
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        ip = forwarded_for.split(",")[0].strip()
    else:
        ip = request.client.host if request.client else "unknown"

    # Check for real IP header
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip

    return ip


# Security Headers Middleware


async def security_headers_middleware(request: Request, call_next):
    """Add security headers to every response."""
    response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

    # Content Security Policy
    csp = (
        "default-src 'self; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "connect-src 'self'; "
        "font-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'"
    )
    response.headers["Content-Security-Policy"] = csp

    return response


# CSRF Protection


def generate_csrf_token() -> str:
    """Generate a CSRF token."""
    return secrets.token_urlsafe(32)


def validate_csrf_token(token: str, session_token: str) -> bool:
    """Validate a CSRF token against session token."""
    return secrets.compare_digest(token, session_token)