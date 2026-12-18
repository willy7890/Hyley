import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function MeetingsPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => { api.get<any[]>('/collaboration/meetings').then(setItems).catch(e => setError(e.message)) }, [])
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Meetings & Calendar</h1><p className="page-subtitle">Meetings scheduled by your legal institution.</p></div>
      {error && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Meetings" /><div className="p-5 space-y-3">{items.length === 0 ? <Empty message="No meetings scheduled." /> : items.map(m => (<div key={m.id} className="flex items-start gap-4 p-4 rounded-lg border border-[var(--border)]"><div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><CalendarDays size={18} /></div><div><div className="font-medium">{m.title}</div><div className="text-sm text-[var(--text-secondary)] mt-1">{formatDate(m.starts_at)} → {formatDate(m.ends_at)}</div>{m.meeting_url && <a className="text-sm text-[var(--primary)] hover:underline" href={m.meeting_url} target="_blank" rel="noreferrer">Join meeting</a>}</div></div>))}</div></Card>
    </div>
  )
}
