import { useEffect, useState } from 'react'
import { Briefcase, Users, Receipt, FolderOpen, TrendingUp, Clock } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, StatCard, Badge, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null)
  const [cases, setCases] = useState<any[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api.get<any>('/admin/dashboard').then(setStats).catch(e => setError(e.message))
    api.get<any>('/cases?page=1&size=5').then(r => setCases(r.items || [])).catch(() => {})
  }, [])

  return (
    <div className="space-y-6 fade-in-up">
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Overview of your institution's work, clients, and activity.</p>
      </div>
      {error && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">Live data unavailable: {error}. Make sure the backend is running and you are signed in.</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Cases" value={stats?.total_cases ?? '—'} icon={<Briefcase size={20} />} />
        <StatCard label="Registered Users" value={stats?.total_users ?? '—'} icon={<Users size={20} />} tint="bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300" />
        <StatCard label="Documents" value={stats?.total_documents ?? '—'} icon={<FolderOpen size={20} />} tint="bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300" />
        <StatCard label="Security Alerts" value={stats?.security_alerts ?? '—'} icon={<TrendingUp size={20} />} tint="bg-[var(--green-tint)] text-[var(--green-deep)] dark:bg-[var(--green-tint)]/30 dark:text-[var(--accent-foreground)]" />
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
              { href: '/user/legal-official/cases', label: 'Register a new case', icon: <Briefcase size={16} /> },
              { href: '/user/legal-official/clients', label: 'Add a client', icon: <Users size={16} /> },
              { href: '/user/legal-official/invoices', label: 'Create an invoice', icon: <Receipt size={16} /> },
              { href: '/user/legal-official/calendar', label: 'Schedule a meeting', icon: <Clock size={16} /> },
            ].map(a => (
              <a key={a.href} href={a.href} className="flex items-center gap-3 px-4 py-3 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--green-tint)] text-sm font-medium text-[var(--text-main)]">
                <span className="text-[var(--primary)]">{a.icon}</span>{a.label}
              </a>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
