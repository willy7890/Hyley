import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2, Users, Briefcase, CreditCard, DollarSign, HeartPulse,
  AlertTriangle, FileText, Database, ArrowRight, RefreshCw, ShieldCheck,
  Activity, Clock3, CheckCircle2,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { formatDate } from '@/api/useApi'

type DashboardData = {
  total_institutions?: number
  institutions_by_status?: Record<string, number>
  total_users?: number
  total_clients?: number
  total_cases?: number
  total_documents?: number
  storage_bytes?: number
  subscriptions?: { total?: number; by_status?: Record<string, number> }
  revenue?: { confirmed_total?: number; currency_note?: string; by_currency?: Record<string, number> }
  system_health?: { overall?: string; checked_at?: string; checks?: Record<string, { status: string; detail?: string }> }
  alerts?: { total?: number; recent?: Array<{ id?: string; event_type?: string; severity?: string; created_at?: string; ip_address?: string; details?: any }> }
  security_alerts?: number
}

function money(value: number | string | undefined) {
  const n = Number(value || 0)
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function bytesLabel(bytes?: number) {
  const n = Number(bytes || 0)
  if (!n) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`
}

function statusTone(status: string) {
  const s = status.toLowerCase()
  if (['ok', 'healthy', 'approved', 'active', 'paid'].includes(s)) return { fg: 'var(--success)', bg: 'color-mix(in srgb, var(--success) 14%, transparent)', border: 'color-mix(in srgb, var(--success) 35%, transparent)' }
  if (['error', 'critical', 'failed', 'rejected', 'suspended'].includes(s)) return { fg: 'var(--destructive)', bg: 'color-mix(in srgb, var(--destructive) 14%, transparent)', border: 'color-mix(in srgb, var(--destructive) 35%, transparent)' }
  return { fg: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 14%, transparent)', border: 'color-mix(in srgb, var(--warning) 35%, transparent)' }
}

function MetricCard({
  label, value, detail, icon, accent = false,
}: { label: string; value: string | number; detail: string; icon: React.ReactNode; accent?: boolean }) {
  return (
    <div className="surface-card-hover relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold leading-tight tracking-tight text-foreground">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
        </div>
        <span className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] ${accent ? 'bg-[var(--green-tint)] text-[var(--primary)]' : 'bg-[var(--muted)] text-[var(--text-secondary)]'}`}>
          {icon}
        </span>
      </div>
    </div>
  )
}

