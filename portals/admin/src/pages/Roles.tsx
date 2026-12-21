import { KeyRound, RefreshCw, Shield } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi } from '@/api/useApi'
import type { Role } from '@/api/types'

export default function Roles() {
  const roles = useApi<Role[]>('/admin/roles')

  const totalPermissions = (roles.data || []).reduce((sum, r) => sum + (r.permissions?.length || 0), 0)

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Roles & Permissions"
          subtitle="Review the role definitions and permission scopes configured on the platform."
          icon={<KeyRound className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => void roles.reload()}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />

        {roles.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{roles.error}</div>}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Defined roles</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{roles.data?.length ?? 0}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Total permission assignments</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{totalPermissions}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Access model</p>
            <p className="mt-2 text-sm font-medium text-foreground">Role-based access control (RBAC)</p>
            <p className="mt-1 text-xs text-muted-foreground">Permissions are enforced by the backend.</p>
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-semibold text-foreground">Role directory</h3>
            <p className="page-subtitle">Each role bundles permissions that determine what an account can do.</p>
          </div>

          {roles.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading roles…</div>
          ) : (roles.data || []).length === 0 ? (
            <div className="p-10 text-center">
              <Shield className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No roles found.</p>
            </div>
          ) : (
            <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
              {(roles.data || []).map((r) => (
                <div key={r.id} className="rounded-xl border p-5" style={{ borderColor: 'var(--border)', backgroundColor: '#FBFCFA' }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-foreground">{r.name}</h4>
                      <p className="mt-1 text-xs font-mono text-muted-foreground">{r.code}</p>
                    </div>
                    <span className="inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium" style={{ borderColor: 'var(--green-tint-strong)', backgroundColor: 'var(--green-tint)', color: 'var(--text-secondary)' }}>
                      {r.permissions?.length || 0} permissions
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Permissions</p>
                    {(!r.permissions || r.permissions.length === 0) ? (
                      <p className="text-sm text-muted-foreground">No permissions assigned.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {r.permissions.map((p) => (
                          <span key={p} className="badge badge-neutral text-[10px]">{p}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
