import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  FileText,
  FolderOpen,
  MessageSquare,
  Receipt,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { api } from '@shared/api/client'
import { formatDate } from '@shared/lib/utils'
import { useAuth, useBase } from '../App'
import { Badge, Card, CardHeader, Empty, StatCard } from '../components/ui'

type LegalCase = {
  id: string
  case_number?: string
  title?: string
  status?: string
  category?: string
  created_at?: string
  updated_at?: string
}
type Client = {
  id: string
  crn?: string
  status?: string
  created_at?: string
  user?: { full_name?: string; email?: string; crn?: string }
}
type Meeting = {
  id: string
  title?: string
  starts_at?: string
  status?: string
  location?: string
  description?: string
}
type DocumentRecord = {
  id: string
  title?: string
  file_name?: string
  category?: string
  status?: string
  created_at?: string
}
type Invoice = {
  id: string
  number?: string
  amount?: number | string
  currency?: string
  status?: string
  issued_at?: string
  due_at?: string
}
type Notification = {
  id: string
  title?: string
  body?: string
  created_at?: string
  is_read?: boolean
}
type Thread = {
  id: string
  title?: string
  last_message?: string | null
  last_at?: string
}
type InstitutionProfile = { id: string; name?: string; crn?: string; status?: string; email?: string }

async function fetchItems<T>(path: string): Promise<T[]> {
  const data = await api.get<unknown>(path)
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object' && 'items' in data) {
    return Array.isArray((data as { items?: unknown }).items) ? (data as { items: T[] }).items : []
  }
  return []
}

function displayName(value?: string | null, fallback = 'Unknown'): string {
  return value?.trim() || fallback
}

function currency(value: number | string | undefined, code = 'TZS'): string {
  const amount = typeof value === 'string' ? Number(value) : (value ?? 0)
  return new Intl.NumberFormat('en-TZ', { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(
    Number.isFinite(amount) ? amount : 0,
  )
}

function isPending(status?: string): boolean {
  const value = (status ?? '').toLowerCase()
  return value.includes('pending') || value.includes('review') || value.includes('processing') || value.includes('awaiting')
}

function Section({ title, subtitle, to, linkLabel, children }: {
  title: string
  subtitle?: string
  to?: string
  linkLabel?: string
  children: ReactNode
}) {
  const base = useBase()
  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={to ? (
          <Link to={`${base}${to}`} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-primary)] hover:underline">
            {linkLabel || 'View all'} <ArrowRight size={13} />
          </Link>
        ) : undefined}
      />
      {children}
    </Card>
  )
}

function Row({ icon, title, meta, trailing, badge, to }: {
  icon: ReactNode
  title: string
  meta?: string
  trailing?: ReactNode
  badge?: string
  to?: string
}) {
  const base = useBase()
  const content = (
    <div className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-[var(--muted)]/40">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--green-tint)] text-[var(--green-deep)]">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--text-main)]">{title}</p>
        {meta && <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{meta}</p>}
      </div>
      {badge && <Badge status={badge} />}
      {trailing && <div className="shrink-0 text-sm text-[var(--text-secondary)]">{trailing}</div>}
    </div>
  )
  return to ? <Link to={`${base}${to}`} className="block">{content}</Link> : content
}