const quickLinks = [
  { to: '/admin/verification', label: 'Institution Verification', desc: 'Review pending registrations and documents', icon: <ShieldCheck className="h-4 w-4" /> },
  { to: '/admin/users', label: 'Users & Access', desc: 'Manage accounts and role assignments', icon: <Users className="h-4 w-4" /> },
  { to: '/admin/payments', label: 'Payments', desc: 'Invoices and financial ledger activity', icon: <DollarSign className="h-4 w-4" /> },
  { to: '/admin/audit', label: 'Audit Logs', desc: 'Trace sensitive administrative actions', icon: <Activity className="h-4 w-4" /> },
]

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api<DashboardData>('/admin/dashboard'))
    } catch (e: any) {
      setError(e?.message || 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const breakdown = data?.institutions_by_status || {}
  const pendingCount = (breakdown['Pending Verification'] || 0) + (breakdown['Under Review'] || 0) + (breakdown['Draft'] || 0) + (breakdown['Submitted'] || 0) + (breakdown['More Information Required'] || 0)
  const approvedCount = breakdown['Approved'] || 0
  const health = data?.system_health
  const revenue = data?.revenue
  const alerts = data?.alerts?.recent || []
  const alertTotal = data?.alerts?.total ?? data?.security_alerts ?? 0

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Platform Overview"
          subtitle="A real-time view of platform health, institutions, activity, and governance signals."
          icon={<Building2 className="h-5 w-5" />}
          actions={
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--green-tint-strong)] bg-[var(--green-tint)] px-3 py-1.5 text-xs font-medium text-[var(--primary)]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--primary)' }} />
                Live data
              </span>
              <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>
          }
        />

        {error && <div className="mb-5 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: 'color-mix(in srgb, var(--destructive) 35%, transparent)', backgroundColor: 'color-mix(in srgb, var(--destructive) 10%, transparent)', color: 'var(--destructive)' }}>Dashboard data unavailable: {error}</div>}

        {/* Metrics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
          <MetricCard label="Institutions" value={data?.total_institutions ?? '—'} detail={`${approvedCount} approved · ${pendingCount} awaiting review`} icon={<Building2 className="h-5 w-5" />} accent />
          <MetricCard label="Users" value={data?.total_users ?? '—'} detail="Registered platform accounts" icon={<Users className="h-5 w-5" />} />
          <MetricCard label="Cases" value={data?.total_cases ?? '—'} detail={`${data?.total_clients ?? 0} client records`} icon={<Briefcase className="h-5 w-5" />} />
          <MetricCard label="Confirmed Revenue" value={revenue ? money(revenue.confirmed_total) : 'Restricted'} detail={revenue?.currency_note || 'Confirmed payments only'} icon={<DollarSign className="h-5 w-5" />} accent />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-8">
          <MetricCard label="Subscriptions" value={data?.subscriptions?.total ?? '—'} detail="Institution subscriptions" icon={<CreditCard className="h-5 w-5" />} />
          <MetricCard label="Documents" value={data?.total_documents ?? '—'} detail={`${bytesLabel(data?.storage_bytes)} stored`} icon={<FileText className="h-5 w-5" />} />
          <MetricCard label="System Health" value={health?.overall ?? 'Unknown'} detail={health?.checked_at ? `Checked ${formatDate(health.checked_at)}` : 'No probe recorded'} icon={<HeartPulse className="h-5 w-5" />} />
          <MetricCard label="Security Alerts" value={alertTotal} detail="High / critical signals" icon={<AlertTriangle className="h-5 w-5" />} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr] mb-6">
          {/* Status breakdown */}
          <div className="surface-card p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Governance</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Institutions by status</h3>
                <p className="mt-1 text-sm text-muted-foreground">Verification pipeline across the platform.</p>
              </div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--green-tint)', color: 'var(--primary)' }}>
                <ShieldCheck className="h-5 w-5" />
              </span>
            </div>
            {Object.keys(breakdown).length === 0 ? (
              <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground" style={{ borderColor: 'var(--border)' }}>
                No institution status data available.
              </div>
            ) : (
              <div className="space-y-3">
                {Object.entries(breakdown).map(([status, count]) => {
                  const total = Math.max(1, data?.total_institutions || 0)
                  const pct = Math.round((Number(count) / total) * 100)
                  const tone = statusTone(status)
                  return (
                    <div key={status}>
                      <div className="flex items-center justify-between text-sm mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tone.fg }} />
                          <span className="text-foreground">{status}</span>
                        </div>
                        <span className="font-medium text-foreground">{count} <span className="text-muted-foreground font-normal">({pct}%)</span></span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--muted)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: tone.fg }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Health & revenue */}
          <div className="surface-card p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Operations</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>System health</h3>
                <p className="mt-1 text-sm text-muted-foreground">Live service checks and revenue summary.</p>
              </div>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold`} style={{ ...(() => { const t = statusTone(health?.overall || 'unknown'); return { color: t.fg, backgroundColor: t.bg, borderColor: t.border }; })() }}>
                {health?.overall || 'Unknown'}
              </span>
            </div>

            <div className="space-y-3">
              {health?.checks ? Object.entries(health.checks).map(([name, v]) => {
                const tone = statusTone(v.status || 'unknown')
                return (
                  <div key={name} className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--muted)' }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: tone.fg }} />
                      <span className="text-sm capitalize text-foreground">{name.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: tone.fg }}>{v.status}</span>
                      {v.detail && <p className="text-[11px] text-muted-foreground mt-0.5">{v.detail}</p>}
                    </div>
                  </div>
                )
              }) : <p className="text-sm text-muted-foreground">No health checks reported.</p>}
            </div>

            <div className="mt-5 rounded-xl border p-4" style={{ borderColor: 'var(--green-tint-strong)', backgroundColor: 'var(--green-tint)' }}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--text-secondary)' }}>Confirmed revenue</p>
                  <p className="mt-1 text-2xl font-semibold" style={{ color: 'var(--primary)', fontFamily: '"Instrument Serif", Georgia, serif' }}>
                    {revenue ? money(revenue.confirmed_total) : 'Restricted / unavailable'}
                  </p>
                </div>
                <DollarSign className="h-5 w-5" style={{ color: 'var(--primary)' }} />
              </div>
              {revenue?.by_currency && Object.keys(revenue.by_currency).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(revenue.by_currency).map(([cur, amt]) => (
                    <span key={cur} className="rounded-full border px-2.5 py-1 text-[11px] font-medium" style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)', backgroundColor: 'var(--card)' }}>
                      {cur}: {Number(amt).toLocaleString()}
                    </span>
                  ))}
                </div>
              )}
              {revenue?.currency_note && <p className="mt-2 text-xs text-muted-foreground">{revenue.currency_note}</p>}
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          {/* Recent alerts */}
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b px-6 py-4" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h3 className="font-semibold text-foreground">Recent security alerts</h3>
                <p className="text-sm text-muted-foreground">Latest platform security signals.</p>
              </div>
              <Link to="/admin/audit" className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--primary)' }}>
                View audit <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {alerts.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8" style={{ color: 'var(--primary)' }} />
                <p className="text-sm font-medium text-foreground">No recent alerts</p>
                <p className="mt-1 text-sm text-muted-foreground">Security signals will appear here when recorded.</p>
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {alerts.slice(0, 6).map((a, i) => {
                  const tone = statusTone(a.severity || 'warning')
                  return (
                    <div key={a.id || i} className="flex items-start justify-between gap-4 px-6 py-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: tone.bg, color: tone.fg }}>
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{a.event_type || 'Security event'}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {a.ip_address ? `IP ${a.ip_address} · ` : ''}{formatDate(a.created_at)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: tone.fg, backgroundColor: tone.bg, borderColor: tone.border }}>
                        {a.severity || 'info'}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Quick links */}
          <div className="surface-card p-6">
            <div className="mb-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Quick access</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Administration modules</h3>
              <p className="mt-1 text-sm text-muted-foreground">Move directly into the areas that need attention.</p>
            </div>
            <div className="space-y-3">
              {quickLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="group flex items-center gap-4 rounded-xl border px-4 py-3.5 transition hover:-translate-y-[1px]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--muted)' }}
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--green-tint)', color: 'var(--primary)' }}>
                    {link.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{link.label}</p>
                    <p className="text-xs text-muted-foreground">{link.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" style={{ color: 'var(--text-secondary)' }} />
                </Link>
              ))}
            </div>
            <div className="mt-5 rounded-xl border px-4 py-3 flex items-center gap-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--gold-soft)' }}>
              <Clock3 className="h-4 w-4 shrink-0" style={{ color: 'var(--gold-accent)' }} />
              <p className="text-xs leading-5" style={{ color: 'var(--text-secondary)' }}>
                Showing real platform data from the admin dashboard endpoint. Values reflect the current backend state.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
