import { Fragment, useEffect, useState } from 'react'
import { Check, Clock, FileText, RefreshCw, ShieldAlert, Sparkles, Users } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Textarea, Select, Badge, Empty } from '../components/ui'
import { formatDate, formatMoney, formatPlanPrice } from '@shared/lib/utils'

const PLAN_ORDER = ['FREE', 'COMPACT', 'ULTIMATE']
const PLAN_FEATURES: Record<string, string[]> = {
  FREE: ['Basic case management', 'Basic client management', 'Basic internal access'],
  COMPACT: ['Meetings', 'Internal Chat', 'Law Search', 'E-Signatures', 'Basic Invoicing'],
  ULTIMATE: ['Meetings', 'Internal and External Chat', 'Full Invoicing', 'Law Search', 'E-Signatures'],
}
const ENTERPRISE_FEATURES = ['Custom user limits', 'Custom storage', 'Advanced integrations', 'Dedicated support']
const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'cash', label: 'Cash deposit' },
  { value: 'card', label: 'Card payment (at bank/processor)' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
]

const limitLabel = (v: any) => (v === null || v === undefined ? 'Custom' : v === -1 ? 'Unlimited' : String(v))
const plural = (n: any, singular: string, pluralForm: string) => (Number(n) === 1 ? singular : pluralForm)
const mbLabel = (bytes?: number | null) => (bytes === null || bytes === undefined ? 'Custom' : `${(Number(bytes) / 1048576).toFixed(1)} MB`)
const statusLabel = (p: any) =>
  p.display_status === 'PENDING_VERIFICATION' || p.status === 'Pending'
    ? (p.submitted_at ? 'Pending verification' : 'Awaiting payment submission')
    : p.display_status === 'APPROVED' || p.status === 'Paid' ? 'Approved'
    : p.display_status || p.status