export default function Dashboard() {
  const { me } = useAuth()
  const base = useBase()
  const [cases, setCases] = useState<LegalCase[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [threads, setThreads] = useState<Thread[]>([])
  const [institution, setInstitution] = useState<InstitutionProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [unavailable, setUnavailable] = useState<string[]>([])

  useEffect(() => {
    let active = true
    const load = async () => {
      const institutionId = me?.institution_ids?.[0]
      const requests = [
        fetchItems<LegalCase>('/cases').then((value) => active && setCases(value)),
        fetchItems<Client>('/clients').then((value) => active && setClients(value)),
        fetchItems<Meeting>('/collaboration/meetings').then((value) => active && setMeetings(value)),
        fetchItems<DocumentRecord>('/collaboration/documents').then((value) => active && setDocuments(value)),
        fetchItems<Invoice>('/finance/invoices').then((value) => active && setInvoices(value)),
        fetchItems<Notification>('/collaboration/notifications').then((value) => active && setNotifications(value)),
        fetchItems<Thread>('/collaboration/chat/threads').then((value) => active && setThreads(value)),
        institutionId
          ? api.get<InstitutionProfile>(`/institutions/${institutionId}`).then((value) => active && setInstitution(value))
          : Promise.resolve(),
      ]
      const results = await Promise.allSettled(requests)
      if (!active) return
      const failed = results
        .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
        .map((result) => result.reason instanceof Error ? result.reason.message : 'Data unavailable')
      if (failed.length) setUnavailable([...new Set(failed)])
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [me?.institution_ids])

  const roles = useMemo(() => (me?.roles ?? []).map((role) => role.toUpperCase()), [me?.roles])
  const isInstitutionAdmin = roles.includes('INSTITUTION_ADMIN')
  const firstName = displayName(me?.full_name?.split(' ')[0], 'there')
  const activeCases = useMemo(
    () => cases.filter((item) => !['closed', 'completed', 'decided', 'dismissed'].includes((item.status ?? '').toLowerCase())),
    [cases],
  )
  const upcomingMeetings = useMemo(
    () => meetings
      .filter((item) => item.starts_at && new Date(item.starts_at).getTime() > Date.now())
      .sort((a, b) => new Date(a.starts_at!).getTime() - new Date(b.starts_at!).getTime()),
    [meetings],
  )
  const recentCases = useMemo(
    () => [...cases].sort((a, b) => new Date(b.updated_at ?? b.created_at ?? 0).getTime() - new Date(a.updated_at ?? a.created_at ?? 0).getTime()).slice(0, 5),
    [cases],
  )
  const pendingDocuments = useMemo(() => documents.filter((item) => isPending(item.status)), [documents])
  const unpaidInvoices = useMemo(() => invoices.filter((item) => !['paid', 'settled', 'completed'].includes((item.status ?? '').toLowerCase())), [invoices])
  const paidInvoices = useMemo(() => invoices.filter((item) => ['paid', 'settled', 'completed'].includes((item.status ?? '').toLowerCase())), [invoices])
  const totalCollected = useMemo(
    () => paidInvoices.reduce((sum, item) => sum + (typeof item.amount === 'string' ? Number(item.amount) : (item.amount ?? 0)), 0),
    [paidInvoices],
  )
  const collectionCurrency = paidInvoices.find((item) => item.currency)?.currency ?? 'TZS'
  const unreadNotifications = useMemo(() => notifications.filter((item) => !item.is_read), [notifications])

  return (
    <div className="space-y-6 fade-in-up">
      {unavailable.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-4 py-3 text-sm text-[var(--warning)]">
          Some workspace data is unavailable right now: {unavailable.join('; ')}. Available sections below reflect live Hyley records only.
        </div>
      )}

      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] px-6 py-7 shadow-sm sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-32 h-64 w-64 rounded-full bg-[color-mix(in_srgb,var(--gold-accent)_10%,transparent)] blur-3xl" />
        <div className="relative grid gap-7 lg:grid-cols-[1.35fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[var(--green-tint-strong)] bg-[var(--green-tint)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">
              <Scale size={13} /> {isInstitutionAdmin ? 'Institution workspace' : 'Legal professional workspace'}
            </p>
            <h1 className="mt-4 font-serif text-3xl leading-tight text-[var(--text-main)] sm:text-4xl">Welcome back, {firstName}.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)] sm:text-base">
              {isInstitutionAdmin
                ? 'Oversee your institution’s people, matters, documents and finances from one secure workspace.'
                : 'Your matters, clients, documents and schedule — organised so you can focus on the work that matters.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={`${base}/cases`} className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-foreground)] shadow-[0_8px_24px_color-mix(in_srgb,var(--primary)_25%,transparent)] transition hover:bg-[var(--primary-hover)]">
                Open cases <ArrowRight size={15} />
              </Link>
              <Link to={`${base}/documents`} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] transition hover:border-[var(--primary)] hover:bg-[var(--muted)]">
                Review documents
              </Link>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card)_60%,var(--muted))] p-5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)]">Today at a glance</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
                <p className="text-xs text-[var(--text-secondary)]">Active cases</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : activeCases.length}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
                <p className="text-xs text-[var(--text-secondary)]">Upcoming meetings</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : upcomingMeetings.length}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
                <p className="text-xs text-[var(--text-secondary)]">Pending documents</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : pendingDocuments.length}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
                <p className="text-xs text-[var(--text-secondary)]">Unread notices</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : unreadNotifications.length}</p>
              </div>
            </div>
            {upcomingMeetings[0] && (
              <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3.5">
                <p className="text-xs font-semibold text-[var(--primary)]">Next meeting</p>
                <p className="mt-1 truncate text-sm font-medium text-[var(--text-main)]">{displayName(upcomingMeetings[0].title, 'Legal consultation')}</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{formatDate(upcomingMeetings[0].starts_at)} · {upcomingMeetings[0].location || 'Location to be confirmed'}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active cases" value={loading ? '—' : activeCases.length} icon={<Briefcase size={20} />} />
        <StatCard label="Clients" value={loading ? '—' : clients.length} icon={<Users size={20} />} tint="bg-[var(--green-tint)] text-[var(--primary)]" />
        <StatCard label="Documents" value={loading ? '—' : documents.length} icon={<FileText size={20} />} tint="bg-[var(--gold-soft)] text-[var(--gold-accent)]" />
        <StatCard label="Collected" value={loading ? '—' : currency(totalCollected, collectionCurrency)} icon={<Receipt size={20} />} tint="bg-[var(--muted)] text-[var(--text-main)]" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <Section title="Case overview" subtitle={`${cases.length} registered matter${cases.length === 1 ? '' : 's'}`} to="/cases" linkLabel="Case register">
            <div className="divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading cases..." /> : recentCases.length === 0 ? (
                <Empty message="No cases have been registered yet." />
              ) : recentCases.map((item) => (
                <Row
                  key={item.id}
                  to="/cases"
                  icon={<Briefcase size={16} />}
                  title={displayName(item.title, 'Untitled matter')}
                  meta={`${item.case_number || 'CRN pending'} · ${formatDate(item.created_at)}`}
                  badge={item.status || 'open'}
                />
              ))}
            </div>
          </Section>

          <Section title="Meetings" subtitle="Scheduled consultations and case discussions" to="/calendar" linkLabel="Calendar">
            <div className="divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading meetings..." /> : meetings.length === 0 ? (
                <Empty message="No meetings are scheduled." />
              ) : meetings.slice(0, 5).map((item) => (
                <Row
                  key={item.id}
                  to="/calendar"
                  icon={<CalendarDays size={16} />}
                  title={displayName(item.title, 'Legal meeting')}
                  meta={`${formatDate(item.starts_at)} · ${item.location || 'Location to be confirmed'}`}
                  trailing={item.status ? <Badge status={item.status} /> : undefined}
                />
              ))}
            </div>
          </Section>

          <Section title="Documents" subtitle="Case records and uploaded files" to="/documents" linkLabel="Documents">
            <div className="divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading documents..." /> : documents.length === 0 ? (
                <Empty message="No documents have been uploaded." />
              ) : documents.slice(0, 5).map((item) => (
                <Row
                  key={item.id}
                  to="/documents"
                  icon={<FolderOpen size={16} />}
                  title={displayName(item.title || item.file_name, 'Untitled document')}
                  meta={`${item.category?.replace(/_/g, ' ') || 'general'} · ${formatDate(item.created_at)}`}
                  badge={item.status || 'available'}
                />
              ))}
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Clients" subtitle="Institution client registry" to="/clients" linkLabel="Registry">
            <div className="divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading clients..." /> : clients.length === 0 ? (
                <Empty message="No clients have been registered." />
              ) : clients.slice(0, 5).map((item) => (
                <Row
                  key={item.id}
                  to="/clients"
                  icon={<Users size={16} />}
                  title={displayName(item.user?.full_name, item.user?.email || `Client ${item.id.slice(0, 8)}`)}
                  meta={`CRN ${item.user?.crn || item.crn || 'pending'} · ${item.user?.email || 'No email on file'}`}
                  badge={item.status || 'active'}
                />
              ))}
            </div>
          </Section>

          <Section title="Action items" subtitle="Derived from live cases, documents and invoices">
            <div className="divide-y divide-[var(--border)]">
              <Row to="/documents" icon={<FolderOpen size={16} />} title="Documents awaiting review" meta="Updates are based on document status" trailing={loading ? '—' : pendingDocuments.length} />
              <Row to="/invoices" icon={<Receipt size={16} />} title="Invoices awaiting payment" meta="Updates are based on invoice status" trailing={loading ? '—' : unpaidInvoices.length} />
              <Row to="/tracker" icon={<CheckCircle2 size={16} />} title="Matters currently active" meta="Open, pending and in-progress cases" trailing={loading ? '—' : activeCases.length} />
            </div>
          </Section>

          <Section title="Messages" subtitle="Case and institution conversations" to="/messages" linkLabel="Messages">
            <div className="divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading conversations..." /> : threads.length === 0 ? (
                <Empty message="No conversations yet." />
              ) : threads.slice(0, 5).map((item) => (
                <Row
                  key={item.id}
                  to="/messages"
                  icon={<MessageSquare size={16} />}
                  title={displayName(item.title, 'Conversation')}
                  meta={item.last_message || `Updated ${formatDate(item.last_at)}`}
                  trailing={formatDate(item.last_at)}
                />
              ))}
            </div>
          </Section>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Section title="Financial overview" subtitle="Invoice-based reporting from live finance records" to="/invoices" linkLabel="Finance">
          <div className="p-5">
            <div className="rounded-xl bg-[var(--muted)] p-4">
              <p className="text-sm text-[var(--text-secondary)]">Total collected</p>
              <p className="mt-1 text-2xl font-semibold text-[var(--text-main)]">{loading ? '—' : currency(totalCollected, collectionCurrency)}</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{paidInvoices.length} settled invoice{paidInvoices.length === 1 ? '' : 's'}</p>
            </div>
            <div className="mt-4 divide-y divide-[var(--border)]">
              {loading ? <Empty message="Loading invoices..." /> : invoices.length === 0 ? (
                <Empty message="No invoices have been issued." />
              ) : invoices.slice(0, 4).map((item) => (
                <Row
                  key={item.id}
                  to="/invoices"
                  icon={<Receipt size={16} />}
                  title={item.number ? `Invoice ${item.number}` : 'Invoice'}
                  meta={`Issued ${formatDate(item.issued_at)} · due ${formatDate(item.due_at)}`}
                  trailing={currency(item.amount, item.currency || collectionCurrency)}
                  badge={item.status || 'pending'}
                />
              ))}
            </div>
          </div>
        </Section>

        <Section title="Institution activity" subtitle="People and records in your institution workspace">
          <div className="p-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs text-[var(--text-secondary)]">Institution</p>
                <p className="mt-1 truncate text-sm font-semibold text-[var(--text-main)]">{institution?.name || 'Your institution'}</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs text-[var(--text-secondary)]">Verification</p>
                <p className="mt-1 truncate text-sm font-semibold text-[var(--text-main)]">{institution?.status || 'See verification'}</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs text-[var(--text-secondary)]">Clients</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : clients.length}</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs text-[var(--text-secondary)]">Cases</p>
                <p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{loading ? '—' : cases.length}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-[var(--green-tint)]/60 p-4">
              <ShieldCheck size={18} className="shrink-0 text-[var(--green-deep)]" />
              <p className="text-xs text-[var(--text-secondary)]">
                Access is scoped to institution {me?.institution_ids?.length ? me.institution_ids.map((id) => id.slice(0, 8)).join(', ') : 'records linked to your account'}.
              </p>
            </div>
            <Link to={`${base}/team`} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-primary)] hover:underline">
              Manage staff and roles <ArrowRight size={13} />
            </Link>
          </div>
        </Section>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Section title="Notifications" subtitle="Recent platform updates" to="/notifications" linkLabel="Inbox">
          <div className="divide-y divide-[var(--border)]">
            {loading ? <Empty message="Loading notifications..." /> : notifications.length === 0 ? (
              <Empty message="No notifications yet." />
            ) : notifications.slice(0, 5).map((item) => (
              <Row
                key={item.id}
                to="/notifications"
                icon={<MessageSquare size={16} />}
                title={displayName(item.title, 'Notification')}
                meta={item.body || formatDate(item.created_at)}
                trailing={!item.is_read ? <span className="h-2 w-2 rounded-full bg-[var(--green-primary)]" /> : undefined}
              />
            ))}
          </div>
        </Section>

        <Card>
          <CardHeader title="Legal research" subtitle="Planned external integrations" />
          <div className="space-y-3 p-5">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]"><BookOpen size={16} /> TanzLII</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Planned · Tanzanian legal information and judgments.</p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]"><Scale size={16} /> NALIS</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Planned · National legal information service.</p>
            </div>
            <p className="text-xs leading-6 text-[var(--text-secondary)]">
              These research connections are planned and are not yet active. All information shown elsewhere on this dashboard comes from your live Hyley account.
            </p>
          </div>
        </Card>
      </section>
    </div>
  )
}
