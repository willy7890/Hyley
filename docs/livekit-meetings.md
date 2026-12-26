# LiveKit Meetings

In-app video meetings for the existing Calendar & Meetings module. Audio/video
runs over LiveKit Cloud (WSS); Hyley only issues short-lived participant tokens.

## Environment (backend only)

| Variable | Required | Notes |
|---|---|---|
| `LIVEKIT_URL` | yes, for join | e.g. `wss://<project>.livekit.cloud` |
| `LIVEKIT_API_KEY` | yes, for join | LiveKit Cloud project key |
| `LIVEKIT_API_SECRET` | yes, for join | **Server-only. Never expose to the frontend or commit it.** |
| `LIVEKIT_TOKEN_MAX_TTL_SECONDS` | no | Max participant token lifetime (default `7200`) |

If these are unset, meeting scheduling/listing still works but
`POST /api/v1/meetings/{id}/join` returns `503` (fail-closed).

## API (`/api/v1/meetings/`)

Reuses the existing JWT/session auth, `meetings.manage` permission and
institution (tenant) isolation. Legacy `/collaboration/meetings` is unchanged.

- `POST /` — host only (institution staff with `meetings.manage`; clients
  cannot host). Body: `title`, `scheduled_start`, `scheduled_end`
  (`starts_at`/`ends_at` aliases accepted), optional `case_id`,
  `institution_id`, `location`, `participant_ids`, or `instant: true` for
  Meet Now. Room name is generated server-side (opaque, no case data).
  Validates: end > start, start not in the past (5-min grace), duration ≤ 12h,
  no double-booking the host, plan feature gate for `meetings`.
- `GET /` — meetings the caller may view in their institution(s)
  (staff with `meetings.manage`, the host, invited participants, and clients
  of a linked case). Filters: `?upcoming_only=true`, `?status=`, `?institution_id=`.
- `GET /{id}` — detail; cross-tenant/non-participant access is `404`.
- `POST /{id}/join` — re-authorizes and returns `{token, url, room_name,
  participant_identity, participant_name, is_host, expires_at}`. Token TTL
  covers the remaining meeting time (bounded, min 15 min). Hosts get
  `room_admin`; others publish/subscribe only. Cancelled meetings → `409`.
  Tokens are never stored; audit events `MEETING_CREATED/JOINED/CANCELLED`
  are written without confidential details.
- `POST /{id}/cancel` — host or authorized meeting manager; idempotent.

Case-linked meetings automatically invite the case client.

## Frontend

- Legal workspace: `/legal-official/calendar` (schedule, Meet now, upcoming,
  details, cancel) and `/legal-official/calendar/:meetingId/join` (pre-join
  camera/mic preview → video grid, mic/cam/screen-share controls via the
  LiveKit control bar, fullscreen, connection status, leave).
- Client workspace: `/client/meetings` and `/client/meetings/:meetingId/join`.
- Shared implementation: `portals/shared/src/meetings/`.
- Access tokens are refreshed ~90s before expiry by re-calling `/join`;
  LiveKitRoom auto-reconnects on transient network drops.

## Database

Migration `a1b2c3d4e5f6_livekit_meetings` adds `meetings.room_name` (unique),
`status`, `host_id`, `updated_at` and backfills legacy rows. No recording,
AI agents, telephony, or transcript collection in this release.
