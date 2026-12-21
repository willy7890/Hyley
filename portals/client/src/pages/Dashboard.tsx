import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Bell, Briefcase, CalendarDays, FileText, MapPin,
  MessageSquare, Receipt, ShieldCheck,
} from 'lucide-react'
import { api, ApiError } from '@shared/api/client'
import { formatDate } from '@shared/lib/utils'
import { useAuth, useBase } from '../App'
import { Badge, Card, CardHeader, Empty, StatCard } from '../components/ui'

type Case = { id: string; case_number?: string; title?: string; status?: string; category?: string; created_at?: string; updated_at?: string }
type Meeting = { id: string; title?: string; starts_at?: string; scheduled_at?: string; status?: string; location?: string }
type Document = { id: string; title?: string; category?: string; created_at?: string; mime_type?: string }
type Invoice = { id: string; number?: string; amount?: number | string; currency?: string; status?: string; issued_at?: string }
type Notification = { id: string; title?: string; body?: string; created_at?: string; is_read?: boolean }
type Thread = { id: string; title?: string; last_message?: string | null; last_at?: string }
type Tracker = { events?: Array<{ id?: string; title?: string; description?: string; created_at?: string; status?: string }> } | any[]

function Section({ title, subtitle, to, linkLabel, children }: {
  title: string
  subtitle?: string
  to?: string
  linkLabel?: string
  children: React.ReactNode
}) {
  const base = useBase()
  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={to ? <Link to={`${base}${to}`} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-primary)] hover:underline">{linkLabel || 'View all'} <ArrowRight size={13} /></Link> : undefined}
      />
      {children}
    </Card>
  )
}

function Row({ icon, title, meta, trailing }: { icon: React.ReactNode; title: string; meta?: string; trailing?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-5 py-4 border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted-bg)]/50 transition-colors">
      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--green-tint)] text-[var(--green-primary)]">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-[var(--text-main)]">{title}</div>
        {meta && <div className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{meta}</div>}
      </div>
      {trailing}
    </div>
  )
}

function Loading() { return <div className="px-5 py-8 text-center text-sm text-[var(--text-secondary)]">Loading your workspace…</div> }
function Failed({ message }: { message: string }) {
  return <div className="px-5 py-6 text-sm text-[var(--text-secondary)]"><span className="font-medium text-[var(--text-main)]">Live data unavailable.</span> {message}</div>
}

