"""Documents, chat, meetings, calendar and notifications."""

from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import (
    CurrentUser, can_access_case, get_accessible_case, get_current_user,
    institution_scope, require_approved_institution, require_permission, write_audit,
)
from app.api.v1.finance import enforce_feature, enforce_chat_mode, enforce_eoffice_storage, enforce_subscription_writable
from app.models.entities import (
    CalendarEvent, Case, CasePublicAccess, ChatMessage, ChatThread, Document, Meeting, MeetingParticipant,
    Notification, NotificationPreference,
)
from app.schemas import ChatMessageCreate, MeetingCreate, NotificationOut, Page

router = APIRouter(prefix="/collaboration", tags=["Collaboration"])

STORAGE_DIR = Path(__file__).resolve().parents[3] / "private_storage"
STORAGE_DIR.mkdir(exist_ok=True)
MAX_FILE_BYTES = 25 * 1024 * 1024
ALLOWED_MIME = {
    "application/pdf", "image/jpeg", "image/png",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
}


# --------------------------------------------------------------------------- #
# Documents (private storage, authorized access only)
# --------------------------------------------------------------------------- #

@router.get("/documents", response_model=Page)
def list_documents(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    case_id: UUID | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("documents.download")),
):
    query = db.query(Document)
    if not current.is_superadmin:
        query = query.filter(Document.institution_id.in_(current.institution_ids))
    if current.is_client:
        query = query.filter(Document.visibility == "client_visible")
        # Clients may only see documents linked to their own cases.
        query = query.filter(Document.case_id.isnot(None)).filter(
            Document.case.has(Case.client_id == current.client_id)
        )
    if case_id:
        case = get_accessible_case(db, case_id, current)
        query = query.filter(Document.case_id == case.id)
    total = query.count()
    items = query.order_by(Document.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return Page(items=[
        {
            "id": d.id, "title": d.title, "case_id": d.case_id,
            "mime_type": d.mime_type, "size_bytes": d.size_bytes,
            "visibility": d.visibility, "category": d.category,
            "created_at": d.created_at,
        }
        for d in items
    ], total=total, page=page, size=size)


@router.post("/documents/upload", response_model=dict, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    title: str = "Untitled document",
    case_id: UUID | None = None,
    visibility: str = "internal",
    category: str = "case_document",
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("documents.upload")),
):
    require_approved_institution(db, current)
    if visibility not in {"internal", "client_visible"}:
        raise HTTPException(status_code=422, detail="Invalid visibility")
    institution_id = current.institution_ids[0] if not current.institution_ids else None
    if not institution_id:
        raise HTTPException(status_code=400, detail="No institution context")
    if case_id:
        case = get_accessible_case(db, case_id, current)
        institution_id = case.institution_id

    # Read-only mode after subscription grace expiry blocks new uploads.
    enforce_subscription_writable(db, institution_id)
    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File too large (max 25MB)")
    if file.content_type not in ALLOWED_MIME:
        raise HTTPException(status_code=415, detail="Unsupported file type")

    key = f"{uuid.uuid4().hex}{Path(file.filename or 'file').suffix[:10]}"
    path = STORAGE_DIR / key
    path.write_bytes(content)
    checksum = hashlib.sha256(content).hexdigest()
    if category in {"library", "eoffice", "record"}:
        enforce_eoffice_storage(db, institution_id, len(content))

    doc = Document(
        institution_id=institution_id,
        case_id=case_id,
        uploader_id=current.id,
        title=title,
        storage_key=key,
        mime_type=file.content_type,
        size_bytes=len(content),
        checksum_sha256=checksum,
        visibility=visibility,
        category=category,
    )
    db.add(doc)
    write_audit(db, current, "DOCUMENT_UPLOADED", request, "document", doc.id,
                details={"title": title, "size": len(content)})
    db.commit()
    db.refresh(doc)
    return {"id": doc.id, "title": doc.title, "storage_key": key, "checksum_sha256": checksum}


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.institution_id not in current.institution_ids and not current.is_superadmin:
        raise HTTPException(status_code=403, detail="Cross-institution access denied")
    if doc.visibility == "internal" and (current.is_client or current.role_codes == ["VISITOR"]):
        raise HTTPException(status_code=403, detail="Document is confidential")
    if doc.case_id and doc.case and not can_access_case(db, doc.case, current):
        raise HTTPException(status_code=403, detail="Case access denied")

    path = STORAGE_DIR / doc.storage_key
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored object missing")
    write_audit(db, current, "DOCUMENT_DOWNLOADED", request, "document", doc.id,
                purpose_note="Authorized document access")
    db.commit()
    return FileResponse(path, media_type=doc.mime_type or "application/octet-stream", filename=doc.title)


