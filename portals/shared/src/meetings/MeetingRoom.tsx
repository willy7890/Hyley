import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LiveKitRoom, PreJoin, VideoConference,
  useConnectionState, useDisconnectButton,
} from '@livekit/components-react'
import { ConnectionState } from 'livekit-client'
import '@livekit/components-styles'
import { ArrowLeft, Expand, Loader2, Video, VideoOff } from 'lucide-react'
import { api } from '../api/client'
import { getMeeting, joinMeeting, type Meeting, type MeetingJoinResult } from './api'

interface Session {
  token: string
  url: string
  expiresAt: number
  audio: boolean
  video: boolean
}

const CONNECTION_LABEL: Record<string, string> = {
  [ConnectionState.Connected]: 'Connected',
  [ConnectionState.Connecting]: 'Connecting…',
  [ConnectionState.Reconnecting]: 'Reconnecting…',
  [ConnectionState.Disconnected]: 'Disconnected',
}

/** Header shown inside the room: title, live connection state, fullscreen, leave. */
function RoomChrome({ title, stageRef }: { title: string; stageRef: RefObject<HTMLDivElement | null> }) {
  const connectionState = useConnectionState()
  const { buttonProps } = useDisconnectButton({})
  const toggleFullscreen = () => {
    const el = stageRef.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void el.requestFullscreen().catch(() => {})
  }
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-[var(--border)] bg-[var(--card)]">
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[var(--text-main)] truncate">{title}</div>
        <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
          <span
            className={`inline-block w-2 h-2 rounded-full ${
              connectionState === ConnectionState.Connected
                ? 'bg-green-500'
                : connectionState === ConnectionState.Disconnected
                  ? 'bg-red-500'
                  : 'bg-amber-500'
            }`}
          />
          {CONNECTION_LABEL[connectionState] || connectionState}
          {connectionState === ConnectionState.Reconnecting && ' — your microphone/camera stay off until reconnected.'}
        </div>
      </div>
      <button
        type="button"
        onClick={toggleFullscreen}
        className="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm font-medium border border-[var(--border)] text-[var(--text-main)] hover:bg-[var(--muted)]"
      >
        <Expand size={16} /> Fullscreen
      </button>
      <button
        type="button"
        {...buttonProps}
        className="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm font-semibold bg-[var(--destructive)] text-[var(--destructive-foreground)]"
      >
        Leave meeting
      </button>
    </div>
  )
}

/**
 * In-app meeting room page shared by the legal-official and client portals.
 * The LiveKit token is fetched from the Hyley backend moments before joining
 * (short-lived, room-scoped); no credentials ever reach the browser bundle,
 * and joining a second time (e.g. after a token refresh) re-authorizes.
 */