export default function DashboardPage() {
  const { me } = useAuth()
  const base = useBase()
  const [cases, setCases] = useState<Case[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [threads, setThreads] = useState<Thread[]>([])
  const [tracker, setTracker] = useState<Tracker | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const load = async () => {
      const failures: string[] = []
      const run = async (key: string, fn: () => Promise<unknown>, onDone: (value: any) => void) => {
        try { const value = await fn(); if (active) onDone(value) }
        catch (e) {
          if (e instanceof ApiError && e.status === 403) return
          failures.push(key)
        }
      }
      await Promise.all([
        run('cases', () => api.get<Case[]>('/clients/me/cases'), (v) => setCases(Array.isArray(v) ? v : [])),
        run('meetings', () => api.get<Meeting[]>('/collaboration/meetings'), (v) => setMeetings(Array.isArray(v) ? v : [])),
        run('documents', () => api.get<{ items: Document[] }>('/collaboration/documents?size=5'), (v) => setDocuments(v?.items || [])),
        run('invoices', () => api.get<{ items: Invoice[] }>('/finance/invoices?size=5'), (v) => setInvoices(v?.items || [])),
        run('notifications', () => api.get<Notification[]>('/collaboration/notifications'), (v) => setNotifications((Array.isArray(v) ? v : []).slice(0, 5))),
        run('messages', () => api.get<Thread[]>('/collaboration/chat/threads'), (v) => setThreads((Array.isArray(v) ? v : []).slice(0, 4))),
      ])
      if (!active) return
      if (failures.length) setError(`Some sections could not be loaded: ${failures.join(', ')}.`)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const first = cases.find(c => c?.id)
    if (!first) return
    let active = true
    api.get<Tracker>(`/cases/${first.id}/tracker`).then((v) => { if (active) setTracker(v) }).catch(() => {})
    return () => { active = false }
  }, [cases])

  const activeCases = useMemo(() => cases.filter(c => !String(c.status || '').toLowerCase().match(/closed|completed|archived/)), [cases])
  const unread = notifications.filter(n => !n.is_read).length
  const firstName = (me?.full_name || 'there').split(' ')[0]
  const trackerEvents = useMemo(() => {
    if (Array.isArray(tracker)) return tracker.slice(0, 4)
    if (tracker && Array.isArray(tracker.events)) return tracker.events.slice(0, 4)
    return []
  }, [tracker])

  return (
    <div className="space-y-7 fade-in-up">
      <header className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] px-6 py-7 shadow-sm sm:px-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[var(--green-tint-strong)] bg-[var(--green-tint)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--primary)]">Client workspace</p>
            <h1 className="mt-3 text-3xl text-[var(--text-main)] sm:text-4xl" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>
              Welcome back, {firstName}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">A clear view of your legal matters, documents, meetings and messages — all in one secure place.</p>
          </div>
          <Link to={`${base}/cases`} className="inline-flex w-fit items-center gap-2 rounded-lg bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-[var(--primary-foreground)] shadow-[0_8px_24px_color-mix(in_srgb,var(--primary)_25%,transparent)] transition hover:bg-[var(--primary-hover)]">
            View my cases <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      {error && <div className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-4 py-3 text-sm text-[var(--warning)]">{error}</div>}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Active cases" value={loading ? '—' : activeCases.length} icon={<Briefcase size={19} strokeWidth={1.8} />} />
        <StatCard label="Upcoming meetings" value={loading ? '—' : meetings.length} icon={<CalendarDays size={19} strokeWidth={1.8} />} />
        <StatCard label="Recent documents" value={loading ? '—' : documents.length} icon={<FileText size={19} strokeWidth={1.8} />} />
        <StatCard label="Unread notifications" value={loading ? '—' : unread} icon={<Bell size={19} strokeWidth={1.8} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Active cases" subtitle="Matters linked to your account" to="/cases" linkLabel="All cases">
          {loading ? <Loading /> : activeCases.length === 0 ? <Empty message="No active cases are linked to your account yet." /> : activeCases.slice(0, 5).map(c => (
            <Row key={c.id} icon={<Briefcase size={16} />} title={c.title || 'Legal matter'} meta={`${c.case_number || '—'} · ${formatDate(c.updated_at || c.created_at)}`} trailing={<Badge status={c.status || 'Active'} />} />
          ))}
        </Section>
        <Section title="Case tracking" subtitle="Latest progress on your first active matter" to="/tracker" linkLabel="Full tracker">
          {loading ? <Loading /> : trackerEvents.length === 0 ? <Empty message="No tracking updates have been published for this matter." /> : (
            <div className="px-5 py-4">
              {trackerEvents.map((event: any, index: number) => (
                <div key={event?.id || index} className="flex gap-3 pb-4 last:pb-0">
                  <span className="relative mt-1.5 inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--green-primary)]">
                    {index < trackerEvents.length - 1 && <span className="absolute left-1/2 top-3 h-full w-px -translate-x-1/2 bg-[var(--border)]" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-main)]">{event?.title || event?.status || 'Case update'}</div>
                    {event?.description && <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{event.description}</p>}
                    <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{formatDate(event?.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Upcoming meetings" subtitle="Scheduled with your legal team" to="/meetings" linkLabel="Calendar">
          {loading ? <Loading /> : meetings.length === 0 ? <Empty message="No meetings have been scheduled yet." /> : meetings.slice(0, 4).map(m => (
            <Row key={m.id} icon={<CalendarDays size={16} />} title={m.title || 'Meeting'} meta={`${formatDate(m.starts_at || m.scheduled_at)}${m.location ? ` · ${m.location}` : ''}`} trailing={m.status ? <Badge status={m.status} /> : undefined} />
          ))}
        </Section>
        <Section title="Recent documents" subtitle="Authorized documents shared with you" to="/documents" linkLabel="Documents">
          {loading ? <Loading /> : documents.length === 0 ? <Empty message="No documents have been shared with you yet." /> : documents.map(d => (
            <Row key={d.id} icon={<FileText size={16} />} title={d.title || 'Document'} meta={`${d.category || 'Legal document'} · ${formatDate(d.created_at)}`} />
          ))}
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Invoices & payments" subtitle="Your latest billing records" to="/invoices" linkLabel="Invoices">
          {loading ? <Loading /> : invoices.length === 0 ? <Empty message="No invoices have been issued yet." /> : invoices.map(i => (
            <Row key={i.id} icon={<Receipt size={16} />} title={i.number || 'Invoice'} meta={`${formatDate(i.issued_at)} · ${i.currency || ''} ${i.amount ?? ''}`} trailing={<Badge status={i.status || 'Pending'} />} />
          ))}
        </Section>
        <Section title="Messages" subtitle="Secure conversations" to="/messages" linkLabel="Messages">
          {loading ? <Loading /> : threads.length === 0 ? <Empty message="No conversations yet." /> : threads.map(t => (
            <Row key={t.id} icon={<MessageSquare size={16} />} title={t.title || 'Conversation'} meta={t.last_message || formatDate(t.last_at)} />
          ))}
        </Section>
        <Section title="Notifications" subtitle="Updates from your institution" to="/notifications" linkLabel="All updates">
          {loading ? <Loading /> : notifications.length === 0 ? <Empty message="You are all caught up." /> : notifications.map(n => (
            <Row key={n.id} icon={<Bell size={16} />} title={n.title || 'Notification'} meta={`${n.body || ''} · ${formatDate(n.created_at)}`} trailing={!n.is_read ? <span className="h-2 w-2 rounded-full bg-[var(--gold-accent)]" aria-label="Unread" /> : undefined} />
          ))}
        </Section>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--green-tint)]/60 px-5 py-4 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[var(--green-primary)]" /> Secure, role-based access</span>
        <span className="inline-flex items-center gap-2"><MapPin size={15} className="text-[var(--green-primary)]" /> Connected to your institution</span>
        <span className="inline-flex items-center gap-2"><Briefcase size={15} className="text-[var(--green-primary)]" /> Live platform data</span>
      </div>
    </div>
  )
}
