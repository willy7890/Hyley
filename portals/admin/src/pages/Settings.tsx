import {
  Settings as SettingsIcon, Moon, Sun, CheckCircle2, ShieldCheck,
  UserRound, Building2, Palette, Database, LockKeyhole,
} from 'lucide-react'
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
  created_at?: string
}

function initials(name?: string) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SA'
  return ((parts[0][0] || '') + (parts[1]?.[0] || '')).toUpperCase()
}

export default function Settings() {
  const me = useApi<Me>('/auth/me')
  const { theme, setTheme, accent, setAccent } = useTheme()
  const roles = me.data?.roles || []
  const institutions = me.data?.institution_ids || []

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader title="Settings" subtitle="Your administrator profile, appearance and platform security information." icon={<SettingsIcon className="h-5 w-5" />} />

        {me.error && <div className="alert alert--error" role="alert">{me.error}</div>}

        <div className="settings-hero p-6 sm:p-7">
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="settings-avatar" aria-hidden="true">{initials(me.data?.full_name)}</span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl">{me.data?.full_name || 'System Administrator'}</h2>
              <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{me.data?.email || 'Loading administrator identity…'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {roles.length
                  ? roles.map((role) => <span key={role} className="chip chip--teal">{role.replace(/_/g, ' ')}</span>)
                  : <span className="chip chip--teal">Administrator</span>}
                <span className="chip">{me.data?.is_superadmin ? 'Super Administrator' : 'Administrator'}</span>
                <span className="chip">MFA protected</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <section className="settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><UserRound size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">Profile information</h3>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">The administrator account identity used for privileged access.</p>
              </div>
            </div>
            <div className="settings-card-body">
              {me.loading ? (
                <div className="space-y-3" aria-label="Loading profile">
                  {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton h-9 w-full" />)}
                </div>
              ) : (
                <div className="kv-list">
                  <div className="kv-row"><span className="kv-label">Full name</span><span className="kv-value">{me.data?.full_name || '—'}</span></div>
                  <div className="kv-row"><span className="kv-label">Email address</span><span className="kv-value">{me.data?.email || '—'}</span></div>
                  <div className="kv-row"><span className="kv-label">Account ID</span><span className="kv-value font-mono text-[11px]">{me.data?.id || '—'}</span></div>
                  <div className="kv-row"><span className="kv-label">Access level</span><span className="kv-value">{me.data?.is_superadmin ? 'Super Administrator' : 'Administrator'}</span></div>
                  <div className="kv-row"><span className="kv-label">Signed in via</span><span className="kv-value">{me.data?.platform || 'admin_web'}</span></div>
                </div>
              )}
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><Building2 size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">Institution access</h3>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Institution contexts linked to this administrator account.</p>
              </div>
            </div>
            <div className="settings-card-body">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 px-4 py-3">
                <span className="text-sm text-[var(--text-secondary)]">Linked institutions</span>
                <span className="text-lg font-semibold text-[var(--text-main)]">{institutions.length}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {institutions.length
                  ? institutions.map((id) => <span key={id} className="chip font-mono">{id.slice(0, 8)}…</span>)
                  : <span className="text-sm text-[var(--text-secondary)]">Platform-wide access (all institutions).</span>}
              </div>
              <div className="kv-list mt-4">
                <div className="kv-row"><span className="kv-label">Access scope</span><span className="kv-value">{institutions.length ? 'Linked institutions' : 'Platform-wide'}</span></div>
                <div className="kv-row"><span className="kv-label">Authentication</span><span className="kv-value">MFA protected</span></div>
                <div className="kv-row"><span className="kv-label">Session</span><span className="kv-value">Active</span></div>
              </div>
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><Palette size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">Appearance</h3>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Preferences are saved on this device and applied instantly.</p>
              </div>
            </div>
            <div className="settings-card-body space-y-6">
              <div>
                <p className="form-label">Color mode</p>
                <div className="segmented" role="group" aria-label="Color mode">
                  <button type="button" onClick={() => setTheme('light')} aria-pressed={theme === 'light'} className={`segmented-btn ${theme === 'light' ? 'segmented-btn--active' : ''}`}>
                    <Sun className="h-4 w-4" /> Light {theme === 'light' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                  <button type="button" onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'} className={`segmented-btn ${theme === 'dark' ? 'segmented-btn--active' : ''}`}>
                    <Moon className="h-4 w-4" /> Dark {theme === 'dark' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <p className="form-label">Accent color</p>
                <div className="swatch-grid" role="group" aria-label="Accent color">
                  {ACCENTS.map((option) => (
                    <button key={option.id} type="button" onClick={() => setAccent(option.id)} aria-pressed={accent === option.id} className={`swatch ${accent === option.id ? 'swatch--active' : ''}`}>
                      <span className="swatch-dot" style={{ backgroundColor: option.color }} />
                      {option.label}
                      {accent === option.id && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><ShieldCheck size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">Security</h3>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Enforced by the backend for every request.</p>
              </div>
            </div>
            <div className="settings-card-body grid gap-3">
              {[
                'Passwords are hashed with Argon2id.',
                'Sessions use short-lived access tokens and rotating refresh tokens.',
                'Sensitive actions are written to an append-only audit log.',
                'Tenant isolation prevents cross-institution access.',
                'Administrative APIs verify the authorized administrator on the backend.',
              ].map((item) => (
                <p key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-[var(--text-secondary)]">
                  <LockKeyhole size={15} className="mt-1 shrink-0 text-[var(--primary)]" /> {item}
                </p>
              ))}
            </div>
          </section>

          <section className="settings-card xl:col-span-2">
            <div className="settings-card-head">
              <span className="settings-icon"><Database size={18} /></span>
              <div>
                <h3 className="text-[15px] font-semibold">System information</h3>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">About this deployment.</p>
              </div>
            </div>
            <div className="settings-card-body grid gap-x-10 sm:grid-cols-2">
              <div className="kv-list">
                <div className="kv-row"><span className="kv-label">Application</span><span className="kv-value">Hyley</span></div>
                <div className="kv-row"><span className="kv-label">Portal</span><span className="kv-value">Administrator</span></div>
                <div className="kv-row"><span className="kv-label">API</span><span className="kv-value font-mono text-[11px]">/api/v1</span></div>
              </div>
              <div className="kv-list">
                <div className="kv-row"><span className="kv-label">Session started</span><span className="kv-value">{formatDate(me.data?.created_at)}</span></div>
                <div className="kv-row"><span className="kv-label">Theme</span><span className="kv-value capitalize">{theme}</span></div>
                <div className="kv-row"><span className="kv-label">Accent</span><span className="kv-value capitalize">{accent}</span></div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </section>
  )
}
