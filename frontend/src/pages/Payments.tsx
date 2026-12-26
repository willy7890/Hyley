import { useCallback, useEffect, useState } from 'react'
import { CreditCard, Eye, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api, API_BASE, tokenStore } from '@/api/client'
import type { Invoice, LedgerEntry } from '@/api/types'

type SubPayment = {
  id: string
  plan: string | null
  institution_name: string | null
  amount: number
  currency: string
  claimed_amount: number | null
  status: string
  display_status?: string
  method: string | null
  transaction_id: string | null
  payment_date: string | null
  has_receipt: boolean
  submitted_at: string | null
  verified_by_email: string | null
  verified_at: string | null
  rejection_reason: string | null
  created_at: string
  expected_amount?: number | null
}

const fmtTZS = (n?: number | null) => (n === null || n === undefined ? '—' : `TZS ${Number(n).toLocaleString('en-US')}`)
const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleString() : '—')
const statusLabel = (p: SubPayment) =>
  p.status === 'Pending' ? (p.submitted_at ? 'Pending verification' : 'Awaiting submission')
  : p.status === 'Paid' ? 'Approved'
  : p.status === 'Rejected' ? 'Rejected'
  : p.status

export default function Payments() {
  const [payments, setPayments] = useState<SubPayment[]>([])
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [filters, setFilters] = useState({ q: '', status: '', plan: '', date_from: '', date_to: '' })
  const [selected, setSelected] = useState<SubPayment | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [subPage, setSubPage] = useState(1)
  const [finInvoices, setFinInvoices] = useState<Invoice[]>([])
  const [finTotal, setFinTotal] = useState(0)
  const [finLedger, setFinLedger] = useState<LedgerEntry[]>([])
  const [finError, setFinError] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const params = new URLSearchParams()
      if (filters.status) params.set('status', filters.status)
      if (filters.plan) params.set('plan', filters.plan)
      if (filters.q) params.set('q', filters.q)
      if (filters.date_from) params.set('date_from', filters.date_from)
      if (filters.date_to) params.set('date_to', filters.date_to)
      params.set('page', String(subPage))
      params.set('size', '20')
      const qs = params.toString()
      const [list, pending, paid, rejected] = await Promise.all([
        api<SubPayment[]>(`/subscriptions/payments${qs ? `?${qs}` : ''}`),
        api<SubPayment[]>('/subscriptions/payments?status=Pending'),
        api<SubPayment[]>('/subscriptions/payments?status=Paid'),
        api<SubPayment[]>('/subscriptions/payments?status=Rejected'),
      ])
      setPayments(list)
      setCounts({ pending: pending.length, approved: paid.length, rejected: rejected.length })
      try {
        const [inv, led] = await Promise.all([
          api<{ items: Invoice[]; total: number }>('/finance/invoices?size=100'),
          api<LedgerEntry[]>('/finance/ledger'),
        ])
        setFinInvoices(inv.items || []); setFinTotal(inv.total ?? (inv.items || []).length); setFinLedger(led || []); setFinError('')
      } catch (e: any) { setFinError(e?.message || 'Failed to load finance records') }
    } catch (e: any) {
      setError(e?.message || 'Failed to load subscription payments')
    } finally { setLoading(false) }
  }, [filters, subPage])

  useEffect(() => { setSubPage(1) }, [filters])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    api<{ is_superadmin?: boolean }>('/auth/me').then(me => setIsSuperAdmin(Boolean(me?.is_superadmin))).catch(() => {})
  }, [])

  const openDetail = async (p: SubPayment) => {
    setError(''); setConfirming(false); setRejectReason('')
    try {
      const detail = await api<SubPayment>(`/subscriptions/payments/${p.id}`)
      setSelected(detail)
    } catch (e: any) { setError(e?.message || 'Failed to load payment details') }
  }

  const previewReceipt = async (p: SubPayment) => {
    try {
      const res = await fetch(`${API_BASE}/subscriptions/payments/${p.id}/receipt`, {
        headers: { Authorization: `Bearer ${tokenStore.get() || ''}` },
      })
      if (!res.ok) throw new Error('Receipt could not be loaded')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
    } catch (e: any) { setError(e?.message || 'Receipt could not be loaded') }
  }

  const decide = async (decision: 'approve' | 'reject') => {
    if (!selected) return
    if (decision === 'reject' && !rejectReason.trim()) { setError('A rejection reason is mandatory.'); return }
    setBusy(true); setError(''); setMessage('')
    try {
      const res: any = await api(`/subscriptions/payments/${selected.id}/verify`, {
        method: 'POST',
        body: JSON.stringify(decision === 'approve'
          ? { decision: 'approve' }
          : { decision: 'reject', rejection_reason: rejectReason.trim() }),
      })
      setMessage(decision === 'approve'
        ? `Payment approved. ${res.plan} subscription activated for the institution.`
        : 'Payment rejected. The institution has been notified with your reason.')
      setSelected(null); setConfirming(false); setRejectReason('')
      await load()
    } catch (e: any) {
      setError(e?.message || 'Verification failed')
    } finally { setBusy(false) }
  }

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Subscription Payments"
          subtitle="Review submitted payments and verify them before plan activation."
          icon={<CreditCard className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!isSuperAdmin && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            You can review payments, but only the authorized Super Administrator account can approve or reject them.
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3 mb-6">
          {[
            { label: 'Pending verification', value: counts.pending },
            { label: 'Approved', value: counts.approved },
            { label: 'Rejected', value: counts.rejected },
          ].map(s => (
            <div key={s.label} className="surface-card p-5">
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <p className="mt-1 text-2xl font-bold">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="surface-card p-4 mb-6 grid gap-3 md:grid-cols-5">
          <input className="form-input" placeholder="Search institution or reference" value={filters.q}
            onChange={e => setFilters({ ...filters, q: e.target.value })} />
          <select className="form-input" value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}>
            <option value="">All statuses</option>
            <option value="Pending">Pending verification</option>
            <option value="Paid">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <select className="form-input" value={filters.plan} onChange={e => setFilters({ ...filters, plan: e.target.value })}>
            <option value="">All plans</option>
            <option value="FREE">FREE</option>
            <option value="COMPACT">COMPACT</option>
            <option value="ULTIMATE">ULTIMATE</option>
            <option value="ENTERPRISE">ENTERPRISE</option>
          </select>
          <input type="date" className="form-input" value={filters.date_from} onChange={e => setFilters({ ...filters, date_from: e.target.value })} />
          <input type="date" className="form-input" value={filters.date_to} onChange={e => setFilters({ ...filters, date_to: e.target.value })} />
        </div>

        <div className="surface-card overflow-x-auto">
          {loading ? <p className="p-6 text-sm text-muted-foreground">Loading payments…</p> : payments.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No subscription payments match these filters.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground border-b">
                  <th className="p-3">Date</th><th className="p-3">Institution</th><th className="p-3">Plan</th>
                  <th className="p-3">Expected</th><th className="p-3">Claimed</th><th className="p-3">Reference</th>
                  <th className="p-3">Status</th><th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3 whitespace-nowrap">{fmtDate(p.created_at)}</td>
                    <td className="p-3">{p.institution_name || '—'}</td>
                    <td className="p-3">{p.plan || '—'}</td>
                    <td className="p-3 font-medium">{fmtTZS(p.amount)}</td>
                    <td className="p-3">{fmtTZS(p.claimed_amount)}</td>
                    <td className="p-3">{p.transaction_id || '—'}</td>
                    <td className="p-3"><span className="badge badge-neutral">{statusLabel(p)}</span></td>
                    <td className="p-3">
                      <Button variant="outline" size="sm" onClick={() => void openDetail(p)}><Eye className="h-4 w-4" /> Review</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex items-center gap-3 mt-4">
          <Button variant="outline" size="sm" disabled={subPage <= 1 || loading} onClick={() => setSubPage(p => Math.max(1, p - 1))}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {subPage}</span>
          <Button variant="outline" size="sm" disabled={loading || payments.length < 20} onClick={() => setSubPage(p => p + 1)}>Next</Button>
        </div>

        {selected && (
          <div className="surface-card mt-6 p-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h3 className="font-semibold text-base">Payment review — {selected.institution_name || 'Institution'}</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {selected.plan} plan · Expected {fmtTZS(selected.expected_amount ?? selected.amount)} · Claimed {fmtTZS(selected.claimed_amount)} · Status: {statusLabel(selected)}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}>Close</Button>
            </div>
            <dl className="grid gap-2 md:grid-cols-2 text-sm mt-4">
              <div><dt className="text-muted-foreground">Payment method</dt><dd>{selected.method || '—'}</dd></div>
              <div><dt className="text-muted-foreground">Transaction reference</dt><dd>{selected.transaction_id || '—'}</dd></div>
              <div><dt className="text-muted-foreground">Payment date</dt><dd>{fmtDate(selected.payment_date)}</dd></div>
              <div><dt className="text-muted-foreground">Submitted</dt><dd>{fmtDate(selected.submitted_at)}</dd></div>
              <div><dt className="text-muted-foreground">Receipt</dt>
                <dd>{selected.has_receipt
                  ? <button type="button" className="text-primary underline" onClick={() => void previewReceipt(selected)}>Preview receipt</button>
                  : 'None uploaded'}</dd></div>
              <div><dt className="text-muted-foreground">Verified by</dt>
                <dd>{selected.verified_by_email ? `${selected.verified_by_email} · ${fmtDate(selected.verified_at)}` : '—'}</dd></div>
              {selected.rejection_reason && (
                <div><dt className="text-muted-foreground">Rejection reason</dt><dd>{selected.rejection_reason}</dd></div>
              )}
            </dl>

            {selected.status === 'Pending' && isSuperAdmin && (
              <div className="mt-5 border-t pt-4">
                {confirming ? (
                  <div className="rounded-lg border border-primary px-4 py-3 text-sm">
                    <p className="font-medium flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Confirm approval?</p>
                    <p className="text-muted-foreground mt-1">
                      Approving activates the {selected.plan} plan for this institution for one monthly period.
                      Expected {fmtTZS(selected.expected_amount ?? selected.amount)} vs claimed {fmtTZS(selected.claimed_amount)} · Reference {selected.transaction_id || '—'}.
                    </p>
                    <div className="flex gap-2 mt-3">
                      <Button size="sm" disabled={busy} onClick={() => void decide('approve')}>{busy ? 'Approving…' : 'Confirm approval'}</Button>
                      <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Back</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => setConfirming(true)}><ShieldCheck className="h-4 w-4" /> Approve payment</Button>
                    </div>
                    <div className="flex-1 min-w-64">
                      <label className="form-label" htmlFor="reject-reason">Rejection reason (mandatory)</label>
                      <textarea id="reject-reason" className="form-input w-full" rows={2} value={rejectReason}
                        onChange={e => setRejectReason(e.target.value)} placeholder="Reason shown to the institution…" />
                      <Button size="sm" variant="destructive" className="mt-2" disabled={busy || !rejectReason.trim()}
                        onClick={() => void decide('reject')}>
                        <XCircle className="h-4 w-4" /> Reject payment
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {selected.status === 'Pending' && !isSuperAdmin && (
              <p className="mt-4 text-sm text-muted-foreground">Only the authorized Super Administrator can approve or reject this payment.</p>
            )}
          </div>
        )}

        {/* B. Finance invoices & ledger (existing functionality, preserved) */}
        <h2 className="mt-10 mb-4 text-lg font-semibold">Finance Invoices &amp; Ledger</h2>
        {finError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{finError}</div>}
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          {[
            { label: 'Invoices', value: finTotal },
            { label: 'Paid invoices', value: finInvoices.filter(i => i.status.toLowerCase() === 'paid').length },
            { label: 'Pending/unpaid', value: finInvoices.filter(i => i.status.toLowerCase() !== 'paid').length },
            { label: 'Total billed', value: fmtTZS(finInvoices.reduce((s, i) => s + Number(i.amount || 0), 0)) },
          ].map(s => (
            <div key={s.label} className="surface-card p-5">
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <p className="mt-1 text-2xl font-bold">{s.value}</p>
            </div>
          ))}
        </div>
        <div className="surface-card overflow-x-auto mb-6">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">Invoices</h3>
            <p className="page-subtitle">Latest billing records across institutions</p>
          </div>
          {finInvoices.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No invoices recorded yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground border-b">
                <th className="p-3">Number</th><th className="p-3">Amount</th><th className="p-3">Currency</th><th className="p-3">Status</th><th className="p-3">Description</th><th className="p-3">Issued</th>
              </tr></thead>
              <tbody>
                {finInvoices.map(inv => (
                  <tr key={inv.id} className="border-b last:border-0">
                    <td className="p-3 font-medium text-primary">{inv.number}</td>
                    <td className="p-3">{fmtTZS(Number(inv.amount))}</td>
                    <td className="p-3">{inv.currency}</td>
                    <td className="p-3"><span className="badge badge-neutral">{inv.status}</span></td>
                    <td className="p-3 text-muted-foreground">{inv.description || '—'}</td>
                    <td className="p-3 text-muted-foreground">{fmtDate(inv.issued_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="surface-card overflow-x-auto">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold">Financial ledger</h3>
            <p className="page-subtitle">Append-only entries — client funds are never mixed with platform revenue</p>
          </div>
          {finLedger.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No ledger entries yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground border-b">
                <th className="p-3">Date</th><th className="p-3">Direction</th><th className="p-3">Kind</th><th className="p-3">Description</th><th className="p-3">Amount</th>
              </tr></thead>
              <tbody>
                {finLedger.map(entry => (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="p-3 text-muted-foreground">{fmtDate(entry.created_at)}</td>
                    <td className="p-3">{entry.direction}</td>
                    <td className="p-3">{entry.kind}</td>
                    <td className="p-3 text-muted-foreground">{entry.description || entry.reference_type || '—'}</td>
                    <td className="p-3 font-medium">{fmtTZS(Number(entry.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  )
}
