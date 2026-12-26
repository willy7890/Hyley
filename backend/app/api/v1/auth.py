"""Authentication endpoints — one identity across all five applications."""

from __future__ import annotations

import os
import secrets
import smtplib
import ssl
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    DEBUG,
    EMAIL_FROM,
    ENVIRONMENT,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USER,
)
from app.core.database import get_db
from app.core.deps import CurrentUser, _load_principal, get_current_user, sha256, write_audit
from app.core.security import (
    LoginRateLimiter,
    OTPRateLimiter,
    create_access_token,
    create_refresh_token,
    decode_token,
    get_client_ip,
    get_password_hash,
    verify_password,
)
from app.models.entities import OtpCode, SecurityEvent, Session, User
from app.schemas import (
    ClientLoginRequest,
    LoginRequest,
    MfaLoginRequest,
    MeResponse,
    OtpRequest,
    OtpVerifyRequest,
    PinSetRequest,
    RefreshRequest,
    TokenResponse,
    UserBrief,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

OTP_TTL_MINUTES = 10
OTP_RATE_LIMIT = 3  # per hour per destination
_login_limiter = LoginRateLimiter(max_attempts=10, window_minutes=5)
_otp_limiter = OTPRateLimiter(max_requests=5, window_minutes=60)


def _send_mfa_email(destination: str, code: str) -> bool:
    if not SMTP_HOST or SMTP_HOST.strip().lower() in {"smtp.example.com", "example.com"}:
        return False
    if bool(SMTP_USER) != bool(SMTP_PASSWORD):
        raise HTTPException(status_code=503, detail="Email delivery is not configured correctly.")

    message = EmailMessage()
    message["Subject"] = "Your Hyley sign-in verification code"
    message["From"] = EMAIL_FROM
    message["To"] = destination
    message.set_content(
        f"Your Hyley sign-in verification code is {code}. "
        f"It expires in {OTP_TTL_MINUTES} minutes. Do not share this code."
    )

    try:
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(
                SMTP_HOST,
                SMTP_PORT,
                timeout=10,
                context=ssl.create_default_context(),
            ) as smtp:
                if SMTP_USER and SMTP_PASSWORD:
                    smtp.login(SMTP_USER, SMTP_PASSWORD)
                refused = smtp.send_message(message)
        else:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as smtp:
                smtp.starttls(context=ssl.create_default_context())
                if SMTP_USER and SMTP_PASSWORD:
                    smtp.login(SMTP_USER, SMTP_PASSWORD)
                refused = smtp.send_message(message)
        if refused:
            raise smtplib.SMTPRecipientsRefused(refused)
    except (OSError, smtplib.SMTPException) as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not deliver the verification code. Please try again later.",
        ) from exc
    return True


def _find_login_user(db: Session, identifier: str) -> User | None:
    return db.query(User).filter(
        or_(User.email == identifier, User.phone == identifier)
    ).first()


def _issue_tokens(db: Session, user: User, platform: str, request: Request) -> TokenResponse:
    jti = str(uuid4())
    access = create_access_token(
        {
            "sub": str(user.id),
            "jti": jti,
            "platform": platform,
            "roles": [s.role.code for s in (user.staff_profile or []) if s.is_active],
        }
    )
    refresh = create_refresh_token(str(user.id))
    db.add(Session(
        user_id=user.id,
        access_jti=jti,
        refresh_token_hash=sha256(refresh),
        platform=platform,
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
        expires_at=datetime.now(timezone.utc) + timedelta(days=30),
    ))
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def _is_staff_or_admin_user(user: User) -> bool:
    if user.is_superadmin or (getattr(user, "system_admin_role_code", None)):
        return True
    for s in (user.staff_profile or []):
        if s.is_active:
            return True
    return False


