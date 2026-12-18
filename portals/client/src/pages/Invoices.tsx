import { useEffect, useState } from 'react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Badge } from '../components/ui'
import { formatDate, formatMoney } from '@shared/lib/utils'

export default function InvoicesPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => { api.get<any>('/finance/invoices').then(r => setItems(r.items || [])).catch(e => setError(e.message)) }, [])
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Invoices & Payments</h1><p className="page-subtitle">Invoices issued for your cases.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Invoices" subtitle={`${items.length} invoice(s)`} />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]"><th className="px-5 py-3 font-medium">Number</th><th className="px-5 py-3 font-medium">Amount</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Issued</th></tr></thead>
          <tbody>{items.length === 0 ? <tr><td colSpan={4}><Empty message="No invoices." /></td></tr> : items.map(inv => (<tr key={inv.id} className="border-b border-[var(--border)] last:border-0"><td className="px-5 py-3 font-medium text-[var(--primary)]">{inv.number}</td><td className="px-5 py-3">{formatMoney(inv.amount, inv.currency)}</td><td className="px-5 py-3"><Badge status={inv.status} /></td><td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(inv.issued_at)}</td></tr>))}</tbody>
        </table></div>
      </Card>
    </div>
  )
}
