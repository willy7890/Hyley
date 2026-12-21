import { useState } from 'react'
import { Users as UsersIcon, RefreshCw, Plus, ChevronLeft, ChevronRight } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { AdminUser, Paged, Role, Institution } from '@/api/types'

export default function Users() {
  const [page, setPage] = useState(1)
  const users = useApi<Paged<AdminUser>>(`/admin/users?page=${page}&size=20`)
  const roles = useApi<Role[]>('/admin/roles')
  const institutions = useApi<Paged<Institution>>('/institutions?size=100')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ email: '', full_name: '', password: '', role_code: 'INSTITUTION_ADMIN', institution_id: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('')
    try {
      await api('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ ...form, institution_id: form.institution_id || undefined }),
      })
      setMessage(`User ${form.email} created.`)
      setForm({ email: '', full_name: '', password: '', role_code: 'INSTITUTION_ADMIN', institution_id: '' })
      setShowForm(false)
      await users.reload()
    } catch (err: any) {
      setMessage(err?.message || 'Failed to create user')
    } finally { setBusy(false) }
  }

  const total = users.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / 20))

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Users & Staff"
          subtitle="Manage platform accounts and the roles assigned to them."
          icon={<UsersIcon className="h-5 w-5" />}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => void users.reload()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
              <Button size="sm" onClick={() => setShowForm(v => !v)}><Plus className="h-4 w-4" /> New user</Button>
            </>
          }
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}
        {users.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{users.error}</div>}

        {showForm && (
          <form onSubmit={create} className="surface-card mb-6 p-6 fade-in-up">
            <h3 className="mb-1 font-semibold">Create user</h3>
            <p className="page-subtitle mb-5">The account is active immediately; share the credentials securely.</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div><label className="form-label">Full name</label><input className="form-input" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required minLength={2} /></div>
              <div><label className="form-label">Email</label><input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /></div>
              <div><label className="form-label">Password</label><input className="form-input" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required minLength={8} /></div>
              <div>
                <label className="form-label">Role</label>
                <select className="form-input" value={form.role_code} onChange={e => setForm({ ...form, role_code: e.target.value })}>
                  {(roles.data || []).map(r => <option key={r.id} value={r.code}>{r.name} ({r.code})</option>)}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="form-label">Institution (optional)</label>
                <select className="form-input" value={form.institution_id} onChange={e => setForm({ ...form, institution_id: e.target.value })}>
                  <option value="">— No institution —</option>
                  {(institutions.data?.items || []).map(i => <option key={i.id} value={i.id}>{i.name} · {i.crn}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create user'}</Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <div className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div><h3 className="font-semibold">Accounts</h3><p className="page-subtitle">{total} user(s)</p></div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Button>
              <span className="text-sm text-muted-foreground">{page} / {pages}</span>
              <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
          {users.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading users…</div>
          ) : (users.data?.items.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No users found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>
                    {['Name', 'Email', 'CRN', 'Status', 'Created'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(users.data?.items || []).map(u => (
                    <tr key={u.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm font-medium">{u.full_name}</td>
                      <td className="px-4 py-3 text-sm">{u.email}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{u.crn || '—'}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(u.is_active ? 'Approved' : 'Suspended')}>{u.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate((u as any).created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card mt-6 p-6">
          <h3 className="mb-3 font-semibold">Roles & permissions</h3>
          {roles.error && <p className="text-sm text-red-700">{roles.error}</p>}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(roles.data || []).map(r => (
              <div key={r.id} className="rounded-lg border p-4" style={{ borderColor: 'var(--border)' }}>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-muted-foreground">{r.code} · {r.permissions.length} permissions</div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {r.permissions.slice(0, 6).map(p => <span key={p} className="badge badge-neutral text-[10px]">{p}</span>)}
                  {r.permissions.length > 6 && <span className="badge badge-neutral text-[10px]">+{r.permissions.length - 6}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