def _mfa_required_for_user(user: User) -> bool:
    if ENVIRONMENT == "test":
        return False
    if os.getenv("MFA_ENFORCE", "true").lower() != "true":
        return False
    return _is_staff_or_admin_user(user)


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    if not _login_limiter.is_allowed(f"login:{ip}"):
        raise HTTPException(status_code=429, detail="Too many login attempts. Please try again later.")
    user = _find_login_user(db, payload.email)
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(SecurityEvent(
            event_type="LOGIN_FAILED",
            user_id=user.id if user else None,
            severity="MEDIUM",
            details={"email": payload.email, "platform": payload.platform},
            ip_address=ip,
        ))
        write_audit(db, None, "LOGIN_FAILED", request, "user", user.id if user else None,
                    details={"email": payload.email, "platform": payload.platform}, status="failure")
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account inactive")
    # Accounts with no active workspace membership (e.g. an institution
    # registration still pending verification, whose staff row stays inactive
    # until approval) cannot sign in yet. Fail clearly with 403 instead of
    # issuing tokens that every workspace then rejects with the same 403.
    _roles, _, _, _ = _load_principal(db, user)
    if not _roles:
        raise HTTPException(status_code=403, detail={
            "code": "ACCOUNT_PENDING_VERIFICATION",
            "message": "Your institution registration is pending verification. Your administrator account activates once the institution is approved — please sign in again after approval.",
        })

    # SRS 11.1: Staff/Admin MFA (credentials + OTP). Clients use CRN+OTP/PIN flow.
    if _mfa_required_for_user(user):
        since = datetime.now(timezone.utc) - timedelta(hours=1)
        recent_challenges = db.query(OtpCode).filter(
            OtpCode.destination == user.email,
            OtpCode.purpose == "mfa_login",
            OtpCode.created_at >= since,
        ).count()
        if recent_challenges >= OTP_RATE_LIMIT:
            raise HTTPException(status_code=429, detail="Too many verification codes requested. Please try again later.")

        code = f"{secrets.randbelow(1_000_000):06d}"
        db.add(OtpCode(
            destination=user.email,
            code_hash=sha256(code),
            purpose="mfa_login",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES),
        ))
        db.add(SecurityEvent(event_type="MFA_CHALLENGE_ISSUED", user_id=user.id, severity="LOW",
                             details={"platform": payload.platform}, ip_address=get_client_ip(request)))
        email_sent = _send_mfa_email(user.email, code)
        if not email_sent and not (DEBUG and ENVIRONMENT == "development"):
            raise HTTPException(
                status_code=503,
                detail="Email delivery is not configured. Contact your administrator.",
            )
        db.commit()
        result = {
            "mfa_required": True,
            "message": "MFA verification required. Submit OTP to /api/v1/auth/login/mfa.",
            "destination_hint": f"{user.email[:1]}***@{user.email.rsplit('@', 1)[-1]}",
            "expires_in": OTP_TTL_MINUTES * 60,
        }
        if DEBUG and ENVIRONMENT == "development":
            result["dev_code"] = code
        return result

    tokens = _issue_tokens(db, user, payload.platform, request)
    db.add(SecurityEvent(event_type="LOGIN_SUCCESS", user_id=user.id, severity="LOW",
                         details={"platform": payload.platform}, ip_address=get_client_ip(request)))
    db.commit()
    return tokens


@router.post("/login/mfa")
def login_mfa(payload: MfaLoginRequest, request: Request, db: Session = Depends(get_db)):
    """Complete staff/admin MFA login (SRS 11.1)."""
    ip = get_client_ip(request)
    if not _login_limiter.is_allowed(f"mfa:{ip}"):
        raise HTTPException(status_code=429, detail="Too many login attempts. Please try again later.")
    user = _find_login_user(db, payload.email)
    if not user or not verify_password(payload.password, user.password_hash) or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not _is_staff_or_admin_user(user):
        raise HTTPException(status_code=403, detail="MFA login not applicable")
    _verify_otp(db, user.email, payload.otp, "mfa_login")
    tokens = _issue_tokens(db, user, payload.platform, request)
    db.add(SecurityEvent(event_type="LOGIN_SUCCESS_MFA", user_id=user.id, severity="LOW",
                         details={"platform": payload.platform}, ip_address=ip))
    db.commit()
    return tokens


@router.post("/otp/request")
def request_otp(payload: OtpRequest, request: Request, db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(hours=1)
    recent = db.query(OtpCode).filter(
        OtpCode.destination == payload.destination,
        OtpCode.created_at >= since,
    ).count()
    if recent >= OTP_RATE_LIMIT:
        raise HTTPException(status_code=429, detail="OTP rate limit exceeded")

    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(OtpCode(
        destination=payload.destination,
        code_hash=sha256(code),
        purpose=payload.purpose,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES),
    ))
    db.add(SecurityEvent(
        event_type="OTP_REQUESTED",
        severity="LOW",
        details={"destination": payload.destination, "purpose": payload.purpose},
        ip_address=request.client.host if request.client else None,
    ))
    db.commit()

    result = {"sent": True, "expires_in": OTP_TTL_MINUTES * 60}
    # In development without an email/SMS provider, expose the code so the
    # flow is testable. Production NEVER returns it.
    if DEBUG and ENVIRONMENT == "development":
        result["dev_code"] = code  # pragma: no cover
    return result


def _verify_otp(db: Session, destination: str, code: str, purpose: str) -> None:
    otp = db.query(OtpCode).filter(
        OtpCode.destination == destination,
        OtpCode.purpose == purpose,
        OtpCode.consumed_at.is_(None),
    ).order_by(OtpCode.created_at.desc()).first()
    otp_expires = otp.expires_at if otp else None
    if otp_expires is not None and otp_expires.tzinfo is None:
        otp_expires = otp_expires.replace(tzinfo=timezone.utc)
    if not otp or otp_expires < datetime.now(timezone.utc) or otp.attempts >= 5:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    if sha256(code) != otp.code_hash:
        otp.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid OTP")
    otp.consumed_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/otp/verify")
def verify_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    _verify_otp(db, payload.destination, payload.code, payload.purpose)
    return {"verified": True}


