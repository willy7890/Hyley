import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Scale, ShieldCheck, Mail, Lock, KeyRound } from 'lucide-react'
import { api, tokenStore } from '@/api/client'
import NightBackdrop from '@/components/public/NightBackdrop'

export type Me = { id?: string; full_name: string; email: string; roles: string[]; is_superadmin?: boolean }

const SYSTEM_ADMIN_ROLE_CODES = [
  'SUPER_ADMIN',
  'SYSTEM_ADMINISTRATOR',
  'INSTITUTION_VERIFICATION_OFFICER',
  'FINANCIAL_ADMINISTRATOR',
  'SUBSCRIPTION_BILLING_OFFICER',
  'TECHNICAL_SUPPORT_OFFICER',
  'SECURITY_ADMINISTRATOR',
  'COMPLIANCE_AUDIT_OFFICER',
  'CUSTOMER_RELATIONSHIP_OFFICER',
]

const AUTHORIZED_SYSTEM_ADMIN_EMAIL = 'wilbardmagaso777@gmail.com'

export const isSystemAdmin = (me: Me | null) => {
  if (!me) return false
  if ((me.email || '').trim().toLowerCase() !== AUTHORIZED_SYSTEM_ADMIN_EMAIL) return false
  if (me.is_superadmin) return true
  return (me.roles || []).some((r) => SYSTEM_ADMIN_ROLE_CODES.includes(r))
}

const inputClass = "h-12 w-full rounded-[10px] border border-transparent bg-[#F3F6F8] pl-10 pr-4 text-sm text-[#101B24] outline-none transition placeholder:text-[#8A969E] focus:border-[#76CFC3] focus:ring-[3px] focus:ring-[#76CFC3]/25"

const PUBLIC_BASE = (import.meta as any).env?.VITE_PUBLIC_URL ?? ((import.meta as any).env?.DEV ? 'http://localhost:3000' : '')
const publicHref = (path: string) => `${PUBLIC_BASE}${path}`

const navPill = "hidden items-center rounded-full border border-white/10 bg-white/[0.02] px-4 py-2 text-[13.5px] font-medium text-[#E9F0F3] transition hover:border-white/25 hover:bg-white/[0.07] md:inline-flex"

