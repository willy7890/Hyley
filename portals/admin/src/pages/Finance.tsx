import { Wallet, RefreshCw } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { Paged, Invoice, LedgerEntry } from '@/api/types'

function money(value: number | string, currency = 'TZS') {
  const n = Number(value || 0)
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function Finance() {
  const invoices = useApi<Paged<Invoice>>('/finance/invoices?size=100')
  const ledger = useApi<LedgerEntry[]>('/finance/ledger')

  const totalBilled = (invoices.data?.items || []).reduce((sum, inv) => sum + Number(inv.amount || 0), 0)
  const paid = (invoices.data?.items || []).filter(i => i.status.toLowerCase() === 'paid').length

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Finance"
          subtitle="Invoices, payments and the append-only financial ledger."
          icon={<Wallet className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => { void invoices.reload(); void ledger.reload() }}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Invoices', value: invoices.data?.total ?? 0 },
            { label: 'Paid invoices', value: paid },
            { label: 'Total billed', value: money(totalBilled) },
          ].map(s => (
            <div key={s.label} className="surface-card p-5">
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <p className="mt-2 text-2xl font-bold text-foreground">{s.value}</p>
            </div>
          ))}
        </div>

        {(invoices.error || ledger.error) && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{invoices.error || ledger.error}</div>
        )}

        <div className="surface-card mb-6 overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">Invoices</h3>
            <p className="page-subtitle">Latest billing records across institutions</p>
          </div>
          {invoices.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading invoices…</div>
          ) : (invoices.data?.items.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No invoices recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['Number', 'Amount', 'Currency', 'Status', 'Description', 'Issued'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(invoices.data?.items || []).map(inv => (
                    <tr key={inv.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm font-medium text-primary">{inv.number}</td>
                      <td className="px-4 py-3 text-sm">{money(inv.amount, inv.currency)}</td>
                      <td className="px-4 py-3 text-sm">{inv.currency}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(inv.status)}>{inv.status}</span></td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{inv.description || '—'}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(inv.issued_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">Financial ledger</h3>
            <p className="page-subtitle">Append-only entries — client funds are never mixed with platform revenue</p>
          </div>
          {ledger.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading ledger…</div>
          ) : (ledger.data || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No ledger entries yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['Date', 'Direction', 'Kind', 'Description', 'Amount'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(ledger.data || []).map(entry => (
                    <tr key={entry.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(entry.created_at)}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(entry.direction === 'credit' ? 'Approved' : entry.direction)}>{entry.direction}</span></td>
                      <td className="px-4 py-3 text-sm">{entry.kind}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{entry.description || entry.reference_type || '—'}</td>
                      <td className="px-4 py-3 text-sm font-medium">{money(entry.amount)}</td>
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
