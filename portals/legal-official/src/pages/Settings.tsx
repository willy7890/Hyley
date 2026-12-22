import { useEffect, useState } from 'react'
import { Building2, LockKeyhole, Palette, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../App'
import { AppearancePanel } from '@shared/lib/theme'
import { api } from '@shared/api/client'

type InstitutionProfile = { id: string; name?: string; crn?: string; status?: string; email?: string }

function initials(name?: string) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'HY'
  return ((parts[0][0] || '') + (parts[1]?.[0] || '')).toUpperCase()
}

export default function SettingsPage() {
  const { me } = useAuth()
  const roles = me?.roles || []
  const institutions = me?.institution_ids || []
  const [institution, setInstitution] = useState<InstitutionProfile | null>(null)

  useEffect(() => {
    const id = institutions[0]
    if (!id) return
    let active = true
    api.get<InstitutionProfile>(`/institutions/${id}`)
      .then((value) => { if (active) setInstitution(value) })
      .catch(() => { /* the card falls back to the institution id */ })
    return () => { active = false }
  }, [institutions])

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Your profile, institution details and appearance preferences.</p>
        </div>
        <span className="badge badge-green">Legal workspace</span>
      </div>

      <section className="settings-hero p-6 sm:p-7">
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="settings-avatar" aria-hidden="true">{initials(me?.full_name)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl">{me?.full_name || 'Legal professional'}</h2>
            <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{me?.email || 'No email on file'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {roles.length
                ? roles.map((role) => <span key={role} className="chip chip--teal">{role.replace(/_/g, ' ')}</span>)
                : <span className="chip chip--teal">Staff</span>}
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
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Your account identity across supported Hyley platforms.</p>
            </div>
          </div>
          <div className="settings-card-body">
            <div className="kv-list">
              <div className="kv-row"><span className="kv-label">Full name</span><span className="kv-value">{me?.full_name || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Email address</span><span className="kv-value">{me?.email || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Roles</span><span className="kv-value">{roles.join(', ') || 'Staff'}</span></div>
              <div className="kv-row"><span className="kv-label">Institution access</span><span className="kv-value">{institutions.length}</span></div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><Building2 size={18} /></span>
            <div>
              <h3 className="text-[15px] font-semibold">Institution information</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">The institution context your workspace operates in.</p>
            </div>
          </div>
          <div className="settings-card-body">
            <div className="kv-list">
              <div className="kv-row"><span className="kv-label">Institution</span><span className="kv-value">{institution?.name || (institutions[0] ? `${institutions[0].slice(0, 8)}…` : 'No institution linked')}</span></div>
              <div className="kv-row"><span className="kv-label">Registration number</span><span className="kv-value font-mono text-[11px]">{institution?.crn || '—'}</span></div>
              <div className="kv-row"><span className="kv-label">Verification status</span><span className="kv-value">{institution?.status || 'See verification page'}</span></div>
              <div className="kv-row"><span className="kv-label">Contact email</span><span className="kv-value">{institution?.email || '—'}</span></div>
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
              <h3 className="text-[15px] font-semibold">Security</h3>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">Security controls are enforced by the backend.</p>
            </div>
          </div>
          <div className="settings-card-body grid gap-3 sm:grid-cols-2">
            {[
              'Passwords are hashed with Argon2id.',
              'Sessions use short-lived access tokens and rotating refresh tokens.',
              'All sensitive actions are written to an append-only audit log.',
              'Tenant isolation prevents cross-institution access.',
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
