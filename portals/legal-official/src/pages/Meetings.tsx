import { useEffect, useState } from 'react'
import { Plus, CalendarDays } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Textarea, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function MeetingsPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', starts_at: '', ends_at: '', location: '', meeting_url: '' })
  const load = () => { api.get<any[]>('/collaboration/meetings').then(setItems).catch(e => setError(e.message)) }
  useEffect(() => { void load() }, [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    try {
      await api.post('/collaboration/meetings', { ...form, participant_ids: [] })
      setShow(false); setForm({ title: '', description: '', starts_at: '', ends_at: '', location: '', meeting_url: '' }); load()
    } catch (err: any) { setError(err.message) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div><h1 className="page-title">Calendar & Meetings</h1><p className="page-subtitle">Schedule meetings, manage invitations, and keep your institution calendar organized.</p></div>
        <Button onClick={() => setShow(v => !v)}><Plus size={16} /> Schedule meeting</Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {show && <Card><CardHeader title="New meeting" /><form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className="form-label">Title</label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
        <div><label className="form-label">Starts at</label><Input type="datetime-local" value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} required /></div>
        <div><label className="form-label">Ends at</label><Input type="datetime-local" value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} required /></div>
        <div><label className="form-label">Location</label><Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} /></div>
        <div><label className="form-label">Meeting URL</label><Input value={form.meeting_url} onChange={e => setForm({ ...form, meeting_url: e.target.value })} placeholder="https://..." /></div>
        <div className="md:col-span-2"><label className="form-label">Description</label><Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
        <div className="md:col-span-2 flex gap-3"><Button type="submit">Create meeting</Button><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button></div>
      </form></Card>}
      <Card>
        <CardHeader title="Meetings" subtitle="Upcoming and scheduled meetings" />
        <div className="p-5 space-y-3">
          {items.length === 0 ? <Empty message="No meetings scheduled." /> : items.map(m => (
            <div key={m.id} className="flex items-start gap-4 p-4 rounded-lg border border-[var(--border)]">
              <div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><CalendarDays size={18} /></div>
              <div className="min-w-0 flex-1">
                <div className="font-medium text-[var(--text-main)]">{m.title}</div>
                <div className="text-sm text-[var(--text-secondary)] mt-1">{formatDate(m.starts_at)} → {formatDate(m.ends_at)} {m.location ? `• ${m.location}` : ''}</div>
                {m.meeting_url && <a className="text-sm text-[var(--primary)] hover:underline" href={m.meeting_url} target="_blank" rel="noreferrer">Join meeting</a>}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