# --------------------------------------------------------------------------- #
# Chat
# --------------------------------------------------------------------------- #

@router.post("/chat/messages", status_code=201)
def send_message(
    payload: ChatMessageCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("chat.use")),
):
    case = get_accessible_case(db, payload.case_id, current) if payload.case_id else None
    thread_id = payload.thread_id
    if thread_id:
        thread = _get_accessible_thread(db, thread_id, current)
        thread_id = thread.id
        if case and thread.case_id and thread.case_id != case.id:
            raise HTTPException(status_code=403, detail="Thread/case mismatch")
        is_external = bool(current.is_client) or payload.visibility == "published"
        enforce_chat_mode(db, thread.institution_id, is_external=is_external)
    else:
        institution_id = case.institution_id if case else (current.institution_ids[0] if current.institution_ids else None)
        if not institution_id:
            raise HTTPException(status_code=400, detail="No institution context")
        if not current.is_superadmin and institution_id not in current.institution_ids:
            raise HTTPException(status_code=403, detail="Cross-institution access denied")
        is_external = bool(current.is_client) or payload.visibility == "published"
        enforce_chat_mode(db, institution_id, is_external=is_external)
        thread = ChatThread(
            institution_id=institution_id,
            case_id=payload.case_id,
            title="Conversation",
        )
        db.add(thread)
        db.flush()
        thread_id = thread.id
    message = ChatMessage(
        thread_id=thread_id,
        sender_id=current.id,
        content=payload.content,
        document_id=payload.document_id,
        visibility=payload.visibility,
    )
    db.add(message)
    db.commit()
    return {"id": message.id, "thread_id": thread_id, "created_at": message.created_at}


@router.get("/chat/threads")
def list_threads(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    q = db.query(ChatThread)
    if current.is_superadmin:
        pass
    elif current.is_staff:
        q = q.filter(ChatThread.institution_id.in_(current.institution_ids))
    else:
        q = q.filter(ChatThread.participants.any(id=current.id))
    threads = q.order_by(ChatThread.created_at.desc()).limit(100).all()
    result = []
    for t in threads:
        last = db.query(ChatMessage).filter(ChatMessage.thread_id == t.id).order_by(ChatMessage.created_at.desc()).first()
        result.append({
            "id": t.id,
            "title": t.title or "Conversation",
            "case_id": t.case_id,
            "created_at": t.created_at,
            "last_message": last.content if last else None,
            "last_at": last.created_at if last else t.created_at,
        })
    return result


def _get_accessible_thread(db: Session, thread_id: UUID, current: CurrentUser) -> ChatThread:
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    if current.is_superadmin:
        return thread
    if current.is_staff:
        if thread.institution_id not in current.institution_ids:
            raise HTTPException(status_code=403, detail="Cross-institution access denied")
        return thread
    # Clients/visitors: must be participant or have case access.
    if any(u.id == current.id for u in thread.participants):
        return thread
    if thread.case_id:
        case = db.query(Case).filter(Case.id == thread.case_id).first()
        if case and can_access_case(db, case, current):
            return thread
    raise HTTPException(status_code=403, detail="Thread access denied")


@router.get("/chat/threads/{thread_id}/messages")
def thread_messages(
    thread_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    thread = _get_accessible_thread(db, thread_id, current)
    query = db.query(ChatMessage).filter(ChatMessage.thread_id == thread.id)
    if not (current.is_superadmin or current.is_staff):
        query = query.filter(ChatMessage.visibility == "published")
    return query.order_by(ChatMessage.created_at.asc()).limit(500).all()


# --------------------------------------------------------------------------- #
# Meetings & calendar
# --------------------------------------------------------------------------- #

@router.post("/meetings", status_code=201)
def create_meeting(
    payload: MeetingCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("meetings.manage")),
):
    require_approved_institution(db, current)
    institution_id = current.institution_ids[0] if current.institution_ids else None
    if payload.case_id:
        case = get_accessible_case(db, payload.case_id, current)
        institution_id = case.institution_id
    if institution_id:
        enforce_feature(db, institution_id, "meetings")
    # Institution-wide conflict detection (SRS/SDD meeting rules).
    conflict = db.query(Meeting).filter(
        Meeting.institution_id == current.institution_ids[0],
        Meeting.starts_at < payload.ends_at,
        Meeting.ends_at > payload.starts_at,
    ).first()
    if conflict:
        raise HTTPException(status_code=409, detail=f"Meeting conflicts with existing meeting: {conflict.title}")
    from app.services.livekit import generate_room_name
    meeting = Meeting(
        institution_id=current.institution_ids[0],
        case_id=payload.case_id,
        title=payload.title,
        description=payload.description,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        location=payload.location,
        meeting_url=payload.meeting_url,
        room_name=generate_room_name(),
        status="scheduled",
        host_id=current.id,
        created_by=current.id,
    )
    db.add(meeting)
    db.flush()
    for user_id in payload.participant_ids:
        db.add(MeetingParticipant(meeting_id=meeting.id, user_id=user_id))
    db.commit()
    return {"id": meeting.id}


@router.get("/meetings")
def list_meetings(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("meetings.manage")),
):
    query = db.query(Meeting)
    if not current.is_superadmin:
        query = query.filter(Meeting.institution_id.in_(current.institution_ids))
    return query.order_by(Meeting.starts_at.asc()).limit(200).all()


