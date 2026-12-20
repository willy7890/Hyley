import { useEffect, useState } from 'react'
import { Briefcase, Users, Receipt, CalendarDays, Clock, FolderOpen } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, StatCard, Badge, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null)
  const [cases, setCases] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])
  const [meetings, setMeetings] = useState<any[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    // Load institution-relevant data from endpoints available to staff users.
    api.get<any>('/cases?page=1&size=5').then(r => setCases(r.items || [])).catch(() => {})
    api.get<any>('/clients?page=1&size=1').then(r => setStats((s: any) => ({ ...(s || {}), total_clients: r.total ?? (r.items || []).length }))).catch(() => {})
    api.get<any>('/cases?page=1&size=1').then(r => setStats((s: any) => ({ ...(s || {}), total_cases: r.total ?? (r.items || []).length }))).catch((e) => setError(e.message))
    api.get<any>('/finance/invoices?page=1&size=5').then(r => { const items = r.items || []; setInvoices(items); setStats((s: any) => ({ ...(s || {}), pending_invoices: items.filter((i:any)=>String(i.status).toLowerCase().includes('pending')||String(i.status).toLowerCase().includes('unpaid')).length, total_invoices: r.total ?? items.length })) }).catch(() => {})
    api.get<any>('/meetings?page=1&size=5').then(r => { const items = r.items || []; setMeetings(items); setStats((s: any) => ({ ...(s || {}), upcoming_meetings: items.length })) }).catch(() => {})
  }, [])

  return (
    <div className="space-y-6 fade-in-up">
      <div>
        <h1 className="page-title">Institution Dashboard</h1>
        <p className="page-subtitle">Overview of your institution's work, clients, and activity.</p>
      </div>
      {error && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">Some live data could not be loaded: {error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Cases" value={stats?.total_cases ?? '—'} icon={<Briefcase size={20} />} />
        <StatCard label="Clients" value={stats?.total_clients ?? '—'} icon={<Users size={20} />} tint="bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300" />
        <StatCard label="Pending Invoices" value={stats?.pending_invoices ?? '—'} icon={<Receipt size={20} />} tint="bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300" />
        <StatCard label="Upcoming Meetings" value={stats?.upcoming_meetings ?? '—'} icon={<CalendarDays size={20} />} tint="bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent cases" subtitle="Latest cases in your institution" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-5 py-3 font-medium">Case No.</th><th className="px-5 py-3 font-medium">Title</th>
                <th className="px-5 py-3 font-medium">Category</th><th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Created</th>
              </tr></thead>
              <tbody>
                {cases.length === 0 ? <tr><td colSpan={5}><Empty message="No cases yet. Create your first case from the Cases page." /></td></tr> :
                  cases.map(c => (
                    <tr key={c.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
                      <td className="px-5 py-3 font-medium text-[var(--primary)]">{c.case_number}</td>
                      <td className="px-5 py-3">{c.title}</td>
                      <td className="px-5 py-3 capitalize text-[var(--text-secondary)]">{c.category?.replace('_',' ')}</td>
                      <td className="px-5 py-3"><Badge status={c.status} /></td>
                      <td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(c.created_at)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Quick actions" subtitle="Common tasks" />
          <div className="p-5 space-y-3">
            {[
              { href: '/legal-official/cases', label: 'Register a new case', icon: <Briefcase size={16} /> },
              { href: '/legal-official/clients', label: 'Add a client', icon: <Users size={16} /> },
              { href: '/legal-official/invoices', label: 'Create an invoice', icon: <Receipt size={16} /> },
              { href: '/legal-official/calendar', label: 'Schedule a meeting', icon: <Clock size={16} /> },
            ].map(a => (
              <a key={a.href} href={a.href} className="flex items-center gap-3 px-4 py-3 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--green-tint)] text-sm font-medium text-[var(--text-main)]">
                <span className="text-[var(--primary)]">{a.icon}</span>{a.label}
              </a>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Recent invoices" subtitle="Latest billing activity" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-5 py-3 font-medium">Invoice</th><th className="px-5 py-3 font-medium">Amount</th><th className="px-5 py-3 font-medium">Status</th>
              </tr></thead>
              <tbody>
                {invoices.length === 0 ? <tr><td colSpan={3}><Empty message="No invoices yet." /></td></tr> :
                  invoices.map((inv: any) => (
                    <tr key={inv.id} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-5 py-3 font-medium">{inv.invoice_number || inv.id?.slice(0,8)}</td>
                      <td className="px-5 py-3 text-[var(--text-secondary)]">{inv.amount ?? inv.total_amount ?? '—'}</td>
                      <td className="px-5 py-3"><Badge status={inv.status} /></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Upcoming meetings" subtitle="Scheduled meetings" />
          <div className="p-5 space-y-3">
            {meetings.length === 0 ? <Empty message="No upcoming meetings." /> : meetings.map((m: any) => (
              <div key={m.id} className="flex items-start gap-3 p-3 rounded-lg border border-[var(--border)]">
                <div className="w-9 h-9 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><CalendarDays size={16} /></div>
                <div className="min-w-0"><div className="font-medium text-sm truncate">{m.title || 'Meeting'}</div><div className="text-xs text-[var(--text-secondary)]">{formatDate(m.scheduled_at || m.start_time || m.created_at)}</div></div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
