"""LiveKit-backed meetings (/api/v1/meetings).

Reuses the existing ``Meeting``/``MeetingParticipant`` models, the existing
JWT/session authentication (``get_current_user``), the ``meetings.manage``
permission and tenant isolation via ``CurrentUser.institution_ids``.
The legacy ``/collaboration/meetings`` endpoints keep working unchanged.

Security invariants:
- Room names are generated on the server (opaque, no case/title data) and are
  never accepted from the client.
- ``LIVEKIT_API_SECRET`` never leaves the server; only short-lived,
  room-scoped participant tokens are returned, and tokens are never stored.
- Every endpoint checks tenant membership; cross-tenant meetings are 404.
- Only institution staff holding ``meetings.manage`` may host/cancel (the
  CLIENT role also carries ``meetings.manage`` for calendar visibility, so
  hosting additionally requires an active staff profile).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import (
    CurrentUser, can_access_case, get_accessible_case, get_current_user,
    require_approved_institution, write_audit,
)
from app.core.permissions import has_permission
from app.api.v1.finance import enforce_feature
from app.models.entities import Case, Client, Meeting, MeetingParticipant, Staff, User
from app.schemas import MeetingCreateRequest, MeetingJoinRequest, MeetingJoinResponse, MeetingOut
from app.services.livekit import create_participant_token, generate_room_name, livekit_configured, missing_config_names, token_ttl

router = APIRouter(prefix="/meetings", tags=["Meetings"])

MAX_DURATION = timedelta(hours=12)
PAST_GRACE = timedelta(minutes=5)


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #

def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _is_host(meeting: Meeting, current: CurrentUser) -> bool:
    return current.id in {meeting.host_id, meeting.created_by}


def _participant(meeting: Meeting, current: CurrentUser) -> MeetingParticipant | None:
    for p in meeting.participants or []:
        if p.user_id == current.id:
            return p
    return None


def _can_view(db: Session, meeting: Meeting, current: CurrentUser) -> bool:
    if current.is_superadmin:
        return True
    if meeting.institution_id not in current.institution_ids:
        return False
    if _is_host(meeting, current):
        return True
    participant = _participant(meeting, current)
    if participant:  # incl. Declined: invitees may view their invitation
        return True
    if meeting.case_id:
        case = db.query(Case).filter(Case.id == meeting.case_id).first()
        if case and can_access_case(db, case, current):
            if current.is_client:
                return True
            if current.is_staff and has_permission(current.role_codes, "meetings.manage"):
                return True
    if current.is_staff and has_permission(current.role_codes, "meetings.manage"):
        return True
    return False


def _can_join(db: Session, meeting: Meeting, current: CurrentUser) -> bool:
    if current.is_superadmin:
        return True
    if meeting.institution_id not in current.institution_ids:
        return False
    if _is_host(meeting, current):
        return True
    participant = _participant(meeting, current)
    if participant:
        return participant.status != "Declined"
    if meeting.case_id:
        case = db.query(Case).filter(Case.id == meeting.case_id).first()
        if case and can_access_case(db, case, current):
            if current.is_client:
                return True
            if current.is_staff and has_permission(current.role_codes, "meetings.manage"):
                return True
        return False
    return bool(
        current.is_staff and has_permission(current.role_codes, "meetings.manage")
    )


def _can_manage(meeting: Meeting, current: CurrentUser) -> bool:
    if current.is_superadmin or _is_host(meeting, current):
        return True
    return bool(
        current.is_staff
        and has_permission(current.role_codes, "meetings.manage")
        and meeting.institution_id in current.institution_ids
    )


def _require_host(current: CurrentUser) -> None:
    """Only authorized hosts (institution staff with meetings.manage) may
    create/manage meetings. Clients cannot host, even though their role
    carries calendar visibility permissions."""
    if current.is_superadmin:
        return
    if not current.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account cannot host meetings. Only institution staff (legal officials) may create meetings; clients and other account types can join meetings they are invited to.",
        )
    if not has_permission(current.role_codes, "meetings.manage"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your role does not include permission to create meetings (meetings.manage). Ask an institution administrator if you should have this permission.",
        )


def _load_meeting(db: Session, meeting_id: UUID) -> Meeting:
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


def _get_viewable_meeting(db: Session, meeting_id: UUID, current: CurrentUser) -> Meeting:
    meeting = _load_meeting(db, meeting_id)
    # 404 (not 403) across tenants / for non-participants: do not leak existence.
    if not _can_view(db, meeting, current):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


def _serialize(meeting: Meeting, current: CurrentUser) -> dict:
    return {
        "id": meeting.id,
        "institution_id": meeting.institution_id,
        "case_id": meeting.case_id,
        "title": meeting.title,
        "description": meeting.description,
        "room_name": meeting.room_name,
        "host_id": meeting.host_id or meeting.created_by,
        "created_by": meeting.created_by,
        "scheduled_start": meeting.starts_at,
        "scheduled_end": meeting.ends_at,
        "starts_at": meeting.starts_at,
        "ends_at": meeting.ends_at,
        "location": meeting.location,
        "status": meeting.status or "scheduled",
        "is_host": _is_host(meeting, current),
        "participants": [
            {
                "user_id": p.user_id,
                "status": p.status,
                "full_name": getattr(p.user, "full_name", None) if p.user else None,
                "email": getattr(p.user, "email", None) if p.user else None,
            }
            for p in (meeting.participants or [])
        ],
        "created_at": meeting.created_at,
        "updated_at": getattr(meeting, "updated_at", None),
    }


def _validate_schedule(payload: MeetingCreateRequest) -> tuple[datetime, datetime]:
    now = datetime.now(timezone.utc)
    if payload.instant:
        start = now
        end = _utc(payload.resolved_end()) if payload.resolved_end() else start + timedelta(minutes=60)
    else:
        raw_start, raw_end = payload.resolved_start(), payload.resolved_end()
        if not raw_start or not raw_end:
            raise HTTPException(
                status_code=422,
                detail="scheduled_start and scheduled_end are required (or set instant=true for 'Meet now')",
            )
        start, end = _utc(raw_start), _utc(raw_end)
        if start < now - PAST_GRACE:
            raise HTTPException(status_code=422, detail="scheduled_start must not be in the past")
    if end <= start:
        raise HTTPException(status_code=422, detail="scheduled_end must be after scheduled_start")
    if end - start > MAX_DURATION:
        raise HTTPException(status_code=422, detail="Meeting duration must not exceed 12 hours")
    return start, end


def _user_in_institution(db: Session, user_id: UUID, institution_id: UUID) -> User | None:
    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        return None
    staff = db.query(Staff).filter(
        Staff.user_id == user_id, Staff.institution_id == institution_id, Staff.is_active == True,  # noqa: E712
    ).first()
    if staff:
        return user
    client = db.query(Client).filter(
        Client.user_id == user_id, Client.institution_id == institution_id,
    ).first()
    return user if client else None


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #

@router.post("/", response_model=MeetingOut, status_code=status.HTTP_201_CREATED)
def create_meeting(
    payload: MeetingCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    _require_host(current)
    case = get_accessible_case(db, payload.case_id, current) if payload.case_id else None

    institution_id = payload.institution_id or (case.institution_id if case else None)
    if institution_id is None:
        institution_id = current.institution_ids[0] if current.institution_ids else None
    if institution_id is None:
        raise HTTPException(status_code=400, detail="institution_id is required")
    if not current.is_superadmin and institution_id not in current.institution_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-institution access denied")
    if case and case.institution_id != institution_id:
        raise HTTPException(status_code=422, detail="Case does not belong to the specified institution")

    require_approved_institution(db, current)
    enforce_feature(db, institution_id, "meetings")
    starts_at, ends_at = _validate_schedule(payload)

    # The host may not double-book themselves (institution-wide blocking, as in
    # the legacy endpoint, would prevent legitimate parallel meetings).
    conflict = db.query(Meeting).filter(
        Meeting.status != "cancelled",  # noqa: E712
        Meeting.starts_at < ends_at,
        Meeting.ends_at > starts_at,
    ).filter(
        (Meeting.host_id == current.id) | (Meeting.created_by == current.id)
    ).first()
    if conflict:
        raise HTTPException(status_code=409, detail=f"You already have a meeting at that time: {conflict.title}")

    participant_ids: list[UUID] = []
    for user_id in payload.participant_ids or []:
        if user_id != current.id and user_id not in participant_ids:
            if not _user_in_institution(db, user_id, institution_id):
                raise HTTPException(status_code=422, detail=f"Participant {user_id} does not belong to this institution")
            participant_ids.append(user_id)
    # Case meetings: the case client is invited automatically so they can join.
    if case and case.client_id:
        client_row = db.query(Client).filter(Client.id == case.client_id).first()
        if client_row and client_row.user_id != current.id and client_row.user_id not in participant_ids:
            participant_ids.append(client_row.user_id)

    meeting = Meeting(
        institution_id=institution_id,
        case_id=payload.case_id,
        title=payload.title.strip(),
        description=payload.description,
        starts_at=starts_at,
        ends_at=ends_at,
        location=payload.location,
        meeting_url=None,  # LiveKit rooms are joined in-app; no external URL.
        room_name=generate_room_name(),
        status="scheduled",
        host_id=current.id,
        created_by=current.id,
    )
    db.add(meeting)
    db.flush()
    db.add(MeetingParticipant(meeting_id=meeting.id, user_id=current.id, status="Accepted"))
    for user_id in participant_ids:
        db.add(MeetingParticipant(meeting_id=meeting.id, user_id=user_id, status="Invited"))
    write_audit(db, current, "MEETING_CREATED", request, "meeting", meeting.id,
                details={"status": "scheduled", "participant_count": len(participant_ids) + 1})
    db.commit()
    db.refresh(meeting)
    return _serialize(meeting, current)


@router.get("/", response_model=list[MeetingOut])
def list_meetings(
    upcoming_only: bool = False,
    meeting_status: str | None = Query(default=None, alias="status"),
    institution_id: UUID | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    query = db.query(Meeting)
    if current.is_superadmin:
        if institution_id:
            query = query.filter(Meeting.institution_id == institution_id)
    else:
        query = query.filter(Meeting.institution_id.in_(current.institution_ids))
        if institution_id and institution_id in current.institution_ids:
            query = query.filter(Meeting.institution_id == institution_id)
    if meeting_status:
        query = query.filter(Meeting.status == meeting_status)
    now = datetime.now(timezone.utc)
    if upcoming_only:
        query = query.filter(Meeting.status != "cancelled", Meeting.ends_at >= now)  # noqa: E712
    meetings = query.order_by(Meeting.starts_at.asc()).limit(200).all()
    return [_serialize(m, current) for m in meetings if _can_view(db, m, current)]


@router.get("/{meeting_id}", response_model=MeetingOut)
def get_meeting(
    meeting_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    return _serialize(_get_viewable_meeting(db, meeting_id, current), current)


@router.post("/{meeting_id}/join", response_model=MeetingJoinResponse)
def join_meeting(
    meeting_id: UUID,
    payload: MeetingJoinRequest | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    meeting = _load_meeting(db, meeting_id)
    if not _can_view(db, meeting, current):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if (meeting.status or "scheduled") == "cancelled":
        raise HTTPException(status_code=409, detail="This meeting has been cancelled")
    if (meeting.status or "scheduled") == "completed":
        raise HTTPException(status_code=409, detail="This meeting has already ended")
    if not _can_join(db, meeting, current):
        if _participant(meeting, current):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You declined this meeting invitation")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to join this meeting. Ask the host for an invitation.",
        )
    if not livekit_configured():
        # Genuine server-side configuration failure (auth/404/403 already passed
        # above). Names only — never values — and the service logs the same.
        raise HTTPException(
            status_code=503,
            detail=f"Video meetings are not configured on this server (missing: {', '.join(missing_config_names())}).",
        )

    # Backfill legacy (/collaboration) meetings on first join.
    if not meeting.room_name:
        meeting.room_name = generate_room_name()
    if not meeting.host_id:
        meeting.host_id = meeting.created_by
    is_host = _is_host(meeting, current)

    token, expires_at = create_participant_token(
        room_name=meeting.room_name,
        identity=str(current.id),
        name=current.full_name,
        metadata={
            "user_id": str(current.id),
            "full_name": current.full_name,
            "role": current.role_codes[0] if current.role_codes else None,
            "is_host": is_host,
            "institution_id": str(meeting.institution_id),
        },
        is_host=is_host,
        ttl=token_ttl(meeting),
    )
    if (meeting.status or "scheduled") == "scheduled":
        meeting.status = "live"
    write_audit(db, current, "MEETING_JOINED", request, "meeting", meeting.id,
                details={"is_host": is_host})
    db.commit()
    return {
        "token": token,
        "url": _livekit_url(),
        "room_name": meeting.room_name,
        "meeting_id": meeting.id,
        "participant_identity": str(current.id),
        "participant_name": current.full_name,
        "is_host": is_host,
        "expires_at": expires_at,
    }


def _livekit_url() -> str:
    from app.core import config
    return config.LIVEKIT_URL or ""


@router.post("/{meeting_id}/cancel", response_model=MeetingOut)
def cancel_meeting(
    meeting_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    meeting = _load_meeting(db, meeting_id)
    if not current.is_superadmin and meeting.institution_id not in current.institution_ids:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not _can_manage(meeting, current):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host or an authorized meeting manager may cancel this meeting")
    if (meeting.status or "scheduled") == "cancelled":
        return _serialize(meeting, current)  # idempotent
    if (meeting.status or "scheduled") == "completed":
        raise HTTPException(status_code=409, detail="This meeting has already ended and cannot be cancelled")
    meeting.status = "cancelled"
    write_audit(db, current, "MEETING_CANCELLED", request, "meeting", meeting.id,
                details={"status": "cancelled"})
    db.commit()
    db.refresh(meeting)
    return _serialize(meeting, current)