export default function MeetingRoomPage({ meetingId, backTo }: { meetingId: string; backTo: string }) {
  const navigate = useNavigate()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [loadError, setLoadError] = useState('')
  const [joinError, setJoinError] = useState('')
  const [joining, setJoining] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [deviceError, setDeviceError] = useState('')
  const [username, setUsername] = useState('')

  useEffect(() => {
    // Display name only — the authoritative identity comes from the backend token.
    api.get<{ full_name?: string }>('/auth/me').then((me) => setUsername(me?.full_name || '')).catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    getMeeting(meetingId)
      .then((m) => { if (alive) setMeeting(m) })
      .catch((e) => { if (alive) setLoadError(e?.message || 'This meeting could not be loaded.') })
    return () => { alive = false }
  }, [meetingId])

  const back = useCallback(() => navigate(backTo), [navigate, backTo])

  const fetchSession = useCallback(
    async (audio: boolean, video: boolean): Promise<Session> => {
      const res: MeetingJoinResult = await joinMeeting(meetingId)
      return { token: res.token, url: res.url, expiresAt: new Date(res.expires_at).getTime(), audio, video }
    },
    [meetingId],
  )

  // Refresh the access token shortly before it expires; LiveKitRoom reconnects
  // with the fresh token (auto-reconnect also covers transient network drops).
  useEffect(() => {
    if (!session) return
    const delay = Math.max(session.expiresAt - Date.now() - 90_000, 5_000)
    const timer = window.setTimeout(() => {
      fetchSession(session.audio, session.video)
        .then(setSession)
        .catch(() => setJoinError('Your meeting access token could not be refreshed. You may be disconnected shortly — please rejoin from the meetings list.'))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [session, fetchSession])

  const handlePreJoinSubmit = async (values: { audioEnabled: boolean; videoEnabled: boolean }) => {
    setJoining(true)
    setJoinError('')
    try {
      setSession(await fetchSession(values.audioEnabled, values.videoEnabled))
    } catch (e: any) {
      setJoinError(e?.message || 'You could not join this meeting. Please check your permissions and try again.')
    } finally {
      setJoining(false)
    }
  }

  if (loadError) {
    return (
      <div className="space-y-4 fade-in-up">
        <button type="button" onClick={back} className="inline-flex items-center gap-2 text-sm text-[var(--primary)] hover:underline">
          <ArrowLeft size={16} /> Back to meetings
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{loadError}</div>
      </div>
    )
  }

  if (!meeting) {
    return (
      <div className="flex items-center gap-2 text-[var(--text-secondary)] py-10">
        <Loader2 size={18} className="animate-spin" /> Loading meeting…
      </div>
    )
  }

  if (session) {
    return (
      <div className="space-y-3 fade-in-up">
        {joinError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-4 py-3 text-sm">{joinError}</div>
        )}
        <div ref={stageRef} className="surface-card overflow-hidden flex flex-col" style={{ minHeight: '70vh' }}>
          <LiveKitRoom
            serverUrl={session.url}
            token={session.token}
            audio={session.audio}
            video={session.video}
            connectOptions={{ autoSubscribe: true }}
            onDisconnected={back}
            onError={(err) => setJoinError(err?.message || 'Connection problem. Please try rejoining.')}
            style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: '70vh' }}
            data-lk-theme="default"
          >
            <RoomChrome title={meeting.title} stageRef={stageRef} />
            <div className="flex-1 min-h-0" style={{ minHeight: '55vh' }}>
              <VideoConference />
            </div>
          </LiveKitRoom>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 fade-in-up max-w-2xl mx-auto w-full">
      <button type="button" onClick={back} className="inline-flex items-center gap-2 text-sm text-[var(--primary)] hover:underline">
        <ArrowLeft size={16} /> Back to meetings
      </button>
      <div>
        <h1 className="page-title flex items-center gap-2">
          {meeting.status === 'cancelled' ? <VideoOff size={22} /> : <Video size={22} />}
          {meeting.title}
        </h1>
        <p className="page-subtitle">
          Check your camera and microphone, then join. Only authorized participants can enter this meeting.
        </p>
      </div>
      {meeting.status === 'cancelled' && (
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">
          This meeting has been cancelled by the host.
        </div>
      )}
      {joinError && (
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{joinError}</div>
      )}
      {deviceError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-4 py-3 text-sm">
          Camera or microphone unavailable ({deviceError}). You can still join with them off, or fix the device and refresh.
        </div>
      )}
      {joining ? (
        <div className="flex items-center gap-2 text-[var(--text-secondary)] py-10">
          <Loader2 size={18} className="animate-spin" /> Joining securely…
        </div>
      ) : (
        <div className="surface-card p-2 sm:p-4" data-lk-theme="default">
          <PreJoin
            defaults={{ audioEnabled: true, videoEnabled: true, username }}
            persistUserChoices={false}
            joinLabel="Join meeting"
            onSubmit={(v) => void handlePreJoinSubmit(v)}
            onError={(err) => setDeviceError(err?.message || 'device error')}
          />
        </div>
      )}
      <p className="text-xs text-[var(--text-secondary)]">
        Meetings are encrypted in transit (WSS). Hyley does not record this meeting.
      </p>
    </div>
  )
}
