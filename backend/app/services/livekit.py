"""LiveKit token service (server-side only).

Uses the official ``livekit-api`` Python SDK to mint short-lived, room-scoped
participant access tokens. The API secret is read from server configuration and
is never returned to clients, logged, or stored.

Room names are opaque and generated here on the backend
(``hyley-<uuid4 hex>``): they never contain a meeting title, case number, or any
confidential matter information.
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.core import config

logger = logging.getLogger(__name__)


def missing_config_names() -> list[str]:
    """Names (never values) of LIVEKIT_* settings absent from this process."""
    missing = []
    if not config.LIVEKIT_URL:
        missing.append("LIVEKIT_URL")
    if not config.LIVEKIT_API_KEY:
        missing.append("LIVEKIT_API_KEY")
    if not config.LIVEKIT_API_SECRET:
        missing.append("LIVEKIT_API_SECRET")
    return missing


def livekit_configured() -> bool:
    return not missing_config_names()


def generate_room_name() -> str:
    """Unique, opaque room name. Contains no title/case/confidential data."""
    return f"hyley-{uuid.uuid4().hex}"


def token_ttl(meeting, now: datetime | None = None) -> timedelta:
    """TTL covers the remainder of the meeting (plus a small buffer), bounded
    by LIVEKIT_TOKEN_MAX_TTL_SECONDS and never shorter than 15 minutes."""
    now = now or datetime.now(timezone.utc)
    end = meeting.ends_at
    if end is not None and end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    seconds = config.LIVEKIT_TOKEN_MAX_TTL_SECONDS
    if end is not None:
        remaining = int((end - now).total_seconds()) + 10 * 60  # 10-min buffer
        seconds = max(15 * 60, min(seconds, remaining)) if remaining > 0 else 15 * 60
    return timedelta(seconds=seconds)


def create_participant_token(
    *,
    room_name: str,
    identity: str,
    name: str,
    metadata: dict,
    is_host: bool,
    ttl: timedelta,
) -> tuple[str, datetime]:
    """Mint a JWT for one participant. Returns (token, expires_at).

    The SDK import is lazy so the application still boots (and every other
    module keeps working) if the optional LiveKit package is unavailable;
    the join endpoint then fails closed with 503."""
    missing = missing_config_names()
    if missing:
        # Server-side diagnostic (names only — never values/secrets).
        logger.error("LiveKit token requested but server config is incomplete; missing: %s", ", ".join(missing))
        raise HTTPException(
            status_code=503,
            detail=f"Video meetings are not configured on this server (missing: {', '.join(missing)}).",
        )
    try:
        from livekit.api import AccessToken, VideoGrants
    except ImportError as exc:  # pragma: no cover - exercised only without the SDK
        logger.error("LiveKit server SDK unavailable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Video meetings are unavailable on this server. Please try again later.") from exc

    expires_at = datetime.now(timezone.utc) + ttl
    try:
        token = (
            AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET)
            .with_identity(identity)
            .with_name(name)
            .with_metadata(json.dumps(metadata))
            .with_ttl(ttl)
            .with_grants(
                VideoGrants(
                    room=room_name,
                    room_join=True,
                    can_publish=True,
                    can_subscribe=True,
                    can_publish_data=True,
                    can_update_own_metadata=True,
                    # Hosts administer the room (e.g. remove disruptive participants);
                    # regular participants get a publish/subscribe-only grant.
                    room_admin=is_host,
                )
            )
            .to_jwt()
        )
    except Exception as exc:
        # Genuine video-service failure -> 503 with a safe message. Details are
        # logged server-side (type only); nothing sensitive reaches the client.
        logger.error("LiveKit token generation failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Video meetings are temporarily unavailable. Please try again later.") from exc
    return token, expires_at
