import { BarChart3, RefreshCw, Building2, DollarSign, RotateCcw, Users } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { Paged, Invoice, Institution } from '@/api/types'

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
  system_health?: { overall?: string; checked_at?: string }
  alerts?: { total?: number }
  security_alerts?: number
}

type Refund = { id: string; amount?: number | string; currency?: string; status?: string; created_at?: string; [k: string]: any }

function money(value: number | string | undefined, currency = 'TZS') {
  const n = Number(value || 0)
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold text-foreground">{typeof value === 'number' ? value.toLocaleString() : value}</span>
    </div>
  )
}

export default function Reports() {
  const dashboard = useApi<DashboardData>('/admin/dashboard')
  const invoices = useApi<Paged<Invoice>>('/finance/invoices?size=100')
  const refunds = useApi<Refund[]>('/finance/refunds')
  const institutions = useApi<Paged<Institution>>('/institutions?size=100')

  const loading = dashboard.loading || invoices.loading || refunds.loading || institutions.loading
  const error = dashboard.error || invoices.error || refunds.error || institutions.error

  const d = dashboard.data
  const invItems = invoices.data?.items || []
  const refItems = refunds.data || []
  const instItems = institutions.data?.items || []

  const paidInvoices = invItems.filter((i) => String(i.status).toLowerCase() === 'paid')
  const pendingInvoices = invItems.filter((i) => ['pending', 'unpaid', 'overdue'].includes(String(i.status).toLowerCase()))
  const totalBilled = invItems.reduce((s, i) => s + Number(i.amount || 0), 0)
  const totalPaid = paidInvoices.reduce((s, i) => s + Number(i.amount || 0), 0)
  const totalRefunds = refItems.reduce((s, r) => s + Number(r.amount || 0), 0)

  const instByStatus: Record<string, number> = d?.institutions_by_status || {}
  // fallback derive from institutions list if dashboard breakdown missing
  const derivedInstStatus = Object.keys(instByStatus).length > 0 ? instByStatus : instItems.reduce((acc, i) => { acc[i.status] = (acc[i.status] || 0) + 1; return acc }, {} as Record<string, number>)
  const instTotal = d?.total_institutions ?? institutions.data?.total ?? instItems.length

  const subByStatus = d?.subscriptions?.by_status || {}

  const reloadAll = () => { void dashboard.reload(); void invoices.reload(); void refunds.reload(); void institutions.reload() }

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Reports"
          subtitle="Operational summaries derived from live platform data. No fabricated figures."
          icon={<BarChart3 className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={reloadAll} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</Button>}
        />

        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="surface-card p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Institutions</p><Building2 className="h-4 w-4 text-muted-foreground" /></div>
            <p className="mt-2 text-2xl font-bold text-foreground">{instTotal}</p>
            <p className="mt-1 text-xs text-muted-foreground">From admin dashboard / institutions</p>
          </div>
          <div className="surface-card p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Users</p><Users className="h-4 w-4 text-muted-foreground" /></div>
            <p className="mt-2 text-2xl font-bold text-foreground">{d?.total_users ?? '—'}</p>
            <p className="mt-1 text-xs text-muted-foreground">{d?.total_clients ?? 0} clients · {d?.total_cases ?? 0} cases</p>
          </div>
          <div className="surface-card p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Billed (loaded invoices)</p><DollarSign className="h-4 w-4 text-muted-foreground" /></div>
            <p className="mt-2 text-2xl font-bold" style={{ color: 'var(--primary)' }}>{money(totalBilled)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Paid: {money(totalPaid)}</p>
          </div>
          <div className="surface-card p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">Refunds (loaded)</p><RotateCcw className="h-4 w-4 text-muted-foreground" /></div>
            <p className="mt-2 text-2xl font-bold text-foreground">{money(totalRefunds, refItems[0]?.currency || 'TZS')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{refItems.length} refund record(s)</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">Institution status summary</h3>
            <p className="page-subtitle mb-4">Real counts by institution status.</p>
            {Object.keys(derivedInstStatus).length === 0 ? (
              <p className="text-sm text-muted-foreground">No institution status data available.</p>
            ) : (
              <div>
                {Object.entries(derivedInstStatus).map(([status, count]) => {
                  const pct = instTotal > 0 ? Math.round((Number(count) / instTotal) * 100) : 0
                  return (
                    <div key={status} className="py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex items-center justify-between gap-4 text-sm mb-1.5">
                        <span className="text-foreground">{status}</span>
                        <span className="font-medium text-foreground">{count} <span className="text-muted-foreground font-normal">({pct}%)</span></span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#EDF2EE' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--primary)' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">Finance summary</h3>
            <p className="page-subtitle mb-4">Derived from invoices and refunds endpoints.</p>
            <div>
              <StatRow label="Invoices (loaded)" value={invItems.length} />
              <StatRow label="Paid invoices" value={paidInvoices.length} />
              <StatRow label="Pending / unpaid invoices" value={pendingInvoices.length} />
              <StatRow label="Total billed" value={money(totalBilled)} />
              <StatRow label="Total paid (invoice amount)" value={money(totalPaid)} />
              <StatRow label="Refund records" value={refItems.length} />
              <StatRow label="Total refunds" value={money(totalRefunds, refItems[0]?.currency || 'TZS')} />
              <StatRow label="Confirmed revenue (dashboard)" value={d?.revenue ? money(d.revenue.confirmed_total) : 'Restricted / unavailable'} />
            </div>
            {d?.revenue?.currency_note && <p className="mt-3 text-xs text-muted-foreground">{d.revenue.currency_note}</p>}
          </div>

          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">Subscription summary</h3>
            <p className="page-subtitle mb-4">From the admin dashboard endpoint.</p>
            <StatRow label="Total subscriptions" value={d?.subscriptions?.total ?? '—'} />
            {Object.keys(subByStatus).length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No subscription status breakdown available.</p>
            ) : (
              <div className="mt-2">
                {Object.entries(subByStatus).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between gap-4 py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                    <span className="text-sm text-muted-foreground">{status}</span>
                    <span className="badge badge-neutral">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">Platform & system snapshot</h3>
            <p className="page-subtitle mb-4">Real-time operational indicators.</p>
            <StatRow label="Total users" value={d?.total_users ?? '—'} />
            <StatRow label="Total clients" value={d?.total_clients ?? '—'} />
            <StatRow label="Total cases" value={d?.total_cases ?? '—'} />
            <StatRow label="Documents" value={d?.total_documents ?? '—'} />
            <StatRow label="System health" value={d?.system_health?.overall ?? 'Unknown'} />
            <StatRow label="Security alerts" value={d?.alerts?.total ?? d?.security_alerts ?? '—'} />
            <StatRow label="Health checked at" value={d?.system_health?.checked_at ? formatDate(d.system_health.checked_at) : '—'} />
          </div>
        </div>

        <div className="surface-card mt-6 overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold text-foreground">Recent invoices (loaded)</h3>
            <p className="page-subtitle">A quick reference from the finance invoices endpoint.</p>
          </div>
          {invoices.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading invoices…</div>
          ) : invItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No invoices available.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['Number', 'Amount', 'Status', 'Issued'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {invItems.slice(0, 8).map((inv) => (
                    <tr key={inv.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm font-medium" style={{ color: 'var(--primary)' }}>{inv.number}</td>
                      <td className="px-4 py-3 text-sm">{money(inv.amount, inv.currency)}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(inv.status)}>{inv.status}</span></td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(inv.issued_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