export default function SubscriptionPage() {
  const [plans, setPlans] = useState<any[]>([])
  const [mine, setMine] = useState<any>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [showQuote, setShowQuote] = useState(false)
  const [quote, setQuote] = useState({ contact_name: '', contact_email: '', expected_legal_officials: '', expected_clients: '', message: '' })
  const [receiptFor, setReceiptFor] = useState<string | null>(null)
  const [payForm, setPayForm] = useState({ method: 'bank_transfer', transaction_reference: '', payment_date: new Date().toISOString().slice(0, 10), claimed_amount: '' })
  const [receiptFile, setReceiptFile] = useState<File | null>(null)

  const load = () => {
    api.get<any[]>('/subscriptions/plans').then(setPlans).catch(e => setError(e.message))
    api.get<any>('/subscriptions/mine').then((m: any) => {
      setMine(m)
      if (m?.pending_payment) {
        setPayForm(f => ({ ...f, claimed_amount: f.claimed_amount || String(m.pending_payment.amount ?? '') }))
      }
    }).catch(() => {})
  }
  useEffect(() => { void load() }, [])

  const confirmPurchase = async () => {
    if (!selected) return
    setBusy(true); setError(''); setMsg('')
    try {
      const res: any = selected.code === mine?.plan
        ? await api.post('/subscriptions/mine/renew')
        : await api.post(`/subscriptions/mine/upgrade?plan_code=${encodeURIComponent(selected.code)}`)
      if (res?.payment_required) {
        setMsg(`Payment request created for ${res.plan} (${formatMoney(res.amount, res.currency)}). Submit your payment details below — the plan activates only after Super Admin verification.`)
      } else {
        setMsg(`Plan changed to ${res?.plan || selected.code}.`)
      }
      setSelected(null); load()
    } catch (e: any) { setError(e.message) } finally { setBusy(false) }
  }

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    const pending = mine?.pending_payment
    if (!pending) return
    setBusy(true); setError(''); setMsg('')
    try {
      await api.upload(`/subscriptions/mine/payments/${pending.id}/submit`, receiptFile, {
        method: payForm.method,
        transaction_reference: payForm.transaction_reference.trim(),
        payment_date: payForm.payment_date,
        claimed_amount: payForm.claimed_amount || String(pending.amount),
      })
      setMsg('Payment submitted. Your request is now Pending verification — your current plan stays active until a Super Administrator approves it.')
      setReceiptFile(null)
      load()
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  const cancelPending = async () => {
    const pending = mine?.pending_payment
    if (!pending || !window.confirm('Cancel this payment request? Your current plan will not change.')) return
    setBusy(true); setError(''); setMsg('')
    try {
      await api.post(`/subscriptions/mine/payments/${pending.id}/cancel`, {})
      setMsg('Payment request cancelled. You may start a new request.')
      load()
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  const submitQuote = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setMsg('')
    try {
      const res: any = await api.post('/subscriptions/mine/enterprise-quote', {
        contact_name: quote.contact_name || undefined,
        contact_email: quote.contact_email || undefined,
        expected_legal_officials: quote.expected_legal_officials ? Number(quote.expected_legal_officials) : undefined,
        expected_clients: quote.expected_clients ? Number(quote.expected_clients) : undefined,
        message: quote.message || undefined,
      })
      setMsg(res?.message || 'Quotation request submitted.')
      setShowQuote(false)
      setQuote({ contact_name: '', contact_email: '', expected_legal_officials: '', expected_clients: '', message: '' })
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  const usage = mine?.usage || {}
  const days = mine?.days_remaining
  const payments: any[] = mine?.payments || []
  const pending = mine?.pending_payment
  const orderedMain = PLAN_ORDER.map(code => plans.find(p => p.code === code)).filter(Boolean)
  const enterprise = plans.find(p => p.code === 'ENTERPRISE')

  const buttonLabel = (p: any) => {
    if (mine?.plan === p.code) return 'Current Plan'
    if (p.code === 'FREE') return 'Get Started'
    if (p.code === 'COMPACT') return 'Upgrade to Compact'
    if (p.code === 'ULTIMATE') return 'Upgrade to Ultimate'
    return 'Select plan'
  }

  return (
    <div className="space-y-6 fade-in-up max-w-6xl mx-auto w-full">
      <div>
        <h1 className="page-title">Subscription</h1>
        <p className="page-subtitle">Manage your institution plan. Prices are in Tanzanian Shillings (TZS), billed monthly. Paid plans activate only after Super Admin payment verification.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {msg && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{msg}</div>}

      {pending && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-4 py-3 text-sm flex gap-2 items-start">
          <Clock size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>{statusLabel(pending)}:</strong> {pending.plan} — {formatMoney(pending.amount, pending.currency || 'TZS')}
            {pending.submitted_at
              ? ' has been submitted and is awaiting Super Administrator verification. Your current plan stays active meanwhile.'
              : ' — submit your payment details below to complete the request.'}
          </span>
        </div>
      )}
      {mine?.mode === 'grace' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-4 py-3 text-sm flex gap-2 items-start">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <span>Your subscription has expired. You are in the 10-day grace period ({mine.grace_days_remaining} day(s) remaining) — renew now to keep full access. Existing records remain viewable.</span>
        </div>
      )}
      {mine?.mode === 'read_only' && (
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm flex gap-2 items-start">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <span>Your subscription grace period has ended. Your institution is in read-only mode: creating and editing records is blocked until renewal, but existing records remain viewable. No data has been deleted.</span>
        </div>
      )}

      {mine && (
        <Card>
          <div className="p-4 sm:p-5 flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="flex items-center gap-3">
              <span className="text-sm text-[var(--text-secondary)]">Current plan</span>
              <span className="text-lg font-bold text-[var(--text-main)]">{mine.plan}</span>
              <Badge status={mine.status || 'Active'} />
            </div>
            <div className="text-sm"><span className="text-[var(--text-secondary)]">Price: </span><span className="font-medium">{formatPlanPrice(mine)}</span></div>
            <div className="text-sm"><span className="text-[var(--text-secondary)]">Expires: </span>{formatDate(mine.current_period_end)}</div>
            <div className="text-sm"><span className="text-[var(--text-secondary)]">Remaining: </span>{days === null || days === undefined ? '—' : days >= 0 ? `${days} day(s)` : `Expired ${Math.abs(days)} day(s) ago`}</div>
            {mine.mode !== 'active' && (
              <div className="text-sm"><span className="text-[var(--text-secondary)]">Grace: </span>{mine.mode === 'read_only' ? 'Ended — read-only' : `${mine.grace_days_remaining} of ${mine.grace_period_days} days left`}</div>
            )}
            <div className="text-sm flex items-center gap-1.5"><Users size={14} className="text-[var(--primary)]" /><span>{usage.legal_officers?.used ?? 0}/{limitLabel(usage.legal_officers?.limit)} officials</span></div>
            <div className="text-sm flex items-center gap-1.5"><FileText size={14} className="text-[var(--primary)]" /><span>{usage.clients?.used ?? 0}/{limitLabel(usage.clients?.limit)} clients</span></div>
            <div className="text-sm"><span className="text-[var(--text-secondary)]">Storage: </span>{mbLabel(usage.storage?.used_bytes)} / {mbLabel(usage.storage?.limit_bytes)}</div>
            {mine.plan !== 'FREE' && mine.plan !== 'ENTERPRISE' && (
              <Button variant="secondary" onClick={() => setSelected(plans.find(p => p.code === mine.plan) || { code: mine.plan, price_monthly: mine.price_monthly })}><RefreshCw size={15} /> Renew</Button>
            )}
          </div>
        </Card>
      )}

      {/* Payment submission for the pending request */}
      {pending && !pending.submitted_at && (
        <Card>
          <CardHeader title="Submit payment" subtitle={`${pending.plan} plan — ${formatMoney(pending.amount, pending.currency || 'TZS')} per month. Your plan activates only after a Super Administrator verifies this payment.`} />
          <form onSubmit={submitPayment} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="form-label">Payment method</label>
              <Select value={payForm.method} onChange={e => setPayForm({ ...payForm, method: e.target.value })}>
                {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
            <div><label className="form-label">Amount paid (TZS)</label><Input type="number" min="1" step="1" required value={payForm.claimed_amount} onChange={e => setPayForm({ ...payForm, claimed_amount: e.target.value })} /></div>
            <div><label className="form-label">Transaction / reference number</label><Input required minLength={3} value={payForm.transaction_reference} onChange={e => setPayForm({ ...payForm, transaction_reference: e.target.value })} placeholder="e.g. bank or mobile-money reference" /></div>
            <div><label className="form-label">Payment date</label><Input type="date" required value={payForm.payment_date} onChange={e => setPayForm({ ...payForm, payment_date: e.target.value })} /></div>
            <div className="md:col-span-2">
              <label className="form-label">Receipt / proof of payment (optional, PDF/JPG/PNG)</label>
              <Input type="file" accept=".pdf,image/jpeg,image/png" onChange={e => setReceiptFile(e.target.files?.[0] || null)} />
              <p className="text-xs text-[var(--text-secondary)] mt-1">Never enter card numbers, CVV, banking passwords or mobile-money PINs anywhere in Hyley.</p>
            </div>
            <div className="md:col-span-2 flex gap-3 flex-wrap">
              <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit payment for verification'}</Button>
              <Button type="button" variant="secondary" onClick={() => void cancelPending()} disabled={busy}>Cancel request</Button>
            </div>
          </form>
        </Card>
      )}
      {pending?.submitted_at && (
        <Card><div className="p-5 flex flex-wrap items-center gap-3">
          <span className="text-sm"><strong>Pending verification</strong> — reference {pending.transaction_id || '—'}, submitted {formatDate(pending.submitted_at)}.</span>
          <Button variant="secondary" onClick={() => void cancelPending()} disabled={busy}>Cancel request</Button>
        </div></Card>
      )}

      {selected && (
        <Card>
          <CardHeader title="Confirm subscription change" subtitle="Review before payment" />
          <div className="p-5 space-y-2 text-sm">
            <p><span className="text-[var(--text-secondary)]">Selected plan: </span><strong>{selected.code}</strong></p>
            <p><span className="text-[var(--text-secondary)]">Amount: </span><strong>{formatPlanPrice(selected)}</strong></p>
            <p><span className="text-[var(--text-secondary)]">Billing period: </span>Monthly (prepaid)</p>
            <p><span className="text-[var(--text-secondary)]">Payment status: </span>{Number(selected.price_monthly) === 0 ? 'No payment required for FREE' : 'A payment request will be created in Pending verification. The plan activates only after a Super Administrator verifies your submitted payment.'}</p>
            <div className="flex gap-3 pt-2">
              <Button onClick={() => void confirmPurchase()} disabled={busy}>{busy ? 'Processing…' : selected.code === mine?.plan ? 'Confirm renewal' : 'Create payment request'}</Button>
              <Button variant="secondary" onClick={() => setSelected(null)}>Cancel</Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {orderedMain.map(p => {
          const current = mine?.plan === p.code
          const premium = p.code === 'ULTIMATE'
          return (
            <div key={p.id} className={`surface-card flex flex-col h-full p-5 sm:p-6 ${premium ? 'ring-2 ring-[var(--primary)] shadow-[0_16px_40px_-16px_color-mix(in_srgb,var(--primary)_45%,transparent)]' : ''} ${current ? 'outline outline-2 outline-[var(--primary)] outline-offset-2' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{p.code}</div>
                {premium && <Badge status="Premium" />}
                {current && <span className="badge badge-green">Current</span>}
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className={`font-bold tracking-tight text-[var(--text-main)] ${premium ? 'text-3xl' : 'text-[28px]'}`}>{formatMoney(p.price_monthly)}</span>
                <span className="text-sm text-[var(--text-secondary)]">/ month</span>
              </div>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{p.code === 'FREE' ? 'Basic internal access' : p.code === 'COMPACT' ? 'For small practices' : 'For growing firms'}</p>
              <ul className="mt-5 space-y-2.5 text-sm flex-1">
                <li className="flex gap-2"><Check size={15} className="text-[var(--primary)] mt-0.5 shrink-0" /><span>{limitLabel(p.limits?.legal_officers)} {plural(p.limits?.legal_officers, 'Legal Official', 'Legal Officials')}</span></li>
                <li className="flex gap-2"><Check size={15} className="text-[var(--primary)] mt-0.5 shrink-0" /><span>{limitLabel(p.limits?.clients)} {plural(p.limits?.clients, 'Client', 'Clients')}</span></li>
                {p.code !== 'FREE' && (
                  <li className="flex gap-2"><Check size={15} className="text-[var(--primary)] mt-0.5 shrink-0" /><span>{p.limits?.storage_mb === null || p.limits?.storage_mb === undefined ? 'Custom storage' : p.limits.storage_mb >= 1024 ? `${p.limits.storage_mb / 1024} GB Storage` : `${p.limits.storage_mb} MB Storage`}</span></li>
                )}
                {(PLAN_FEATURES[p.code] || []).map((f: string) => (
                  <li key={f} className="flex gap-2 text-[var(--text-secondary)]"><Check size={15} className="text-[var(--primary)] mt-0.5 shrink-0" /><span>{f}</span></li>
                ))}
              </ul>
              <div className="mt-6">
                {current ? (
                  <Button className="w-full justify-center" variant="secondary" disabled>Current Plan</Button>
                ) : (
                  <Button className="w-full justify-center" variant={premium ? 'primary' : 'secondary'} onClick={() => setSelected(p)}>{buttonLabel(p)}</Button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <Card>
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-5">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles size={18} className="text-[var(--primary)]" />
              <h2 className="text-lg font-semibold text-[var(--text-main)]">Need a Custom Legal Solution?</h2>
            </div>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-xl">Designed for large legal institutions that require custom capacity, integrations and dedicated support.</p>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {ENTERPRISE_FEATURES.map(f => (
                <li key={f} className="flex items-center gap-1.5 text-[var(--text-secondary)]"><Check size={15} className="text-[var(--primary)] shrink-0" /><span>{f}</span></li>
              ))}
            </ul>
            {enterprise && <p className="mt-3 text-xs text-[var(--text-secondary)]">Priced by quotation based on your capacity and integrations.</p>}
          </div>
          <div className="shrink-0"><Button onClick={() => setShowQuote(v => !v)}>Contact Sales</Button></div>
        </div>
      </Card>

      {showQuote && (
        <Card>
          <CardHeader title="Enterprise quotation request" subtitle="Custom Pricing — tell us about your institution and we will prepare a quotation." />
          <form onSubmit={submitQuote} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="form-label">Contact name</label><Input value={quote.contact_name} onChange={e => setQuote({ ...quote, contact_name: e.target.value })} /></div>
            <div><label className="form-label">Contact email</label><Input type="email" value={quote.contact_email} onChange={e => setQuote({ ...quote, contact_email: e.target.value })} /></div>
            <div><label className="form-label">Expected legal officials</label><Input type="number" min="0" value={quote.expected_legal_officials} onChange={e => setQuote({ ...quote, expected_legal_officials: e.target.value })} /></div>
            <div><label className="form-label">Expected clients</label><Input type="number" min="0" value={quote.expected_clients} onChange={e => setQuote({ ...quote, expected_clients: e.target.value })} /></div>
            <div className="md:col-span-2"><label className="form-label">Requirements</label><Textarea rows={3} value={quote.message} onChange={e => setQuote({ ...quote, message: e.target.value })} placeholder="Custom integrations, storage needs, contract length…" /></div>
            <div className="md:col-span-2 flex gap-3"><Button type="submit" disabled={busy}>Submit quotation request</Button><Button type="button" variant="secondary" onClick={() => setShowQuote(false)}>Cancel</Button></div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Payment history & receipts" subtitle="Subscription payments in TZS" />
        <div className="p-5 overflow-x-auto">
          {payments.length === 0 ? <Empty message="No subscription payments yet." /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[var(--text-secondary)]">
                <th className="pb-2 pr-4">Date</th><th className="pb-2 pr-4">Plan</th><th className="pb-2 pr-4">Amount</th><th className="pb-2 pr-4">Status</th><th className="pb-2 pr-4">Reference</th><th className="pb-2" />
              </tr></thead>
              <tbody>
                {payments.map((p: any) => (
                  <Fragment key={p.id}>
                    <tr className="border-t border-[var(--border)]">
                      <td className="py-2 pr-4">{formatDate(p.created_at)}</td>
                      <td className="py-2 pr-4">{p.plan || '—'}</td>
                      <td className="py-2 pr-4 font-medium">{formatMoney(p.amount, p.currency || 'TZS')}</td>
                      <td className="py-2 pr-4"><Badge status={statusLabel(p)} /></td>
                      <td className="py-2 pr-4">{p.transaction_id || '—'}</td>
                      <td className="py-2"><button type="button" className="text-[var(--primary)] hover:underline" onClick={() => setReceiptFor(receiptFor === p.id ? null : p.id)}>Receipt</button></td>
                    </tr>
                    {receiptFor === p.id && (
                      <tr><td colSpan={6} className="py-2 text-[var(--text-secondary)]">
                        Receipt: {formatMoney(p.amount, p.currency || 'TZS')} for {p.plan || 'subscription'} — Status: {statusLabel(p)} — Reference: {p.transaction_id || '—'} — Date: {formatDate(p.created_at)}
                        {p.claimed_amount !== null && p.claimed_amount !== undefined ? ` — Claimed: ${formatMoney(p.claimed_amount, p.currency || 'TZS')}` : ''}
                        {p.rejection_reason ? ` — Rejection reason: ${p.rejection_reason}` : ''}
                        {p.verified_at ? ` — Verified: ${formatDate(p.verified_at)}` : ''}
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  )
}
