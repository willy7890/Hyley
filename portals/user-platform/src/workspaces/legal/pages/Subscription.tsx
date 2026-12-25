import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Badge } from '../components/ui'
import { formatMoney } from '@shared/lib/utils'

export default function SubscriptionPage() {
  const [plans, setPlans] = useState<any[]>([])
  const [mine, setMine] = useState<any>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const load = () => {
    api.get<any[]>('/subscriptions/plans').then(setPlans).catch(e => setError(e.message))
    api.get<any>('/subscriptions/mine').then(setMine).catch(() => {})
  }
  useEffect(() => { void load() }, [])
  const upgrade = async (code: string) => {
    setError(''); setMsg('')
    try { await api.post(`/subscriptions/mine/upgrade?plan_code=${encodeURIComponent(code)}`); setMsg(`Plan changed to ${code}.`); load() }
    catch (e: any) { setError(e.message) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Subscription</h1><p className="page-subtitle">Manage your institution plan. Limits are enforced by the backend.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {msg && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{msg}</div>}
      {mine && <Card><CardHeader title="Current plan" subtitle="Your active subscription" /><div className="p-5 flex items-center gap-4"><span className="text-2xl font-bold text-[var(--primary)]">{mine.plan}</span><Badge status={mine.status || 'Active'} /></div></Card>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {plans.map(p => (
          <Card key={p.id} className="p-5 flex flex-col">
            <div className="text-sm font-semibold text-[var(--primary)] uppercase tracking-wide">{p.code}</div>
            <div className="text-2xl font-bold mt-2 text-[var(--text-main)]">{p.name}</div>
            <div className="text-sm text-[var(--text-secondary)] mt-1">{p.price_monthly_custom || p.price_monthly === null || Number(p.price_monthly) < 0 ? 'Custom Pricing' : formatMoney(p.price_monthly) + ' / month'}</div>
            <ul className="mt-4 space-y-2 text-sm flex-1">
              {Object.entries(p.limits || {}).map(([k, v]) => (
                <li key={k} className="flex gap-2 text-[var(--text-secondary)]"><Check size={15} className="text-[var(--primary)] mt-0.5 shrink-0" /><span><span className="text-[var(--text-main)]">{String(v)}</span> {k.replace(/_/g,' ')}</span></li>
              ))}
            </ul>
            <Button className="mt-5 w-full justify-center" variant={mine?.plan === p.code ? 'secondary' : 'primary'} onClick={() => upgrade(p.code)} disabled={mine?.plan === p.code}>
              {mine?.plan === p.code ? 'Current plan' : 'Select plan'}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  )
}