@router.get("/meetings/{meeting_id}/public-warning")
def meeting_public_warning(
    meeting_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("meetings.manage")),
):
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    if not current.is_superadmin and meeting.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    access = db.query(CasePublicAccess).filter(CasePublicAccess.case_id == meeting.case_id).first() if meeting.case_id else None
    enabled = bool(access and access.meetings_enabled)
    return {
        "meeting_id": meeting.id,
        "case_id": meeting.case_id,
        "public_participation_enabled": enabled,
        "warning": "This meeting is open to public participants." if enabled else None,
    }


@router.post("/meetings/{meeting_id}/start")
def start_meeting(
    meeting_id: UUID,
    payload: dict | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("meetings.manage")),
):
    """Start an online meeting. Enforces public-participation warning (SRS 7.1B)."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    if not current.is_superadmin and meeting.institution_id not in current.institution_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    access = db.query(CasePublicAccess).filter(CasePublicAccess.case_id == meeting.case_id).first() if meeting.case_id else None
    public_enabled = bool(access and access.meetings_enabled)
    ack = bool((payload or {}).get("ack_public_warning"))
    if public_enabled and not ack:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PUBLIC_MEETING_WARNING_ACK_REQUIRED",
                "message": "This meeting is open to public participants. Acknowledge the warning before starting.",
                "public_participation_enabled": True,
            },
        )
    if (meeting.status or "scheduled") == "scheduled":
        meeting.status = "live"
    write_audit(db, current, "MEETING_STARTED", request, "meeting", meeting.id,
                details={"public_participation_enabled": public_enabled, "ack_public_warning": ack})
    db.commit()
    return {"id": meeting.id, "started": True, "public_participation_enabled": public_enabled}


@router.get("/calendar")
def list_calendar(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    query = db.query(CalendarEvent)
    if not current.is_superadmin:
        query = query.filter(CalendarEvent.institution_id.in_(current.institution_ids))
    return query.order_by(CalendarEvent.starts_at.asc()).limit(200).all()


@router.get("/calendar/availability")
def calendar_availability(
    date_from: datetime,
    date_to: datetime,
    slot_minutes: int = Query(60, ge=15, le=480),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Return busy slots and available booking windows (SRS 2.3D).
    Availability is derived from institution calendar meetings; staff-specific
    availability rules are not yet modeled (documented assumption)."""
    if date_to <= date_from:
        raise HTTPException(status_code=422, detail="date_to must be after date_from")
    if (date_to - date_from).days > 31:
        raise HTTPException(status_code=422, detail="Range too large (max 31 days)")
    institution_id = current.institution_ids[0] if current.institution_ids else None
    if not institution_id and not current.is_superadmin:
        raise HTTPException(status_code=403, detail="No institution context")
    meeting_q = db.query(Meeting).filter(Meeting.starts_at < date_to, Meeting.ends_at > date_from)
    if not current.is_superadmin:
        meeting_q = meeting_q.filter(Meeting.institution_id == institution_id)
    meetings = meeting_q.order_by(Meeting.starts_at.asc()).all()
    busy = [{"starts_at": m.starts_at, "ends_at": m.ends_at, "title": "Busy"} for m in meetings]
    # Generate simple weekday slots 09:00-17:00 UTC in range; exclude conflicts.
    available = []
    cursor = date_from
    # normalize to hour boundary
    if cursor.minute or cursor.second or cursor.microsecond:
        cursor = cursor.replace(minute=0, second=0, microsecond=0)
    while cursor + timedelta(minutes=slot_minutes) <= date_to:
        slot_end = cursor + timedelta(minutes=slot_minutes)
        if cursor.weekday() < 5 and 9 <= cursor.hour < 17:
            conflict = any(m.starts_at < slot_end and m.ends_at > cursor for m in meetings)
            if not conflict:
                available.append({"starts_at": cursor, "ends_at": slot_end})
        cursor = slot_end
    return {"busy": busy, "available": available[:200], "slot_minutes": slot_minutes}


