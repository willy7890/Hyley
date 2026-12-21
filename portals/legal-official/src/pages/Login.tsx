import { useState } from 'react'
import { Scale, ShieldCheck, ArrowRight, Building2, FileText, Lock } from 'lucide-react'
import { api, tokenStore } from '@shared/api/client'
import { useFeedback, friendlyError } from '@shared/lib/feedback'
import { Button, Input } from '../components/ui'

export default function LoginPage({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const fb = useFeedback('Signing you in...')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!email.trim()) errs.email = 'Email address is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email address.'
    if (!password) errs.password = 'Password is required.'
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return
    if (!fb.start('Signing you in...')) return
    try {
      const data = await api.post<{ access_token: string; refresh_token: string }>('/auth/login', {
        email, password, platform: 'legal_web'
      })
      tokenStore.set(data.access_token, data.refresh_token)
      fb.success('Login successful!', 'Welcome back. Redirecting you to your workspace...')
      await new Promise(r => setTimeout(r, 1000))
      await onSuccess()
    } catch (err: any) {
      fb.error(friendlyError(err, 'Invalid email or password. Please try again.'), 'Sign in failed')
    }
  }

  const set = (k: 'email' | 'password') => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (k === 'email') setEmail(e.target.value); else setPassword(e.target.value)
    if (fieldErrors[k]) setFieldErrors({ ...fieldErrors, [k]: '' })
  }
  const err = (k: string) => fieldErrors[k] ? <p className="text-xs text-red-600 mt-1.5" role="alert">{fieldErrors[k]}</p> : null

  return (
    <div className="min-h-screen bg-[var(--background)] grid lg:grid-cols-2">
      <section className="hidden lg:flex relative overflow-hidden border-r border-[var(--border)] bg-[linear-gradient(160deg,var(--card)_0%,var(--background)_55%,var(--muted)_100%)] p-12 xl:p-16 flex-col justify-between">
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full border border-[var(--border)]" />
        <div className="absolute bottom-16 left-10 w-44 h-44 rounded-full border border-[var(--border)]" />
        <div className="relative flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center shadow-sm"><Scale size={22} /></div>
          <div>
            <div className="text-xl font-bold tracking-tight text-[var(--text-main)]">Hyley</div>
            <div className="text-xs tracking-[0.18em] uppercase text-[var(--text-secondary)]">Legal Official Portal</div>
          </div>
        </div>

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/80 px-4 py-1.5 text-xs font-semibold text-[var(--primary)] mb-6">
            <ShieldCheck size={14} /> Secure institutional workspace
          </p>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight text-[var(--text-main)]">
            Manage legal work with structure, security, and confidence.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-[var(--text-secondary)] max-w-lg">
            Handle cases, clients, documents, meetings, and billing from one professional platform built for legal institutions.
          </p>
          <div className="mt-10 space-y-3 max-w-md">
            {[
              { icon: <Building2 size={16} />, text: 'Institution-centered case and client management' },
              { icon: <FileText size={16} />, text: 'Organized records, documents, and workflows' },
              { icon: <Lock size={16} />, text: 'Role-based access with secure audit trails' },
            ].map((item) => (
              <div key={item.text} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)]/70 px-4 py-3">
                <div className="w-8 h-8 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0">{item.icon}</div>
                <span className="text-sm text-[var(--text-secondary)]">{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-sm text-[var(--text-secondary)]">
          Hyley
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center"><Scale size={20} /></div>
            <div><div className="font-semibold">Hyley</div><div className="text-xs text-[var(--text-secondary)]">Legal Official Portal</div></div>
          </div>

          <div className="mb-6">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[var(--primary)] mb-3">Institution sign in</p>
            <h2 className="text-3xl font-bold tracking-tight text-[var(--text-main)]">Sign in</h2>
            <p className="text-[var(--text-secondary)] mt-2 leading-relaxed">Use your official staff account to access your institution workspace.</p>
          </div>

          <div className="mb-5">{fb.NoticeBox}</div>

          <div className="surface-card p-6 sm:p-7">
            <form onSubmit={submit} noValidate className="space-y-5">
              <div>
                <label className="form-label" htmlFor="login-email">Email address</label>
                <Input id="login-email" type="email" autoComplete="email" value={email} onChange={set('email')} placeholder="name@institution.com" aria-invalid={!!fieldErrors.email} required />
                {err('email')}
              </div>
              <div>
                <label className="form-label" htmlFor="login-password">Password</label>
                <div className="relative">
                  <Input id="login-password" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={set('password')} placeholder="Enter your password" aria-invalid={!!fieldErrors.password} required />
                  <button type="button" onClick={() => setShowPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--primary)]">{showPw ? 'Hide' : 'Show'}</button>
                </div>
                {err('password')}
              </div>
              <Button type="submit" disabled={fb.submitting} className="w-full justify-center">
                {fb.submitting ? 'Signing you in...' : 'Sign in securely'} <ArrowRight size={16} />
              </Button>
            </form>
          </div>

          <div className="mt-6 space-y-3 text-sm">
            <p className="text-[var(--text-secondary)]">New institution? <a className="text-[var(--primary)] font-semibold hover:underline" href="/user-platform/register">Register your institution</a></p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">Legal officials/staff: your institution administrator creates your account. Contact your administrator for access.</p>
          </div>
          <div className="mt-4 flex items-start gap-3 text-xs text-[var(--text-secondary)] leading-relaxed">
            <ShieldCheck size={16} className="text-[var(--primary)] mt-0.5 shrink-0" />
            <p>Authorized personnel only. Access is role-based and activity is recorded for accountability.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
