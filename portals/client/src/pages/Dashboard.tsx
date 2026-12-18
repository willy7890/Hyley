import { useEffect, useState } from 'react'
import { Briefcase, Receipt, Bell, CalendarDays } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, StatCard, Badge, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function DashboardPage() {
  const [cases, setCases] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  useEffect(() => {
    api.get<any>('/clients/me/cases').then(setCases).catch(() => {})
    api.get<any[]>('/collaboration/notifications').then(n => setNotifications(n.slice(0, 5))).catch(() => {})
  }, [])
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Dashboard</h1><p className="page-subtitle">A clear view of your cases and updates.</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="My Cases" value={cases.length} icon={<Briefcase size={20} />} />
        <StatCard label="Open Cases" value={cases.filter(c => (c.status||'').toLowerCase() === 'open').length} icon={<CalendarDays size={20} />} />
        <StatCard label="Notifications" value={notifications.length} icon={<Bell size={20} />} />
        <StatCard label="Invoices" value="View" icon={<Receipt size={20} />} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="My cases" subtitle="Cases linked to your account" />
          <div className="divide-y divide-[var(--border)]">
            {cases.length === 0 ? <Empty message="No cases found." /> : cases.slice(0, 5).map(c => (
              <div key={c.id} className="px-5 py-4 flex items-center justify-between gap-4">
                <div><div className="font-medium text-[var(--text-main)]">{c.title}</div><div className="text-sm text-[var(--primary)] mt-0.5">{c.case_number}</div></div>
                <Badge status={c.status} />
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Recent notifications" subtitle="Updates from your institution" />
          <div className="divide-y divide-[var(--border)]">
            {notifications.length === 0 ? <Empty message="No notifications." /> : notifications.map(n => (
              <div key={n.id} className="px-5 py-4"><div className="font-medium text-sm">{n.title}</div><div className="text-sm text-[var(--text-secondary)] mt-1">{n.body}</div><div className="text-xs text-[var(--text-secondary)] mt-2">{formatDate(n.created_at)}</div></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