@router.post("/client/otp/request")
def request_client_otp(payload: OtpRequest, request: Request, db: Session = Depends(get_db)):
    """Initiate OTP challenge for a client CRN without account discovery (SRS 3.4)."""
    # Rate limit by destination/CRN identifier.
    since = datetime.now(timezone.utc) - timedelta(hours=1)
    recent = db.query(OtpCode).filter(OtpCode.destination == payload.destination, OtpCode.created_at >= since).count()
    if recent >= OTP_RATE_LIMIT:
        raise HTTPException(status_code=429, detail="Too many requests. Please try again later.")
    # Always respond generically; only create OTP if CRN exists.
    user = db.query(User).filter(User.crn == payload.destination).first()
    dev_code = None
    if user and user.client_profile and user.is_active:
        code = f"{secrets.randbelow(1_000_000):06d}"
        db.add(OtpCode(
            destination=payload.destination,
            code_hash=sha256(code),
            purpose="login",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES),
        ))
        db.add(SecurityEvent(event_type="CLIENT_OTP_REQUESTED", user_id=user.id, severity="LOW",
                             ip_address=request.client.host if request.client else None))
        dev_code = code
    else:
        db.add(SecurityEvent(event_type="CLIENT_OTP_REQUESTED_UNKNOWN", severity="LOW",
                             details={"destination_type": "crn"}, ip_address=request.client.host if request.client else None))
    db.commit()
    result = {"sent": True, "expires_in": OTP_TTL_MINUTES * 60}
    if DEBUG and ENVIRONMENT == "development" and dev_code:
        result["dev_code"] = dev_code
    return result


@router.post("/client/login", response_model=TokenResponse)
def client_login(payload: ClientLoginRequest, request: Request, db: Session = Depends(get_db)):
    """CRN + OTP (+ optional PIN) login for ordinary clients. Generic errors prevent account discovery."""
    user = db.query(User).filter(User.crn == payload.crn).first()
    if not user or not user.client_profile or not user.is_active:
        # Perform dummy verification work to reduce timing/oracle differences.
        dummy = OtpCode(destination=payload.crn, code_hash=sha256("000000"), purpose="login",
                        expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
        _ = dummy
        raise HTTPException(status_code=401, detail="Authentication failed")
    _verify_otp(db, payload.crn, payload.otp, "login")
    if user.pin_hash:
        if not payload.pin or not verify_password(payload.pin, user.pin_hash):
            raise HTTPException(status_code=401, detail="Authentication failed")
    return _issue_tokens(db, user, payload.platform, request)


@router.post("/pin", status_code=204)
def set_pin(payload: PinSetRequest, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    user = db.query(User).filter(User.id == current.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.pin_hash = get_password_hash(payload.pin)
    db.commit()
    return None


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, request: Request, db: Session = Depends(get_db)):
    try:
        claims = decode_token(payload.refresh_token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    if claims.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Not a refresh token")

    session = db.query(Session).filter(
        Session.refresh_token_hash == sha256(payload.refresh_token),
        Session.revoked_at.is_(None),
        Session.rotated_at.is_(None),
    ).first()
    if not session:
        raise HTTPException(status_code=401, detail="Refresh token revoked")
    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account inactive")

    # Rotation: consume this refresh token (single-use) and issue a brand-new
    # session. Deliberately NOT revoked_at: the previous access token remains
    # valid until its own short expiry, so concurrent tabs/requests holding it
    # are not instantly rejected mid-flight when another caller rotates.
    # Logout and revoke-all still set revoked_at and kill access immediately.
    session.rotated_at = datetime.now(timezone.utc)
    db.commit()
    return _issue_tokens(db, user, session.platform, request)


@router.post("/logout", status_code=204)
def logout(current: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    session = db.query(Session).filter(Session.access_jti == current.jti).first()
    if session:
        session.revoked_at = datetime.now(timezone.utc)
        write_audit(db, current, "LOGOUT")
        db.commit()
    return None


@router.get("/me", response_model=MeResponse)
def me(current: CurrentUser = Depends(get_current_user)):
    return MeResponse(
        id=current.id,
        email=current.email,
        full_name=current.full_name,
        roles=current.role_codes,
        institution_ids=current.institution_ids,
        is_superadmin=current.is_superadmin,
        platform=current.platform,
    )

@router.get("/sessions")
def list_sessions(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    """List active sessions/devices for current user (SRS 7.9). No secrets returned."""
    rows = db.query(Session).filter(Session.user_id == current.id).order_by(Session.created_at.desc()).all()
    return [{
        "id": s.id,
        "platform": s.platform,
        "user_agent": s.user_agent,
        "ip_address": s.ip_address,
        "created_at": s.created_at,
        "expires_at": s.expires_at,
        "revoked_at": s.revoked_at,
        "rotated_at": s.rotated_at,
        "current": s.access_jti == current.jti,
    } for s in rows]


@router.post("/sessions/{session_id}/revoke", status_code=204)
def revoke_session(session_id: UUID, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    row = db.query(Session).filter(Session.id == session_id, Session.user_id == current.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    if row.revoked_at is None:
        row.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return None


@router.post("/sessions/revoke-all", status_code=204)
def revoke_all_sessions(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    db.query(Session).filter(Session.user_id == current.id, Session.revoked_at.is_(None)).update({"revoked_at": now})
    db.commit()
    return None
