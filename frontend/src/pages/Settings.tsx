import { Settings as SettingsIcon, Moon, Sun, CheckCircle2, ShieldCheck } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { useApi, formatDate } from '@/api/useApi'
import { useTheme, ACCENTS } from '@/lib/theme'

interface Me {
  id: string
  email: string
  full_name: string
  roles: string[]
  institution_ids: string[]
  is_superadmin: boolean
  platform: string
}

export default function Settings() {
  const me = useApi<Me>('/auth/me')
  const { theme, setTheme, accent, setAccent } = useTheme()

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Settings" subtitle="Your profile, appearance and platform security information." icon={<SettingsIcon className="h-5 w-5" />} />
        {me.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{me.error}</div>}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6">
            <h3 className="mb-1 font-semibold">Profile</h3>
            <p className="page-subtitle mb-5">Your administrator account identity.</p>
            {me.loading ? (
              <p className="text-sm text-muted-foreground">Loading profile…</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 text-sm">
                <div><p className="text-muted-foreground">Full name</p><p className="mt-1 font-medium">{me.data?.full_name || '—'}</p></div>
                <div><p className="text-muted-foreground">Email</p><p className="mt-1 font-medium">{me.data?.email || '—'}</p></div>
                <div><p className="text-muted-foreground">Roles</p><p className="mt-1 font-medium">{me.data?.roles?.join(', ') || '—'}</p></div>
                <div><p className="text-muted-foreground">Access level</p><p className="mt-1 font-medium">{me.data?.is_superadmin ? 'Super Administrator' : 'Administrator'}</p></div>
                <div><p className="text-muted-foreground">Institutions</p><p className="mt-1 font-medium break-all">{me.data?.institution_ids?.length || 0}</p></div>
                <div><p className="text-muted-foreground">Signed in via</p><p className="mt-1 font-medium">{me.data?.platform || '—'}</p></div>
              </div>
            )}
          </div>

          <div className="surface-card p-6">
            <h3 className="mb-1 font-semibold">Appearance</h3>
            <p className="page-subtitle mb-5">Preferences are saved on this device and applied instantly.</p>
            <p className="form-label">Mode</p>
            <div className="mb-6 flex gap-2">
              <button onClick={() => setTheme('light')} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition ${theme === 'light' ? 'border-primary bg-green-tint text-primary' : 'border-border bg-card hover:bg-accent'}`}>
                <Sun className="h-4 w-4" /> Light {theme === 'light' && <CheckCircle2 className="h-3.5 w-3.5" />}
              </button>
              <button onClick={() => setTheme('dark')} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition ${theme === 'dark' ? 'border-primary bg-green-tint text-primary' : 'border-border bg-card hover:bg-accent'}`}>
                <Moon className="h-4 w-4" /> Dark {theme === 'dark' && <CheckCircle2 className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="form-label">Accent colour</p>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map(a => (
                <button key={a.id} onClick={() => setAccent(a.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${accent === a.id ? 'border-primary bg-green-tint text-foreground' : 'border-border bg-card hover:bg-accent'}`}>
                  <span className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: a.color }} />
                  {a.label}
                  {accent === a.id && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                </button>
              ))}
            </div>
          </div>

          <div className="surface-card p-6">
            <h3 className="mb-1 flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Security</h3>
            <p className="page-subtitle mb-5">Enforced by the backend for every request.</p>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>• Passwords are hashed with Argon2id.</p>
              <p>• Sessions use short-lived access tokens and rotating refresh tokens.</p>
              <p>• Sensitive actions are written to an append-only audit log.</p>
              <p>• Tenant isolation prevents cross-institution access.</p>
            </div>
          </div>

          <div className="surface-card p-6">
            <h3 className="mb-1 font-semibold">System information</h3>
            <p className="page-subtitle mb-5">About this deployment.</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Application</span><span className="font-medium">SIBARY Court Platform</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Portal</span><span className="font-medium">Administrator</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">API</span><span className="font-medium">/api/v1</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Session started</span><span className="font-medium">{formatDate((me.data as any)?.created_at)}</span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