# --------------------------------------------------------------------------- #
# Notifications — messages never contain case details
# --------------------------------------------------------------------------- #

@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("notifications.view")),
):
    return db.query(Notification).filter(
        Notification.user_id == current.id
    ).order_by(Notification.created_at.desc()).limit(100).all()


@router.get("/notifications/unread-count")
def notifications_unread_count(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(require_permission("notifications.view")),
):
    count = db.query(Notification).filter(Notification.user_id == current.id, Notification.is_read == False).count()  # noqa: E712
    return {"unread_count": count}


@router.post("/notifications/read-all", status_code=204)
@router.patch("/notifications/read-all", status_code=204)
def notifications_read_all(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    db.query(Notification).filter(Notification.user_id == current.id, Notification.is_read == False).update({"is_read": True})  # noqa: E712
    db.commit()
    return None


@router.post("/notifications/{notification_id}/read", status_code=204)
def mark_read(
    notification_id: UUID,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id, Notification.user_id == current.id
    ).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    notification.is_read = True
    db.commit()
    return None

# --------------------------------------------------------------------------- #
# Notification preferences (SRS 12.1)
# --------------------------------------------------------------------------- #

from app.services.notifications import PREFERENCE_CATEGORIES, MANDATORY_CATEGORIES

@router.get("/notification-preferences")
def get_notification_preferences(db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    rows = db.query(NotificationPreference).filter(NotificationPreference.user_id == current.id).all()
    existing = {(r.category, r.channel): r.enabled for r in rows}
    # Return defaults for known categories/channels
    out = []
    for category in sorted(PREFERENCE_CATEGORIES | MANDATORY_CATEGORIES):
        for channel in ["in_app", "email", "sms"]:
            enabled = existing.get((category, channel), True)
            if category in MANDATORY_CATEGORIES:
                enabled = True
            out.append({"category": category, "channel": channel, "enabled": enabled, "mandatory": category in MANDATORY_CATEGORIES})
    return out


@router.put("/notification-preferences")
def put_notification_preferences(payload: dict, request: Request, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    items = payload.get("preferences") or []
    if not isinstance(items, list):
        raise HTTPException(status_code=422, detail="preferences list is required")
    updated = 0
    for item in items[:200]:
        category = (item.get("category") or "").strip()
        channel = (item.get("channel") or "").strip()
        enabled = bool(item.get("enabled", True))
        if category not in PREFERENCE_CATEGORIES and category not in MANDATORY_CATEGORIES:
            continue
        if channel not in {"in_app", "email", "sms"}:
            continue
        if category in MANDATORY_CATEGORIES:
            enabled = True  # cannot disable security/account-critical
        row = db.query(NotificationPreference).filter(
            NotificationPreference.user_id == current.id,
            NotificationPreference.category == category,
            NotificationPreference.channel == channel,
        ).first()
        if row:
            row.enabled = enabled
        else:
            db.add(NotificationPreference(user_id=current.id, category=category, channel=channel, enabled=enabled))
        updated += 1
    write_audit(db, current, "NOTIFICATION_PREFERENCES_UPDATED", request, "notification_preference", current.id, details={"updated": updated})
    db.commit()
    return {"status": "ok", "updated": updated}
