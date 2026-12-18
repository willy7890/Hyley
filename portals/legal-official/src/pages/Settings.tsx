import { useAuth } from '../App'
import { Card, CardHeader } from '../components/ui'
import { AccentPicker } from '@shared/lib/theme'

export default function SettingsPage() {
  const { me } = useAuth()
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Settings</h1><p className="page-subtitle">Manage your profile and institution preferences.</p></div>
      <Card>
        <CardHeader title="Profile" subtitle="Your account identity is shared across supported platforms." />
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
          <div><div className="text-[var(--text-secondary)]">Full name</div><div className="font-medium mt-1">{me?.full_name}</div></div>
          <div><div className="text-[var(--text-secondary)]">Email</div><div className="font-medium mt-1">{me?.email}</div></div>
          <div><div className="text-[var(--text-secondary)]">Roles</div><div className="font-medium mt-1">{me?.roles?.join(', ') || '—'}</div></div>
          <div><div className="text-[var(--text-secondary)]">Institution IDs</div><div className="font-medium mt-1 break-all">{me?.institution_ids?.join(', ') || '—'}</div></div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Appearance" subtitle="Pick an accent colour. Your choice is saved on this device and follows light/dark mode." />
        <div className="p-5"><AccentPicker /></div>
      </Card>
      <Card>
        <CardHeader title="Security" subtitle="Security controls are enforced by the backend." />
        <div className="p-5 text-sm text-[var(--text-secondary)] space-y-2">
          <p>• Passwords are hashed with Argon2id.</p>
          <p>• Sessions use short-lived access tokens and rotating refresh tokens.</p>
          <p>• All sensitive actions are audit logged.</p>
          <p>• Tenant isolation prevents cross-institution access.</p>
        </div>
      </Card>
    </div>
  )
}
