import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Video, ChevronDown } from 'lucide-react'
import { listMeetings, meetingEnd, meetingStart, type Meeting } from '@shared/meetings/api'
import { Card, CardHeader, Button, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'
import { useBase } from '../App'

const fmt = (iso: string) => {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : `${formatDate(iso)} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

export default function MeetingsPage() {
  const navigate = useNavigate()
  const base = useBase()
  const [items, setItems] = useState<Meeting[]>([])
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  useEffect(() => { listMeetings().then(setItems).catch(e => setError(e.message)) }, [])

  const now = Date.now()
  const upcoming = items.filter(m => m.status !== 'cancelled' && m.status !== 'completed' && new Date(meetingEnd(m)).getTime() >= now)
  const rest = items.filter(m => !upcoming.includes(m))

  const renderRow = (m: Meeting) => (
    <div key={m.id} className="p-4 rounded-lg border border-[var(--border)]">
      <div className="flex items-start gap-4 flex-wrap">
        <div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><CalendarDays size={18} /></div>
        <div className="min-w-0 flex-1">
          <div className="font-medium text-[var(--text-main)] flex items-center gap-2 flex-wrap">{m.title} <Badge status={m.status} /></div>
          <div className="text-sm text-[var(--text-secondary)] mt-1">{fmt(meetingStart(m))} → {fmt(meetingEnd(m))} {m.location ? `• ${m.location}` : ''}</div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {m.status !== 'cancelled' && m.status !== 'completed' && (
            <Button onClick={() => navigate(`${base}/meetings/${m.id}/join`)}><Video size={16} /> Join</Button>
          )}
          <Button variant="secondary" onClick={() => setExpanded(expanded === m.id ? null : m.id)}>
            Details <ChevronDown size={16} />
          </Button>
        </div>
      </div>
      {expanded === m.id && (
        <div className="mt-3 pt-3 border-t border-[var(--border)] text-sm text-[var(--text-secondary)] space-y-1">
          {m.description && <p>{m.description}</p>}
          <p>Status: {m.status}</p>
          {m.participants?.length > 0 && (
            <p>Participants: {m.participants.map(p => `${p.full_name || p.email || 'User'} (${p.status})`).join(', ')}</p>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Meetings & Calendar</h1><p className="page-subtitle">Meetings scheduled by your legal institution. Join securely inside Hyley.</p></div>
      {error && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Upcoming meetings" /><div className="p-5 space-y-3">{upcoming.length === 0 ? <Empty message="No upcoming meetings scheduled." /> : upcoming.map(renderRow)}</div></Card>
      {rest.length > 0 && (
        <Card><CardHeader title="All meetings" /><div className="p-5 space-y-3">{rest.map(renderRow)}</div></Card>
      )}
    </div>
  )
}
