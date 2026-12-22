import { Building2, LockKeyhole, Palette, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../App'
import { AppearancePanel } from '@shared/lib/theme'

function initials(name?: string) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'HY'
  return ((parts[0][0] || '') + (parts[1]?.[0] || '')).toUpperCase()
}

export default function SettingsPage() {
  const { me } = useAuth()
  const roles = me?.roles || []
  const institutions = me?.institution_ids || []

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Your profile, institution access and appearance preferences.</p>
        </div>
        <span className="badge badge-green">Client account</span>
      </div>

      <section className="settings-hero p-6 sm:p-7">
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="settings-avatar" aria-hidden="true">{initials(me?.full_name)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl">{me?.full_name || 'Client account'}</h2>
            <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{me?.email || 'No email on file'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {roles.length
                ? roles.map((role) => <span key={role} className="chip chip--teal">{role.replace(/_/g, ' ')}</span>)
                : <span className="chip chip--teal">Client</span>}
              <span className="chip">Secure session</span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><UserRound size={18} /></span>
            <div>
              <h3 className="text-[15px] font-semibold">Profile information</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">The identity shared across the web portal and Android app.</p>
            </div>
          </div>
          <div className="settings-card-body">
            <div className="kv-list">
              <div className="kv-row"><span className="kv-label">Full name</span><span className="kv-value">{me?.full_name || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Email address</span><span className="kv-value">{me?.email || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Account ID</span><span className="kv-value font-mono text-[11px]">{me?.id || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Roles</span><span className="kv-value">{roles.join(', ') || 'Client'}</span></div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><Building2 size={18} /></span>
            <div>
              <h3 className="text-[15px] font-semibold">Institution access</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Your matters are scoped to the institutions linked to this account.</p>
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
                : <span className="text-sm text-[var(--text-secondary)]">No institution links on this account.</span>}
            </div>
          </div>
        </section>

        <section className="settings-card xl:col-span-2">
          <div className="settings-card-head">
            <span className="settings-icon"><Palette size={18} /></span>
            <div>
              <h3 className="text-[15px] font-semibold">Appearance</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Choose a color mode and accent. Preferences are saved on this device.</p>
            </div>
          </div>
          <div className="settings-card-body">
            <AppearancePanel />
          </div>
        </section>

        <section className="settings-card xl:col-span-2">
          <div className="settings-card-head">
            <span className="settings-icon"><ShieldCheck size={18} /></span>
            <div>
              <h3 className="text-[15px] font-semibold">Privacy & security</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Controls enforced by the Hyley backend for every request.</p>
            </div>
          </div>
          <div className="settings-card-body grid gap-3 sm:grid-cols-2">
            {[
              'You only see information authorized for you.',
              'Internal legal notes and confidential minutes are never shown.',
              'Documents are downloaded through secure authorized access.',
              'Sessions use short-lived access tokens with rotating refresh tokens.',
            ].map((item) => (
              <p key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-[var(--text-secondary)]">
                <LockKeyhole size={15} className="mt-1 shrink-0 text-[var(--primary)]" /> {item}
              </p>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
