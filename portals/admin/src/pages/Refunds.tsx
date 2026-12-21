import { RotateCcw, RefreshCw } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi, formatDate, statusClass } from '@/api/useApi'

type Refund = {
  id: string
  amount?: number | string
  currency?: string
  status?: string
  reason?: string | null
  reference?: string | null
  invoice_id?: string | null
  institution_id?: string | null
  created_at?: string
  updated_at?: string
  [key: string]: any
}

function money(value: number | string | undefined, currency = 'USD') {
  const n = Number(value || 0)
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function Refunds() {
  const refunds = useApi<Refund[]>('/finance/refunds')
  const items = refunds.data || []
  const totalAmount = items.reduce((sum, r) => sum + Number(r.amount || 0), 0)
  const pending = items.filter((r) => ['pending', 'requested', 'processing'].includes(String(r.status || '').toLowerCase())).length
  const completed = items.filter((r) => ['completed', 'approved', 'paid', 'refunded'].includes(String(r.status || '').toLowerCase())).length

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Refunds"
          subtitle="Review refund records returned by the finance system."
          icon={<RotateCcw className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => void refunds.reload()}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />

        {refunds.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{refunds.error}</div>}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Refund records</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{items.length}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Pending / processing</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{pending}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Total amount (loaded)</p>
            <p className="mt-2 text-2xl font-bold" style={{ color: 'var(--primary)' }}>{money(totalAmount, items[0]?.currency || 'USD')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{completed} completed/approved</p>
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold text-foreground">Refund records</h3>
            <p className="page-subtitle">Data is loaded directly from <code className="text-xs">/finance/refunds</code>.</p>
          </div>
          {refunds.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading refunds…</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <RotateCcw className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No refund records</p>
              <p className="mt-1 text-sm text-muted-foreground">Refunds will appear here when they are created in the finance system.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['Date', 'Reference', 'Amount', 'Status', 'Reason', 'Invoice'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {items.map((r) => (
                    <tr key={r.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(r.created_at)}</td>
                      <td className="px-4 py-3 text-sm font-mono text-xs text-muted-foreground">{r.reference || r.id.slice(0, 8)}</td>
                      <td className="px-4 py-3 text-sm font-medium">{money(r.amount, r.currency || 'USD')}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(r.status || 'pending')}>{r.status || 'Pending'}</span></td>
                      <td className="px-4 py-3 text-sm text-muted-foreground max-w-[320px] truncate">{r.reason || '—'}</td>
                      <td className="px-4 py-3 text-sm font-mono text-xs text-muted-foreground">{r.invoice_id ? r.invoice_id.slice(0, 8) : '—'}</td>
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
