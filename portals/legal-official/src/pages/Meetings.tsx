import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, CalendarDays, Video, XCircle, ChevronDown } from 'lucide-react'
import { api } from '@shared/api/client'
import { cancelMeeting, createMeeting, listMeetings, meetingEnd, meetingStart, type Meeting } from '@shared/meetings/api'
import { Card, CardHeader, Button, Input, Textarea, Select, Empty, Badge } from '../components/ui'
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
  const [notice, setNotice] = useState('')
  const [show, setShow] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [clients, setClients] = useState<any[]>([])
  const [cases, setCases] = useState<any[]>([])
  const [form, setForm] = useState({ title: '', description: '', starts_at: '', ends_at: '', location: '', case_id: '' })
  const [participantIds, setParticipantIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = () => { listMeetings().then(setItems).catch(e => setError(e.message)) }
  useEffect(() => { load() }, [])
  useEffect(() => {
    api.get<any>('/clients?size=100').then(r => setClients(r.items || [])).catch(() => {})
    api.get<any>('/cases?size=100').then(r => setCases(r.items || [])).catch(() => {})
  }, [])

  const toggleParticipant = (id: string) =>
    setParticipantIds(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true)
    try {
      await createMeeting({
        title: form.title,
        description: form.description || null,
        scheduled_start: new Date(form.starts_at).toISOString(),
        scheduled_end: new Date(form.ends_at).toISOString(),
        location: form.location || null,
        case_id: form.case_id || null,
        participant_ids: participantIds,
      })
      setShow(false); setForm({ title: '', description: '', starts_at: '', ends_at: '', location: '', case_id: '' }); setParticipantIds([])
      setNotice('Meeting scheduled. Use “Join” when you are ready to start it.')
      load()
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  const meetNow = async () => {
    setError(''); setNotice('')
    const title = window.prompt('Title for this instant meeting', 'Instant meeting')?.trim()
    if (!title) return
    setBusy(true)
    try {
      const m = await createMeeting({ title, instant: true, participant_ids: participantIds })
      navigate(`${base}/calendar/${m.id}/join`)
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  const cancel = async (m: Meeting) => {
    if (!window.confirm(`Cancel “${m.title}”? Participants will no longer be able to join.`)) return
    setError('')
    try { await cancelMeeting(m.id); setNotice('Meeting cancelled.'); load() }
    catch (err: any) { setError(err.message) }
  }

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
          {m.meeting_url && <a className="text-sm text-[var(--primary)] hover:underline" href={m.meeting_url} target="_blank" rel="noreferrer">External meeting link</a>}
        </div>
        <div className="flex gap-2 flex-wrap">
          {m.status !== 'cancelled' && m.status !== 'completed' && (
            <Button onClick={() => navigate(`${base}/calendar/${m.id}/join`)}><Video size={16} /> Join</Button>
          )}
          <Button variant="secondary" onClick={() => setExpanded(expanded === m.id ? null : m.id)}>
            Details <ChevronDown size={16} />
          </Button>
          {m.is_host && m.status !== 'cancelled' && m.status !== 'completed' && (
            <Button variant="danger" onClick={() => void cancel(m)}><XCircle size={16} /> Cancel</Button>
          )}
        </div>
      </div>
      {expanded === m.id && (
        <div className="mt-3 pt-3 border-t border-[var(--border)] text-sm text-[var(--text-secondary)] space-y-1">
          {m.description && <p>{m.description}</p>}
          <p>Status: {m.status}{m.is_host ? ' • You are the host' : ''}</p>
          {m.participants?.length > 0 && (
            <p>Participants: {m.participants.map(p => `${p.full_name || p.email || 'User'} (${p.status})`).join(', ')}</p>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div><h1 className="page-title">Calendar & Meetings</h1><p className="page-subtitle">Schedule meetings, manage invitations, and join video meetings in Hyley.</p></div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="secondary" onClick={() => void meetNow()} disabled={busy}><Video size={16} /> Meet now</Button>
          <Button onClick={() => setShow(v => !v)}><Plus size={16} /> Schedule meeting</Button>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {notice && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{notice}</div>}
      {show && <Card><CardHeader title="New meeting" /><form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className="form-label">Title</label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
        <div><label className="form-label">Starts at</label><Input type="datetime-local" value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} required /></div>
        <div><label className="form-label">Ends at</label><Input type="datetime-local" value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} required /></div>
        <div><label className="form-label">Location</label><Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} /></div>
        <div><label className="form-label">Related case (optional)</label>
          <Select value={form.case_id} onChange={e => setForm({ ...form, case_id: e.target.value })}>
            <option value="">No case</option>
            {cases.map((c: any) => <option key={c.id} value={c.id}>{c.case_number} — {c.title}</option>)}
          </Select>
        </div>
        {clients.length > 0 && (
          <div className="md:col-span-2"><label className="form-label">Invite clients</label>
            <div className="flex flex-wrap gap-2">
              {clients.map((c: any) => {
                const uid = c.user_id || c.user?.id
                if (!uid) return null
                const label = c.user?.full_name || c.user?.email || 'Client'
                return (
                  <label key={c.id} className="inline-flex items-center gap-1.5 text-sm border border-[var(--border)] rounded-lg px-2.5 py-1.5 cursor-pointer">
                    <input type="checkbox" checked={participantIds.includes(uid)} onChange={() => toggleParticipant(uid)} /> {label}
                  </label>
                )
              })}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Staff in your institution can also join. The related case client is invited automatically when a case is selected.</p>
          </div>
        )}
        <div className="md:col-span-2"><label className="form-label">Description</label><Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
        <div className="md:col-span-2 flex gap-3"><Button type="submit" disabled={busy}>Create meeting</Button><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button></div>
      </form></Card>}
      <Card>
        <CardHeader title="Upcoming meetings" subtitle="Scheduled and live meetings you can join" />
        <div className="p-5 space-y-3">{upcoming.length === 0 ? <Empty message="No upcoming meetings. Schedule one or use Meet now." /> : upcoming.map(renderRow)}</div>
      </Card>
      {rest.length > 0 && (
        <Card>
          <CardHeader title="All meetings" subtitle="Past, completed and cancelled meetings" />
          <div className="p-5 space-y-3">{rest.map(renderRow)}</div>
        </Card>
      )}
    </div>
  )
}
