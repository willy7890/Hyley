import { useEffect, useState } from 'react'
import { Bell, Check } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Button } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  const load = () => { api.get<any[]>('/collaboration/notifications').then(setItems).catch(e => setError(e.message)) }
  useEffect(() => { void load() }, [])
  const markRead = async (id: string) => { await api.post(`/collaboration/notifications/${id}/read`, {}).catch(() => {}); load() }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Notifications</h1><p className="page-subtitle">Important updates. No confidential case details are shown here.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Inbox" /><div className="divide-y divide-[var(--border)]">{items.length === 0 ? <Empty message="No notifications." /> : items.map(n => (<div key={n.id} className={`p-5 flex items-start gap-4 ${n.is_read ? '' : 'bg-[var(--green-tint)]/50 dark:bg-[var(--green-tint)]/30'}`}><div className="w-10 h-10 rounded-lg bg-[var(--green-tint-strong)] text-[var(--primary)] flex items-center justify-center shrink-0"><Bell size={18} /></div><div className="flex-1"><div className="font-medium text-sm">{n.title}</div><div className="text-sm text-[var(--text-secondary)] mt-1">{n.body}</div><div className="text-xs text-[var(--text-secondary)] mt-2">{formatDate(n.created_at)}</div></div>{!n.is_read && <Button variant="secondary" onClick={() => void markRead(n.id)}><Check size={14} /> Read</Button>}</div>))}</div></Card>
    </div>
  )
}
