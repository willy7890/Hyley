import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Empty, Badge } from '../components/ui'
import { formatDate, formatMoney } from '@shared/lib/utils'

export default function InvoicesPage() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ amount: '', currency: 'TZS', description: '', case_id: '', client_id: '' })
  const load = () => { setLoading(true); api.get<any>('/finance/invoices').then(r => setItems(r.items || [])).catch(e => setError(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { void load() }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    try {
      const payload: any = { amount: Number(form.amount), currency: form.currency, description: form.description }
      if (form.case_id) payload.case_id = form.case_id
      if (form.client_id) payload.client_id = form.client_id
      await api.post('/finance/invoices', payload)
      setShow(false); setForm({ amount: '', currency: 'TZS', description: '', case_id: '', client_id: '' }); load()
    } catch (err: any) { setError(err.message) }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div><h1 className="page-title">Invoices & Payments</h1><p className="page-subtitle">Create invoices, track payment status, and keep client billing transparent.</p></div>
        <Button onClick={() => setShow(v => !v)}><Plus size={16} /> New invoice</Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {show && <Card><CardHeader title="Create invoice" /><form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div><label className="form-label">Amount</label><Input type="number" min="0" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} required /></div>
        <div><label className="form-label">Currency</label><Input value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })} /></div>
        <div><label className="form-label">Case ID (optional)</label><Input value={form.case_id} onChange={e => setForm({ ...form, case_id: e.target.value })} /></div>
        <div><label className="form-label">Client ID (optional)</label><Input value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} /></div>
        <div className="md:col-span-2"><label className="form-label">Description</label><Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
        <div className="md:col-span-2 flex gap-3"><Button type="submit">Create invoice</Button><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button></div>
      </form></Card>}
      <Card>
        <CardHeader title="Invoices" subtitle={`${items.length} invoice(s)`} />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
            <th className="px-5 py-3 font-medium">Number</th><th className="px-5 py-3 font-medium">Amount</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Description</th><th className="px-5 py-3 font-medium">Issued</th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={5}><Empty message="Loading invoices..." /></td></tr> :
             items.length === 0 ? <tr><td colSpan={5}><Empty message="No invoices yet." /></td></tr> :
             items.map(inv => (<tr key={inv.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
              <td className="px-5 py-3 font-medium text-[var(--primary)]">{inv.number}</td>
              <td className="px-5 py-3">{formatMoney(inv.amount, inv.currency)}</td>
              <td className="px-5 py-3"><Badge status={inv.status} /></td>
              <td className="px-5 py-3 text-[var(--text-secondary)]">{inv.description || '—'}</td>
              <td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(inv.issued_at)}</td>
            </tr>))}
          </tbody>
        </table></div>
      </Card>
    </div>
  )
}
