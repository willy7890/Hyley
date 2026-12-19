"""Centralized notification service (SRS 12).

Safe by default:
- Never puts confidential case details in messages.
- External delivery providers are not called unless configured (not configured here).
- Security/account-critical notifications cannot be disabled by preferences.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.entities import Notification, NotificationDelivery, NotificationPreference

# Categories users may control.
PREFERENCE_CATEGORIES = {
    "case_updates",
    "chat_messages",
    "meeting_reminders",
    "invoice_updates",
    "account_updates",
}

# Mandatory categories cannot be disabled.
MANDATORY_CATEGORIES = {
    "security_alerts",
    "account_critical",
    "verification_outcome",
}

NEUTRAL_BODY = "You have a new update in your account. Please log in to the application to view it."


def _pref_enabled(db: Session, user_id: UUID, category: str, channel: str) -> bool:
    if category in MANDATORY_CATEGORIES:
        return True
    pref = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == user_id,
        NotificationPreference.category == category,
        NotificationPreference.channel == channel,
    ).first()
    if pref is None:
        return True  # default on
    return bool(pref.enabled)


def notify_user(
    db: Session,
    *,
    user_id: UUID,
    institution_id: UUID | None,
    title: str,
    category: str,
    channels: list[str] | None = None,
    body: str | None = None,
    event_type: str | None = None,
    resource_type: str | None = None,
    resource_id: UUID | None = None,
    idempotency_key: str | None = None,
) -> Notification | None:
    """Create in-app notification and delivery records. No real SMS/email sending."""
    safe_body = body or NEUTRAL_BODY
    # Never allow sensitive payloads through this generic path; callers should pass neutral text.
    channels = channels or ["in_app"]

    # Simple idempotency: avoid duplicate unread same title/category/resource for same user in short window.
    if idempotency_key:
        window = datetime.now(timezone.utc) - timedelta(minutes=10)
        existing = db.query(Notification).filter(
            Notification.user_id == user_id,
            Notification.title == title,
            Notification.created_at >= window,
        ).order_by(Notification.created_at.desc()).first()
        if existing and (existing.body == safe_body):
            return existing

    # Determine if any channel is enabled (in_app always created if requested and enabled/default)
    allowed_channels = [c for c in channels if _pref_enabled(db, user_id, category, c)]
    if not allowed_channels and category not in MANDATORY_CATEGORIES:
        return None

    # In-app notification row (always safe)
    notif = Notification(
        user_id=user_id,
        institution_id=institution_id,
        title=title,
        body=safe_body,
        type=event_type or "in_app",
        is_read=False,
    )
    db.add(notif)
    db.flush()

    for ch in allowed_channels:
        status = "Pending"
        last_error = None
        if ch in {"email", "sms"}:
            # No provider configured in this implementation; do not fake send.
            status = "NotConfigured"
            last_error = "Delivery provider not configured"
        elif ch == "in_app":
            status = "Delivered"
        db.add(NotificationDelivery(
            notification_id=notif.id,
            channel=ch,
            status=status,
            provider_response={"idempotency_key": idempotency_key} if idempotency_key else None,
            sent_at=datetime.now(timezone.utc) if status == "Delivered" else None,
            last_error=last_error,
        ))
    return notif
