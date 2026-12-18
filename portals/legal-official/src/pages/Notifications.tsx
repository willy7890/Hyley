import { useEffect, useState } from 'react'
import { Bell, Check } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Button } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  const load = () => api.get<any[]>('/collaboration/notifications').then(setItems).catch(e => setError(e.message))
  useEffect(() => { void load() }, [])
  const markRead = async (id: string) => { await api.post(`/collaboration/notifications/${id}/read`, {}).catch(() => {}); load() }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Notifications</h1><p className="page-subtitle">Stay informed about case updates, meetings, payments, and system activity.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Inbox" subtitle="Notifications never include confidential case details." />
        <div className="divide-y divide-[var(--border)]">
          {items.length === 0 ? <Empty message="No notifications." /> : items.map(n => (
            <div key={n.id} className={`p-5 flex items-start gap-4 ${n.is_read ? '' : 'bg-[var(--green-tint)]/50 dark:bg-[var(--green-tint)]/30'}`}>
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${n.is_read ? 'bg-[var(--muted)] text-[var(--text-secondary)]' : 'bg-[var(--green-tint-strong)] text-[var(--primary)]'}`}><Bell size={18} /></div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-[var(--text-main)]">{n.title}</p>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />}
                </div>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{n.body}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-2">{formatDate(n.created_at)}</p>
              </div>
              {!n.is_read && <Button variant="secondary" onClick={() => markRead(n.id)} className="shrink-0"><Check size={14} /> Read</Button>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
