import { useEffect, useState } from 'react'
import { Shield, Users } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Badge } from '../components/ui'

export default function TeamPage() {
  const [users, setUsers] = useState<any[]>([])
  const [roles, setRoles] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    api.get<any>('/admin/users').then(r => setUsers(r.items || [])).catch(e => setError(e.message))
    api.get<any[]>('/admin/roles').then(setRoles).catch(() => {})
  }, [])
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Staff & Roles</h1><p className="page-subtitle">Manage institution staff access and role-based permissions.</p></div>
      {error && <div className="rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{error} (You may need institution-admin permissions to view this.)</div>}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Staff members" subtitle="Users in your institution" />
          <div className="p-5 space-y-3">
            {users.length === 0 ? <Empty message="No staff users found or access restricted." /> : users.map(u => (
              <div key={u.id} className="flex items-center gap-3 p-3 rounded-lg border border-[var(--border)]">
                <div className="w-9 h-9 rounded-full bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center"><Users size={16} /></div>
                <div className="min-w-0 flex-1"><div className="font-medium text-sm truncate">{u.full_name}</div><div className="text-xs text-[var(--text-secondary)] truncate">{u.email}</div></div>
                <Badge status={u.is_active ? 'Active' : 'Inactive'} />
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Roles & permissions" subtitle="Defined by the backend RBAC matrix" />
          <div className="p-5 space-y-3">
            {roles.length === 0 ? <Empty message="Roles will appear when loaded from the API." /> : roles.map(r => (
              <div key={r.id} className="p-3 rounded-lg border border-[var(--border)]">
                <div className="flex items-center gap-2 font-medium text-sm"><Shield size={15} className="text-[var(--primary)]" />{r.name} <span className="text-xs text-[var(--text-secondary)]">({r.code})</span></div>
                <div className="mt-2 flex flex-wrap gap-1.5">{(r.permissions || []).slice(0, 8).map((p: string) => <span key={p} className="badge badge-neutral">{p}</span>)}{(r.permissions?.length || 0) > 8 && <span className="badge badge-neutral">+{r.permissions.length - 8} more</span>}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
