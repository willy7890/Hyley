import { useEffect, useState } from 'react'
import { LifeBuoy, RefreshCw, Plus, Send, CheckCircle2 } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { SupportTicket } from '@/api/types'

interface TicketMessage {
  id: string
  ticket_id: string
  sender_id: string
  content: string
  created_at: string
}

export default function Support() {
  const tickets = useApi<SupportTicket[]>('/support/tickets')
  const [selected, setSelected] = useState<string | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [showForm, setShowForm] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('general')
  const [priority, setPriority] = useState('Medium')
  const [description, setDescription] = useState('')
  const [reply, setReply] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!selected) { setMessages([]); return }
    let alive = true
    void api<TicketMessage[]>(`/support/tickets/${selected}/messages`)
      .then(r => { if (alive) setMessages(r) })
      .catch(() => { if (alive) setMessages([]) })
    return () => { alive = false }
  }, [selected])

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('')
    try {
      const t = await api<{ id: string }>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, category, priority, description }),
      })
      setMessage(`Ticket created: ${subject}`)
      setSubject(''); setCategory('general'); setPriority('Medium'); setDescription('')
      setShowForm(false)
      await tickets.reload()
      setSelected(t.id)
    } catch (err: any) { setMessage(err?.message || 'Failed to create ticket') }
    finally { setBusy(false) }
  }

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected || !reply.trim()) return
    setBusy(true); setMessage('')
    try {
      await api(`/support/tickets/${selected}/messages`, { method: 'POST', body: JSON.stringify({ content: reply }) })
      setReply('')
      const r = await api<TicketMessage[]>(`/support/tickets/${selected}/messages`)
      setMessages(r)
      setMessage('Reply added.')
    } catch (err: any) { setMessage(err?.message || 'Failed to send reply') }
    finally { setBusy(false) }
  }

  const setStatus = async (id: string, status: string) => {
    setBusy(true); setMessage('')
    try {
      await api(`/support/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMessage(`Ticket set to ${status}.`)
      await tickets.reload()
    } catch (err: any) { setMessage(err?.message || 'Failed to update ticket') }
    finally { setBusy(false) }
  }

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Support"
          subtitle="Track support tickets, reply to conversations and resolve issues."
          icon={<LifeBuoy className="h-5 w-5" />}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => void tickets.reload()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
              <Button size="sm" onClick={() => setShowForm(v => !v)}><Plus className="h-4 w-4" /> New ticket</Button>
            </>
          }
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}
        {tickets.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{tickets.error}</div>}

        {showForm && (
          <form onSubmit={create} className="surface-card mb-6 p-6 fade-in-up">
            <h3 className="mb-1 font-semibold">Open a support ticket</h3>
            <p className="page-subtitle mb-5">Describe the issue; a conversation thread is created automatically.</p>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-2"><label className="form-label">Subject</label><input className="form-input" value={subject} onChange={e => setSubject(e.target.value)} required minLength={2} /></div>
              <div><label className="form-label">Category</label><input className="form-input" value={category} onChange={e => setCategory(e.target.value)} /></div>
              <div><label className="form-label">Priority</label><select className="form-input" value={priority} onChange={e => setPriority(e.target.value)}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></div>
              <div className="md:col-span-3"><label className="form-label">Description</label><textarea className="form-input min-h-24" value={description} onChange={e => setDescription(e.target.value)} required /></div>
            </div>
            <div className="mt-5 flex gap-2">
              <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create ticket'}</Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <div className="surface-card overflow-hidden">
            <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}><h3 className="font-semibold">Tickets</h3><p className="page-subtitle">{tickets.data?.length ?? 0} ticket(s)</p></div>
            {tickets.loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading tickets…</div>
            ) : (tickets.data || []).length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No tickets yet. Open one to get support.</div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {(tickets.data || []).map(t => (
                  <button key={t.id} onClick={() => setSelected(t.id)} className={`block w-full px-5 py-4 text-left transition hover:bg-accent/40 ${selected === t.id ? 'bg-accent/50' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><div className="truncate font-medium">{t.subject}</div><div className="text-xs text-muted-foreground">{t.category} · {t.priority} · {formatDate(t.created_at)}</div></div>
                      <span className={statusClass(t.status)}>{t.status}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card flex flex-col overflow-hidden">
            <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
              <h3 className="font-semibold">Conversation</h3>
              <p className="page-subtitle">{selected ? 'Reply and update the ticket status.' : 'Select a ticket to view its messages.'}</p>
            </div>
            {!selected ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No ticket selected.</div>
            ) : (
              <>
                <div className="max-h-80 flex-1 space-y-3 overflow-y-auto p-5">
                  {messages.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground">No messages in this thread yet.</p>
                  ) : messages.map(m => (
                    <div key={m.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                      <div className="mb-1 text-xs text-muted-foreground">{formatDate(m.created_at)}</div>
                      <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={sendReply} className="flex gap-2 border-t p-4" style={{ borderColor: 'var(--border)' }}>
                  <input className="form-input flex-1" value={reply} onChange={e => setReply(e.target.value)} placeholder="Type a reply…" required />
                  <Button type="submit" disabled={busy || !reply.trim()}><Send className="h-4 w-4" /> Send</Button>
                </form>
                <div className="flex flex-wrap gap-2 border-t p-4" style={{ borderColor: 'var(--border)' }}>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void setStatus(selected, 'In Progress')}>In progress</Button>
                  <Button size="sm" disabled={busy} onClick={() => void setStatus(selected, 'Resolved')}><CheckCircle2 className="h-4 w-4" /> Resolve</Button>
                  <Button size="sm" variant="destructive" disabled={busy} onClick={() => void setStatus(selected, 'Closed')}>Close</Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
