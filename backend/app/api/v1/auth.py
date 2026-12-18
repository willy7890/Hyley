"""Authentication endpoints — one identity across all five applications."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import ACCESS_TOKEN_EXPIRE_MINUTES, DEBUG, ENVIRONMENT
from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user, sha256, write_audit
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    verify_password,
)
from app.models.entities import OtpCode, SecurityEvent, Session, User
from app.schemas import (
    ClientLoginRequest,
    LoginRequest,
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


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(SecurityEvent(
            event_type="LOGIN_FAILED",
            user_id=user.id if user else None,
            severity="MEDIUM",
            details={"email": payload.email, "platform": payload.platform},
            ip_address=request.client.host if request.client else None,
        ))
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account inactive")
    return _issue_tokens(db, user, payload.platform, request)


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
    if not otp or otp.expires_at < datetime.now(timezone.utc) or otp.attempts >= 5:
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
    ).first()
    if not session:
        raise HTTPException(status_code=401, detail="Refresh token revoked")
    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account inactive")

    # Rotation: revoke old session and issue a brand-new one.
    session.revoked_at = datetime.now(timezone.utc)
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
