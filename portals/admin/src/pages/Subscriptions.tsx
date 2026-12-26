import { useState } from 'react'
import { CreditCard, RefreshCw, CheckCircle2 } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { useApi, formatDate } from '@/api/useApi'
import type { Plan, Subscription } from '@/api/types'

export default function Subscriptions() {
  const plans = useApi<Plan[]>('/subscriptions/plans')
  const mine = useApi<Subscription>('/subscriptions/mine')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  const upgrade = async (code: string) => {
    setBusy(code); setMessage('')
    try {
      const res: any = await api(`/subscriptions/mine/upgrade?plan_code=${encodeURIComponent(code)}`, { method: 'POST' })
      setMessage(res?.payment_required ? `Payment of TZS ${Number(res.amount).toLocaleString('en-US')} initiated for ${code}. It activates only after payment verification.` : `Plan changed to ${code}.`)
      await mine.reload()
    } catch (e: any) {
      setMessage(e?.message || 'Upgrade failed')
    } finally { setBusy('') }
  }

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Subscriptions"
          subtitle="Plans, limits and billing tier for your institution."
          icon={<CreditCard className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => { void plans.reload(); void mine.reload() }}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}
        {(plans.error || mine.error) && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{plans.error || mine.error}</div>}

        <div className="surface-card mb-6 p-6">
          <h3 className="font-semibold">Current plan</h3>
          <p className="page-subtitle">Limits are enforced by the backend on every write.</p>
          {mine.loading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading subscription…</p>
          ) : mine.data ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-2xl font-bold text-primary">{mine.data.plan}</span>
              <span className="badge badge-green">{mine.data.status}</span>
              {mine.data.current_period_end && <span className="text-sm text-muted-foreground">Renews {formatDate(mine.data.current_period_end)}</span>}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No subscription details available.</p>
          )}
          {mine.data?.limits && (
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(mine.data.limits).map(([key, value]) => (
                <span key={key} className="badge badge-neutral">{key.replace(/_/g, ' ')}: {value === -1 ? 'unlimited' : value}</span>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.loading ? (
            <div className="surface-card p-6 text-sm text-muted-foreground md:col-span-2 xl:col-span-4">Loading plans…</div>
          ) : (plans.data || []).map(plan => {
            const current = mine.data?.plan === plan.code
            return (
              <div key={plan.id} className={`surface-card-hover flex flex-col p-6 ${current ? 'ring-2 ring-primary' : ''}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-lg font-bold">{plan.name}</h4>
                    <p className="text-xs uppercase tracking-wide text-primary">{plan.code}</p>
                  </div>
                  {current && <CheckCircle2 className="h-5 w-5 text-primary" />}
                </div>
                <p className="mt-3 text-2xl font-bold">{plan.price_monthly_custom || plan.price_monthly === null || Number(plan.price_monthly) < 0 ? 'Custom Pricing' : `TZS ${Number(plan.price_monthly).toLocaleString('en-US')}`}<span className="text-sm font-normal text-muted-foreground">/month</span></p>
                <div className="mt-4 flex-1 space-y-2">
                  {Object.entries(plan.limits || {}).map(([k, v]) => (
                    <p key={k} className="text-sm text-muted-foreground">{k.replace(/_/g, ' ')}: <span className="font-medium text-foreground">{v === -1 ? 'unlimited' : v}</span></p>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {Object.entries(plan.features || {}).filter(([, v]) => v === true).map(([k]) => (
                    <span key={k} className="badge badge-green text-[10px]">{k.replace(/_/g, ' ')}</span>
                  ))}
                </div>
                <Button className="mt-5" size="sm" disabled={current || !!busy} variant={current ? 'secondary' : 'default'} onClick={() => void upgrade(plan.code)}>
                  {busy === plan.code ? 'Changing…' : current ? 'Current plan' : 'Switch to plan'}
                </Button>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
