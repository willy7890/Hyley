import { useState } from 'react'
import { Bell, RefreshCw, Check, Inbox } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { AppNotification } from '@/api/types'

export default function Notifications() {
  const notes = useApi<AppNotification[]>('/collaboration/notifications')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  const markRead = async (id: string) => {
    setBusy(id); setMessage('')
    try {
      await api(`/collaboration/notifications/${id}/read`, { method: 'POST' })
      setMessage('Notification marked as read.')
      await notes.reload()
    } catch (e: any) { setMessage(e?.message || 'Failed to update notification') }
    finally { setBusy('') }
  }

  const markAll = async () => {
    const unread = (notes.data || []).filter(n => !n.is_read)
    for (const n of unread) {
      try { await api(`/collaboration/notifications/${n.id}/read`, { method: 'POST' }) } catch { /* keep going */ }
    }
    setMessage(`${unread.length} notification(s) marked as read.`)
    await notes.reload()
  }

  const unread = (notes.data || []).filter(n => !n.is_read).length

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Notifications"
          subtitle="Messages and alerts delivered to your account."
          icon={<Bell className="h-5 w-5" />}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => void notes.reload()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
              <Button size="sm" disabled={!unread || !!busy} onClick={() => void markAll()}><Check className="h-4 w-4" /> Mark all read</Button>
            </>
          }
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}
        {notes.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{notes.error}</div>}

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">Inbox</h3>
            <p className="page-subtitle">{unread} unread of {notes.data?.length ?? 0}</p>
          </div>
          {notes.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading notifications…</div>
          ) : (notes.data || []).length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground"><Inbox className="mx-auto mb-2 h-8 w-8" />Nothing in your inbox yet.</div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {(notes.data || []).map(n => (
                <div key={n.id} className={`flex items-start gap-4 p-5 ${n.is_read ? '' : 'bg-accent/30'}`}>
                  <span className={`mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${n.is_read ? 'bg-muted text-muted-foreground' : 'bg-green-tint text-primary'}`}><Bell className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{n.title}</span>
                      <span className={statusClass(n.is_read ? 'Approved' : 'Pending Verification')}>{n.is_read ? 'Read' : 'Unread'}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-2 text-xs text-muted-foreground">{n.type} · {formatDate(n.created_at)}</p>
                  </div>
                  {!n.is_read && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void markRead(n.id)}><Check className="h-4 w-4" /> Read</Button>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