export default function Login({ onDone }: { onDone: () => Promise<void> | void }) {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [stage, setStage] = useState<'credentials' | 'otp'>('credentials')
  const [otp, setOtp] = useState('')
  const [otpFieldError, setOtpFieldError] = useState('')
  const [challenge, setChallenge] = useState<{ hint: string | null; devCode?: string }>({ hint: null })
  const [forgotOpen, setForgotOpen] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const finish = async (data: { access_token?: string; refresh_token?: string }, fallback: string) => {
    if (!data?.access_token) {
      setNotice({ kind: 'error', text: fallback })
      return
    }
    tokenStore.set(data.access_token, data.refresh_token)
    try {
      await api<Me>('/auth/me')
    } catch {
      tokenStore.clear()
      setNotice({ kind: 'error', text: 'Unable to verify your account. Please try again.' })
      return
    }
    setNotice({ kind: 'success', text: 'Welcome back to Hyley. Login successful.' })
    await new Promise((r) => setTimeout(r, 500))
    await onDone()
    nav('/admin/dashboard', { replace: true })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (stage === 'otp') {
      const code = otp.trim()
      if (!/^\d{6}$/.test(code)) {
        setOtpFieldError('Enter the 6-digit verification code.')
        return
      }
      setOtpFieldError('')
      setNotice(null)
      setSubmitting(true)
      try {
        const data = await api<{ access_token?: string; refresh_token?: string }>('/auth/login/mfa', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim().toLowerCase(), password, otp: code, platform: 'admin_web' }),
        })
        await finish(data, 'The verification code is invalid or has expired. Please try again.')
      } catch (err: any) {
        setNotice({ kind: 'error', text: err?.message || 'The verification code is invalid or has expired. Please try again.' })
      } finally {
        setSubmitting(false)
      }
      return
    }

    const errs: Record<string, string> = {}
    const normalized = email.trim().toLowerCase()
    if (!normalized) errs.email = 'Email address is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) errs.email = 'Enter a valid email address.'
    if (!password) errs.password = 'Password is required.'
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setNotice(null)
    setSubmitting(true)
    try {
      const data = await api<{ access_token?: string; refresh_token?: string; mfa_required?: boolean; message?: string; destination_hint?: string; dev_code?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: normalized, password, platform: 'admin_web' }),
      })
      if (data?.mfa_required) {
        setChallenge({ hint: data.destination_hint ?? null, devCode: data.dev_code })
        setOtp('')
        setOtpFieldError('')
        setStage('otp')
        return
      }
      await finish(data, 'The server returned an incomplete response. Please try again.')
    } catch (err: any) {
      setNotice({ kind: 'error', text: err?.message || 'Invalid email or password. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const setField = (key: 'email' | 'password') => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (key === 'email') setEmail(e.target.value)
    else setPassword(e.target.value)
    if (fieldErrors[key]) setFieldErrors({ ...fieldErrors, [key]: '' })
  }

  const noticeTone = {
    error: 'border-[#F43F5E]/35 bg-[#F43F5E]/10 text-[#FCA5B5]',
    success: 'border-[#5EEAD4]/35 bg-[#2DD4BF]/10 text-[#A7F3E4]',
    info: 'border-white/12 bg-white/[0.04] text-[#C9D6DE]',
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0B1420] text-[#F5F7FA]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover opacity-55"
        style={{ backgroundImage: "url('/images/hyley-justice-hero.jpeg')", backgroundPosition: '68% 30%' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(90deg, rgba(7,14,24,0.96) 0%, rgba(7,14,24,0.88) 32%, rgba(7,14,24,0.52) 60%, rgba(7,14,24,0.30) 100%), linear-gradient(180deg, rgba(7,14,24,0.88) 0%, rgba(7,14,24,0.30) 38%, rgba(9,17,28,0.88) 82%, #0B1420 100%), radial-gradient(900px 560px at 42% 78%, rgba(18,116,112,0.28), transparent 62%)' }}
      />
      <NightBackdrop />
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-3">
            <Link to="/admin/dashboard" className="flex items-center gap-3" aria-label="Hyley administration">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-b from-[#8FE0D5] to-[#4FB3A7] text-[#04231F] shadow-[0_6px_18px_rgba(118,207,195,0.25)]">
                <Scale size={20} strokeWidth={1.8} />
              </span>
              <span className="text-lg font-semibold tracking-tight text-[#F5F7FA]" style={{ fontFamily: 'Poppins, Inter, sans-serif' }}>Hyley</span>
            </Link>
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-[#A6B3C2] sm:inline-flex">
              <ShieldCheck size={13} className="text-[#76CFC3]" /> System Administration
            </span>
          </div>
          <nav className="flex items-center gap-2.5" aria-label="Primary">
            <a className={navPill} href={publicHref('/')}>Home</a>
            <a className={navPill} href={publicHref('/#about')}>About</a>
            <Link className={navPill} to="/admin/login">Login</Link>
            <a className="inline-flex items-center rounded-full bg-gradient-to-r from-[#F7A8C4] via-[#C39BF7] to-[#A78BFA] px-5 py-2 text-[13.5px] font-semibold text-[#231035] transition hover:brightness-105" href={publicHref('/register')}>
              Get started
            </a>
          </nav>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-[400px] rounded-2xl border border-white/10 bg-[#0A1420]/60 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:p-7">
            <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em]" style={{ color: '#F4F8FA', fontFamily: 'Poppins, Inter, sans-serif' }}>
              {stage === 'otp' ? 'Verify your sign in' : 'Welcome back'}
            </h1>
            <p className="mb-8 mt-2 text-sm leading-6 text-[#93A6B2]">
              {stage === 'otp'
                ? 'Enter the verification code to complete your secure sign in.'
                : 'Sign in to your Hyley administration account.'}
            </p>

            {notice && (
              <div className={`mb-5 rounded-lg border px-4 py-3 text-[13px] leading-6 ${noticeTone[notice.kind]}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
                {notice.text}
              </div>
            )}

            <form onSubmit={submit} noValidate className="space-y-[18px]">
              {stage === 'otp' ? (
                <>
                  <div className="grid gap-2">
                    <label className="text-[12.5px] font-medium text-[#DDE7EC]" htmlFor="otp">Verification code</label>
                    <div className="relative">
                      <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7280]" />
                      <input
                        id="otp"
                        className={inputClass}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '')); if (otpFieldError) setOtpFieldError('') }}
                        placeholder="6-digit code"
                        aria-invalid={!!otpFieldError}
                        autoFocus
                      />
                    </div>
                    {otpFieldError && <p className="text-xs text-[#FCA5B5]" role="alert">{otpFieldError}</p>}
                    <p className="text-xs leading-relaxed text-[#8FA2AE]">We sent a code to {challenge.hint || 'your email address'}.</p>
                    {challenge.devCode && (
                      <p className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-[#A6B3C2]">
                        Development mode — your code is <span className="font-semibold text-[#F5F7FA]">{challenge.devCode}</span>
                      </p>
                    )}
                  </div>
                  <button type="submit" disabled={submitting} className="h-12 w-full rounded-[10px] bg-gradient-to-b from-[#7FF0DD] via-[#2DD4BF] to-[#14B8A6] text-sm font-semibold text-[#04241F] shadow-[0_10px_26px_rgba(45,212,191,0.25)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60">
                    {submitting ? 'Verifying…' : 'Verify and continue'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStage('credentials'); setOtp(''); setOtpFieldError(''); setNotice(null) }}
                    className="w-full rounded-[10px] border border-white/20 px-4 py-2.5 text-sm font-medium text-[#EAF2F5] transition hover:bg-white/[0.06]"
                  >
                    Back to sign in
                  </button>
                </>
              ) : (
                <>
                  <div className="grid gap-2">
                    <label className="text-[12.5px] font-medium text-[#DDE7EC]" htmlFor="email">Email address</label>
                    <div className="relative">
                      <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7280]" />
                      <input
                        id="email"
                        className={inputClass}
                        type="email"
                        value={email}
                        onChange={setField('email')}
                        placeholder="admin@hyley.com"
                        autoComplete="email"
                        aria-invalid={!!fieldErrors.email}
                      />
                    </div>
                    {fieldErrors.email && <p className="text-xs text-[#FCA5B5]" role="alert">{fieldErrors.email}</p>}
                  </div>
                  <div className="grid gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <label className="text-[12.5px] font-medium text-[#DDE7EC]" htmlFor="password">Password</label>
                      <button type="button" onClick={() => setForgotOpen((v) => !v)} className="text-[12.5px] font-medium text-[#5EEAD4] hover:underline">
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F7280]" />
                      <input
                        id="password"
                        className={`${inputClass} pr-11`}
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={setField('password')}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        aria-invalid={!!fieldErrors.password}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7C88] hover:text-[#101B24]"
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {fieldErrors.password && <p className="text-xs text-[#FCA5B5]" role="alert">{fieldErrors.password}</p>}
                  </div>

                  {forgotOpen && (
                    <div className="rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-[13px] leading-6 text-[#A6B3C2]">
                      Password recovery for the system administration account is handled through the authorized recovery process. If you need assistance, contact <a className="font-medium text-[#5EEAD4] underline underline-offset-2" href="mailto:support@hyley.com">support@hyley.com</a>.
                    </div>
                  )}

                  <button type="submit" disabled={submitting} className="h-12 w-full rounded-[10px] bg-gradient-to-b from-[#7FF0DD] via-[#2DD4BF] to-[#14B8A6] text-sm font-semibold text-[#04241F] shadow-[0_10px_26px_rgba(45,212,191,0.25)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60">
                    {submitting ? 'Signing you in…' : 'Log in'}
                  </button>
                </>
              )}
            </form>

            <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7E919D]">Security</p>
              <ul className="mt-2.5 grid gap-2 text-[11.5px] leading-5 text-[#8FA2AE]">
                <li className="flex items-center gap-2"><ShieldCheck size={12} className="shrink-0 text-[#76CFC3]" /> Multi-factor protected sign-in</li>
                <li className="flex items-center gap-2"><Lock size={12} className="shrink-0 text-[#76CFC3]" /> Role-restricted administrative access</li>
                <li className="flex items-center gap-2"><KeyRound size={12} className="shrink-0 text-[#76CFC3]" /> Sensitive actions are recorded in the audit log</li>
              </ul>
            </div>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-6xl px-6 pb-6 text-xs text-[#5F7280]">
          © {new Date().getFullYear()} Hyley. Confidential administrative system.
        </footer>
      </div>
    </div>
  )
}
