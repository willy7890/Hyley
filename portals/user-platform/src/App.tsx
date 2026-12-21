import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Scale, ArrowRight, ShieldCheck, Users, Briefcase, Clock, FileText, MessageSquare, CheckCircle2, Moon, Sun, Building2, UserCircle2 } from 'lucide-react'
import { ThemeProvider, useTheme } from '@shared/lib/theme'
import { api, tokenStore } from '@shared/api/client'
import { useFeedback, friendlyError } from '@shared/lib/feedback'
import LegalWorkspace from './workspaces/legal/App'
import ClientWorkspace from './workspaces/client/App'

type Me = { id: string; email: string; full_name: string; roles: string[]; institution_ids: string[]; is_superadmin: boolean }

function useMe() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const refresh = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    try { setMe(await api.get<Me>('/auth/me')) } catch { tokenStore.clear(); setMe(null) } finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])
  const logout = () => { tokenStore.clear(); setMe(null) }
  return { me, setMe, loading, refresh, logout }
}

function isClient(me: Me) { return me.roles?.includes('CLIENT') }
function isStaff(me: Me) { return me.roles?.some(r => ['INSTITUTION_ADMIN','MANAGING_PARTNER','ASSOCIATE_ADVOCATE','LEGAL_OFFICER','RECEPTIONIST','ACCOUNTANT'].includes(r)) }
function isAdminOnly(me: Me) { return me.is_superadmin || (me.roles?.includes('SUPER_ADMIN') && !isStaff(me) && !isClient(me)) }

function TopNav() {
  const { theme, toggle } = useTheme()
  return (
    <header className="sticky top-0 z-30 bg-[var(--card)]/95 backdrop-blur border-b border-[var(--border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white"><Scale size={20} /></div>
          <div><div className="font-semibold text-[var(--text-main)] leading-tight">Hyley</div><div className="text-xs text-[var(--text-secondary)]">Hyley</div></div>
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)]">Sign in</Link>
          <Link to="/register" className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold">Register institution</Link>
          <button onClick={toggle} className="p-2 rounded-lg hover:bg-[var(--muted)] text-[var(--text-secondary)]">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
        </div>
      </div>
    </header>
  )
}

function Landing() {
  const features = [
    { icon: <Briefcase size={20} />, title: 'Case management', text: 'Register cases, assign CRNs, track progress, and manage litigation and non-litigation work.' },
    { icon: <Users size={20} />, title: 'Client access', text: 'Give clients a clear, secure view of published updates, invoices, meetings, and documents.' },
    { icon: <FileText size={20} />, title: 'Documents & eOffice', text: 'Store records securely with controlled access, uploads, and authorized downloads.' },
    { icon: <MessageSquare size={20} />, title: 'Communication', text: 'Messaging, meetings, and notifications keep institutions and clients aligned.' },
    { icon: <Clock size={20} />, title: 'Calendar & meetings', text: 'Schedule meetings with conflict detection and shared visibility for authorized users.' },
    { icon: <ShieldCheck size={20} />, title: 'Secure by design', text: 'RBAC, tenant isolation, audit logs, and protected document access.' },
  ]
  return (
    <div className="min-h-screen app-bg text-[var(--foreground)]">
      <TopNav />
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{background: 'linear-gradient(180deg, color-mix(in srgb, var(--primary) 6%, transparent) 0%, transparent 60%)'}} />
        <div className="absolute -top-24 right-0 w-[500px] h-[500px] rounded-full opacity-20" style={{background: 'radial-gradient(circle, var(--primary) 0%, transparent 70%)'}} />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 items-center relative">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/80 px-4 py-1.5 text-xs font-semibold tracking-wide uppercase mb-5 text-[var(--primary)] shadow-sm">
              <Scale size={13} /> Hyley
            </div>
            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight text-[var(--text-main)] leading-[1.08]">A national-standard workspace for <span className="text-[var(--primary)]">modern justice.</span></h1>
            <p className="mt-6 text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">Manage cases, clients, documents, invoices, meetings, and communication in one secure platform — built for Legal Officials and the Clients they serve.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold shadow-sm transition">Register as Legal Official <ArrowRight size={16} /></Link>
              <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--muted)] font-semibold text-[var(--text-main)] transition">Sign in</Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[var(--text-secondary)]">
              <span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--primary)]" /> Secure by design</span>
              <span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--primary)]" /> Web & Android</span>
              <span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--primary)]" /> Audit-ready</span>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl opacity-30 blur-2xl" style={{background: 'linear-gradient(135deg, var(--primary), transparent)'}} />
            <div className="relative surface-card p-6 sm:p-8 border-[var(--border)]">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <div className="text-sm font-semibold text-[var(--text-main)]">Platform at a glance</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">Trusted digital legal operations</div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[var(--green-tint)] flex items-center justify-center text-[var(--primary)]"><Scale size={20} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {[{label:'Legal Officials',value:'Manage practice',icon:<Building2 className="text-[var(--primary)]" />},{label:'Clients',value:'Track cases',icon:<UserCircle2 className="text-[var(--primary)]" />},{label:'Security',value:'RBAC + audit',icon:<ShieldCheck className="text-[var(--primary)]" />},{label:'Platform',value:'Web + Android',icon:<Scale className="text-[var(--primary)]" />}].map(c => (
                  <div key={c.label} className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 p-4 hover:shadow-sm transition">
                    <div className="mb-3 w-9 h-9 rounded-lg bg-[var(--card)] border border-[var(--border)] flex items-center justify-center">{c.icon}</div>
                    <div className="text-xs text-[var(--text-secondary)] uppercase tracking-wide">{c.label}</div>
                    <div className="font-semibold text-[var(--text-main)] mt-1">{c.value}</div>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-[var(--green-tint)] border border-[var(--green-tint-strong)] px-4 py-3 text-sm text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--primary)]">Built for trust.</span> Every action is protected, recorded, and tenant-isolated.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--border)] bg-[var(--card)]/60 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          {[['Cases', 'Register & track'], ['Documents', 'Secure eOffice'], ['Payments', 'Invoices & receipts'], ['Access', 'Role-based control']].map(([k,v]) => (
            <div key={k}><div className="font-bold text-[var(--text-main)]">{k}</div><div className="text-xs text-[var(--text-secondary)] mt-1">{v}</div></div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 pb-20">
        <div className="max-w-2xl mb-10">
          <p className="text-[var(--primary)] font-semibold text-xs tracking-[0.2em] uppercase mb-2">Capabilities</p>
          <h2 className="text-3xl font-bold text-[var(--text-main)] tracking-tight">Built for real legal workflows</h2>
          <p className="text-[var(--text-secondary)] mt-3">Separate workspaces for Legal Officials and Clients, powered by one secure system.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map(f => (
            <div key={f.title} className="surface-card-hover p-6 group">
              <div className="w-12 h-12 rounded-xl bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center mb-4 ring-1 ring-[var(--green-tint-strong)] group-hover:scale-105 transition-transform">{f.icon}</div>
              <h3 className="font-semibold text-[var(--text-main)] text-lg">{f.title}</h3>
              <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="border-t border-[var(--border)] py-8 text-center text-sm text-[var(--text-secondary)] bg-[var(--card)]/50">
        © {new Date().getFullYear()} Hyley All rights reserved.
      </footer>
    </div>
  )
}

function Login({ onSuccess, initialMode = 'signin' }: { onSuccess: (me: Me) => void; initialMode?: 'signin' | 'signup' }) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode)
  const [tab, setTab] = useState<'staff' | 'client'>('staff')
  const [signupType, setSignupType] = useState<'legal_official' | 'client'>('legal_official')

  // Sign in state
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [crn, setCrn] = useState(''); const [otp, setOtp] = useState(''); const [pin, setPin] = useState(''); const [otpSent, setOtpSent] = useState(false)
  // Staff accounts must complete a second factor (SRS 11.1) before tokens are issued.
  const [stage, setStage] = useState<'credentials' | 'mfa'>('credentials')
  const [mfaOtp, setMfaOtp] = useState(''); const [mfaFieldError, setMfaFieldError] = useState('')
  const [challenge, setChallenge] = useState<{ hint: string | null; devCode?: string }>({ hint: null })
  const [showPw, setShowPw] = useState(false)
  const fb = useFeedback('Signing you in...')
  const { submitting } = fb
  const navigate = useNavigate()

  // Sign up (Legal Official / institution) state
  const [reg, setReg] = useState({ name: '', crn: '', email: '', phone: '', address: '', password: '', confirm: '' })
  const [regErrors, setRegErrors] = useState<Record<string, string>>({})
  const [showRegPw, setShowRegPw] = useState(false)
  const regFb = useFeedback('Creating your account...')

  const resetNotices = () => { fb.reset(); regFb.reset() }
  const switchMode = (m: 'signin' | 'signup') => { resetNotices(); setMode(m); setStage('credentials'); setMfaOtp(''); setMfaFieldError('') }

  /** Called only after the backend has issued a valid session. */
  const finish = async () => {
    if (!tokenStore.get()) {
      fb.error('The server did not return a session. Please try again.', 'Sign in failed')
      return false
    }
    const me = await api.get<Me>('/auth/me')
    if (isAdminOnly(me)) {
      fb.success('Login successful!', 'Redirecting you to System Administration...')
      const adminUrl = (import.meta as any).env?.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:3000/dashboard' : '/admin')
      // Keep the confirmation visible, then hand off to the authorized admin workspace.
      setTimeout(() => { window.location.assign(adminUrl) }, 900)
      return true
    }
    fb.success('Login successful!', 'Welcome back. Redirecting you to your workspace...')
    const target = isClient(me) ? '/client' : '/legal-official'
    // Keep the confirmation visible, then hand off to the authorized workspace.
    setTimeout(() => { onSuccess(me); navigate(target) }, 1000)
    return true
  }

  /** Stores tokens only when the backend actually returned them. */
  const completeLogin = async (data: { access_token?: string; refresh_token?: string }, fallback: string) => {
    if (!data?.access_token) {
      fb.error(fallback, 'Sign in failed')
      return false
    }
    tokenStore.set(data.access_token, data.refresh_token)
    return finish()
  }

  const staffLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fb.start('Signing you in...')) return
    try {
      const data = await api.post<any>('/auth/login', { email, password, platform: 'legal_web' })
      if (data?.mfa_required) {
        setChallenge({ hint: data.destination_hint ?? null, devCode: data.dev_code })
        setMfaOtp(''); setMfaFieldError(''); setStage('mfa')
        fb.reset()
        return
      }
      await completeLogin(data, 'The server returned an incomplete response. Please try again.')
    } catch (err: any) { fb.error(friendlyError(err, 'Invalid email or password. Please try again.'), 'Sign in failed') }
  }

  const mfaLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const code = mfaOtp.trim()
    if (!/^\d{6}$/.test(code)) { setMfaFieldError('Enter the 6-digit code.'); return }
    setMfaFieldError('')
    if (!fb.start('Verifying code...')) return
    try {
      const data = await api.post<any>('/auth/login/mfa', { email, password, otp: code, platform: 'legal_web' })
      await completeLogin(data, 'The verification code is invalid or has expired. Please try again.')
    } catch (err: any) { fb.error(friendlyError(err, 'The verification code is invalid or has expired.'), 'Verification failed') }
  }

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fb.start('Sending secure code...')) return
    try {
      const r = await api.post<any>('/auth/otp/request', { destination: crn, purpose: 'login' })
      fb.success('Code sent', r.dev_code ? `A one-time code has been sent to your registered contact. Development code: ${r.dev_code}` : 'A one-time code has been sent to your registered contact.')
      setOtpSent(true)
    } catch (err: any) { fb.error(friendlyError(err, 'We could not send a code. Please check your CRN and try again.'), 'Request failed') }
  }
  const clientLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fb.start('Verifying your code...')) return
    try {
      const data = await api.post<any>('/auth/client/login', { crn, otp, pin: pin || undefined, platform: 'client_web' })
      await completeLogin(data, 'The server returned an incomplete response. Please try again.')
    } catch (err: any) { fb.error(friendlyError(err, 'Invalid or expired code. Please try again.'), 'Verification failed') }
  }

  const validateReg = () => {
    const errs: Record<string, string> = {}
    if (!reg.name.trim()) errs.name = 'Institution name is required.'
    if (!reg.crn.trim()) errs.crn = 'Institution CRN / registration number is required.'
    if (!reg.email.trim()) errs.email = 'Official email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reg.email)) errs.email = 'Enter a valid email address.'
    if (reg.password.length < 8) errs.password = 'Password must be at least 8 characters.'
    if (reg.confirm !== reg.password) errs.confirm = 'Passwords do not match.'
    setRegErrors(errs)
    return Object.keys(errs).length === 0
  }

  const registerInstitution = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateReg()) return
    if (!regFb.start('Creating your account...')) return
    try {
      const { confirm: _confirm, ...payload } = reg
      await api.post('/institutions/register', { ...payload, admin_password: reg.password })
      regFb.success('Account created', 'Your institution account has been created and is awaiting System Administrator approval. You will be able to sign in after approval.')
      setReg({ name: '', crn: '', email: '', phone: '', address: '', password: '', confirm: '' })
      setRegErrors({})
    } catch (err: any) {
      regFb.error(friendlyError(err, 'We could not create the account. Please review your details and try again.'), 'Registration failed')
    }
  }

  const setRegField = (k: keyof typeof reg) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setReg({ ...reg, [k]: e.target.value })
    if (regErrors[k]) setRegErrors({ ...regErrors, [k]: '' })
  }
  const regErr = (k: string) => regErrors[k] ? <p className="text-xs text-red-600 mt-1.5" role="alert">{regErrors[k]}</p> : null

  return (
    <div className="min-h-screen app-bg flex">
      {/* Hero side */}
      <div className="hidden lg:flex lg:w-[52%] relative overflow-hidden p-12 xl:p-16 flex-col justify-between border-r border-[var(--border)]" style={{background: 'linear-gradient(160deg, var(--green-tint-strong) 0%, var(--green-tint) 45%, var(--card-bg) 100%)'}}>
        <div className="absolute inset-0 opacity-[0.35]" style={{backgroundImage: 'radial-gradient(circle at center, var(--primary) 0.8px, transparent 0.8px)', backgroundSize: '24px 24px'}} />
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full" style={{border: '1px solid color-mix(in srgb, var(--primary) 18%, transparent)'}} />
        <div className="absolute -top-10 -right-10 w-72 h-72 rounded-full" style={{border: '1px solid color-mix(in srgb, var(--primary) 14%, transparent)'}} />
        <div className="absolute bottom-20 -left-16 w-72 h-72 rounded-full" style={{border: '1px solid color-mix(in srgb, var(--primary) 12%, transparent)'}} />
        <div className="absolute top-1/2 right-10 w-40 h-40 rotate-45" style={{border: '1px solid color-mix(in srgb, var(--primary) 10%, transparent)'}} />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--primary)] flex items-center justify-center shadow-sm text-white"><Scale size={24} /></div>
            <div><div className="font-bold text-xl tracking-tight text-[var(--text-main)]">Hyley</div><div className="text-xs text-[var(--text-secondary)] tracking-[0.18em] uppercase">Digital Justice Platform</div></div>
          </Link>
        </div>
        <div className="relative max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/80 px-4 py-1.5 text-xs font-semibold tracking-wide uppercase mb-6 text-[var(--primary)] shadow-sm">
            <ShieldCheck size={14} /> Trusted &middot; Secure &middot; National Standard
          </div>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight mb-5 text-[var(--text-main)]">Justice, managed<br /><span className="text-[var(--primary)]">with confidence.</span></h1>
          <p className="text-[var(--text-secondary)] text-lg leading-relaxed max-w-lg">A unified platform for legal institutions and their clients — cases, documents, payments, meetings and communication, all in one secure place.</p>
          <div className="mt-10 grid grid-cols-3 gap-6 max-w-lg">
            {[{v:'Secure',l:'RBAC & audit trail'},{v:'Unified',l:'Web & Android'},{v:'Trusted',l:'Tenant isolation'}].map(s => (
              <div key={s.v}><div className="text-lg font-bold text-[var(--text-main)]">{s.v}</div><div className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{s.l}</div></div>
            ))}
          </div>
        </div>
        <div className="relative flex items-center justify-between text-sm text-[var(--text-secondary)]">
          <span>Hyley</span>
          <span className="hidden xl:inline">Hyley</span>
        </div>
      </div>

      {/* Form side */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <Link to="/" className="lg:hidden flex items-center gap-3 mb-8"><div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white"><Scale size={20} /></div><span className="font-semibold text-lg">Hyley</span></Link>
          <div className="surface-card p-7 sm:p-8">
            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[var(--muted)] border border-[var(--border)] mb-6">
              <button type="button" onClick={() => switchMode('signin')} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${mode==='signin'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Sign in</button>
              <button type="button" onClick={() => switchMode('signup')} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${mode==='signup'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Create account</button>
            </div>

            {mode === 'signin' ? (
              <>
                <div className="mb-7">
                  <p className="text-[var(--primary)] font-semibold text-xs tracking-[0.2em] uppercase mb-2">Welcome back</p>
                  <h2 className="text-3xl font-bold text-[var(--text-main)] tracking-tight">Sign in</h2>
                  <p className="text-[var(--text-secondary)] mt-2">Access your Legal or Client workspace.</p>
                </div>
                <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[var(--muted)] border border-[var(--border)] mb-6">
                  <button type="button" onClick={() => { setTab('staff'); fb.reset() }} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${tab==='staff'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Legal Official</button>
                  <button type="button" onClick={() => { setTab('client'); fb.reset() }} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${tab==='client'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Client (CRN)</button>
                </div>
                <div className="mb-4">{fb.NoticeBox}</div>
                {stage === 'mfa' ? (
                  <form onSubmit={mfaLogin} className="space-y-5">
                    <div>
                      <label className="form-label" htmlFor="mfa-code">Verification code</label>
                      <input id="mfa-code" className="form-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaOtp}
                        onChange={e => { setMfaOtp(e.target.value.replace(/\D/g, '')); if (mfaFieldError) setMfaFieldError('') }}
                        placeholder="6-digit code" aria-invalid={!!mfaFieldError} required autoFocus />
                      {mfaFieldError && <p className="text-xs text-red-600 mt-1.5" role="alert">{mfaFieldError}</p>}
                      <p className="text-xs text-[var(--text-secondary)] mt-2">Enter the code sent to {challenge.hint || 'your registered contact'}.</p>
                      {challenge.devCode && (
                        <p className="text-xs rounded-xl border border-[var(--border)] bg-[var(--muted)] px-3 py-2 mt-1">
                          Development mode — your code is <span className="font-semibold">{challenge.devCode}</span>
                        </p>
                      )}
                    </div>
                    <button disabled={submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{submitting ? 'Verifying...' : 'Verify and continue'}</button>
                    <button type="button" onClick={() => { setStage('credentials'); setMfaOtp(''); setMfaFieldError(''); fb.reset() }}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--muted)] transition">Back to sign in</button>
                  </form>
                ) : tab === 'staff' ? (
                  <form onSubmit={staffLogin} className="space-y-5">
                    <div><label className="form-label">Email address</label><input className="form-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@institution.co.tz" required /></div>
                    <div>
                      <label className="form-label">Password</label>
                      <div className="relative">
                        <input className="form-input pr-16" type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required />
                        <button type="button" onClick={() => setShowPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--primary)]">{showPw ? 'Hide' : 'Show'}</button>
                      </div>
                    </div>
                    <button disabled={submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{submitting ? 'Signing you in...' : 'Sign in securely'}</button>
                    <div className="flex justify-between text-sm pt-1">
                      <Link to="/forgot-password" className="text-[var(--primary)] font-medium hover:underline">Forgot password?</Link>
                      <button type="button" onClick={() => { setSignupType('legal_official'); switchMode('signup') }} className="text-[var(--primary)] font-medium hover:underline">Don&apos;t have an account? Sign up</button>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border)]">Legal official or staff member? Your institution administrator creates your account. Contact your institution for access.</p>
                  </form>
                ) : (
                  !otpSent ? (
                    <form onSubmit={requestOtp} className="space-y-5">
                      <div><label className="form-label">Client CRN</label><input className="form-input" value={crn} onChange={e => setCrn(e.target.value)} placeholder="CRN provided by your institution" required /></div>
                      <p className="text-xs text-[var(--text-secondary)] -mt-2">We will send a one-time code to your registered contact.</p>
                      <button disabled={submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{submitting ? 'Sending secure code...' : 'Send secure code'}</button>
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)] text-xs text-[var(--text-secondary)]">
                        <span>Need access? Contact your institution for a CRN.</span>
                        <button type="button" onClick={() => { setSignupType('client'); switchMode('signup') }} className="text-[var(--primary)] font-medium hover:underline whitespace-nowrap">Sign up</button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={clientLogin} className="space-y-5">
                      <div><label className="form-label">CRN</label><input className="form-input" value={crn} onChange={e => setCrn(e.target.value)} required /></div>
                      <div><label className="form-label">OTP code</label><input className="form-input" value={otp} onChange={e => setOtp(e.target.value)} placeholder="Enter the 6-digit code" required /></div>
                      <div><label className="form-label">PIN (optional)</label><input className="form-input" type="password" value={pin} onChange={e => setPin(e.target.value)} placeholder="Your PIN if set" /></div>
                      <button disabled={submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{submitting ? 'Verifying...' : 'Verify and sign in'}</button>
                      <button type="button" onClick={() => setOtpSent(false)} className="text-sm text-[var(--primary)] font-medium hover:underline">Use a different CRN</button>
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)] text-xs text-[var(--text-secondary)]">
                        <span>Need access? Contact your institution for a CRN.</span>
                        <button type="button" onClick={() => { setSignupType('client'); switchMode('signup') }} className="text-[var(--primary)] font-medium hover:underline whitespace-nowrap">Sign up</button>
                      </div>
                    </form>
                  )
                )}
              </>
            ) : (
              <>
                <div className="mb-6">
                  <p className="text-[var(--primary)] font-semibold text-xs tracking-[0.2em] uppercase mb-2">Get started</p>
                  <h2 className="text-3xl font-bold text-[var(--text-main)] tracking-tight">Create account</h2>
                  <p className="text-[var(--text-secondary)] mt-2">Choose your account type to continue.</p>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[var(--muted)] border border-[var(--border)] mb-5">
                  <button type="button" onClick={() => { setSignupType('legal_official'); regFb.reset() }} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${signupType==='legal_official'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Legal Official</button>
                  <button type="button" onClick={() => { setSignupType('client'); regFb.reset() }} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${signupType==='client'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Client</button>
                </div>

                <div className="mb-4">{regFb.NoticeBox}</div>

                {signupType === 'legal_official' ? (
                  <form onSubmit={registerInstitution} noValidate className="space-y-4">
                    <div>
                      <label className="form-label" htmlFor="su-name">Institution name</label>
                      <input id="su-name" className="form-input" value={reg.name} onChange={setRegField('name')} aria-invalid={!!regErrors.name} required />
                      {regErr('name')}
                    </div>
                    <div>
                      <label className="form-label" htmlFor="su-crn">Institution CRN / Registration No.</label>
                      <input id="su-crn" className="form-input" value={reg.crn} onChange={setRegField('crn')} aria-invalid={!!regErrors.crn} required />
                      {regErr('crn')}
                    </div>
                    <div>
                      <label className="form-label" htmlFor="su-email">Official email</label>
                      <input id="su-email" className="form-input" type="email" autoComplete="email" value={reg.email} onChange={setRegField('email')} placeholder="you@institution.co.tz" aria-invalid={!!regErrors.email} required />
                      {regErr('email')}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="form-label" htmlFor="su-phone">Phone</label>
                        <input id="su-phone" className="form-input" type="tel" autoComplete="tel" value={reg.phone} onChange={setRegField('phone')} />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="su-address">Address</label>
                        <input id="su-address" className="form-input" value={reg.address} onChange={setRegField('address')} />
                      </div>
                    </div>
                    <div>
                      <label className="form-label" htmlFor="su-password">Administrator password</label>
                      <div className="relative">
                        <input id="su-password" className="form-input pr-16" type={showRegPw ? 'text' : 'password'} autoComplete="new-password" value={reg.password} onChange={setRegField('password')} aria-invalid={!!regErrors.password} required />
                        <button type="button" onClick={() => setShowRegPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--primary)]">{showRegPw ? 'Hide' : 'Show'}</button>
                      </div>
                      {regErr('password')}
                    </div>
                    <div>
                      <label className="form-label" htmlFor="su-confirm">Confirm password</label>
                      <input id="su-confirm" className="form-input" type={showRegPw ? 'text' : 'password'} autoComplete="new-password" value={reg.confirm} onChange={setRegField('confirm')} aria-invalid={!!regErrors.confirm} required />
                      {regErr('confirm')}
                    </div>
                    <div className="rounded-xl bg-[var(--muted)] p-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                      This creates the institution administrator account (minimum 8 characters). Your institution will be able to sign in after System Administrator approval.
                    </div>
                    <button type="submit" disabled={regFb.submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">
                      {regFb.submitting ? 'Creating your account...' : 'Create account'}
                    </button>
                    <p className="text-sm text-[var(--text-secondary)] text-center">Already have an account? <button type="button" onClick={() => { setTab('staff'); switchMode('signin') }} className="text-[var(--primary)] font-medium hover:underline">Sign in</button></p>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-4">
                      <p className="text-sm font-semibold text-[var(--text-main)]">Client access is issued by your legal institution</p>
                      <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                        Client accounts are not self-registered. Your legal institution creates your account and provides your CRN (Client Reference Number). Once you have your CRN, you can sign in securely using a one-time code.
                      </p>
                    </div>
                    <div>
                      <label className="form-label" htmlFor="su-client-crn">Your CRN (if already issued)</label>
                      <input id="su-client-crn" className="form-input" value={crn} onChange={e => setCrn(e.target.value)} placeholder="Enter your CRN" />
                      <p className="text-xs text-[var(--text-secondary)] mt-2">Have a CRN? Continue to sign in to request your secure code.</p>
                    </div>
                    <button type="button" onClick={() => { setTab('client'); switchMode('signin'); setOtpSent(false); fb.reset() }} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white shadow-sm transition">
                      Continue to client sign in
                    </button>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">If you don&apos;t have a CRN, contact your legal institution to be registered.</p>
                    <p className="text-sm text-[var(--text-secondary)] text-center pt-1">Already have an account? <button type="button" onClick={() => { setTab('client'); switchMode('signin') }} className="text-[var(--primary)] font-medium hover:underline">Sign in</button></p>
                  </div>
                )}
              </>
            )}
          </div>
          <p className="mt-6 text-xs text-[var(--text-secondary)] text-center">Protected by role-based access, audit logging and tenant isolation.</p>
        </div>
      </div>
    </div>
  )
}

function Register() {
  const [form, setForm] = useState({ name: '', crn: '', email: '', phone: '', address: '', password: '', confirm: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [showPw, setShowPw] = useState(false)
  const fb = useFeedback('Creating your account...')

  const validate = () => {
    const errs: Record<string, string> = {}
    if (!form.name.trim()) errs.name = 'Institution name is required.'
    if (!form.crn.trim()) errs.crn = 'Institution CRN / registration number is required.'
    if (!form.email.trim()) errs.email = 'Official email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Enter a valid email address.'
    if (form.password.length < 8) errs.password = 'Password must be at least 8 characters.'
    if (form.confirm !== form.password) errs.confirm = 'Passwords do not match.'
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    if (!fb.start('Creating your account...')) return
    try {
      const { confirm: _confirm, ...payload } = form
      await api.post('/institutions/register', { ...payload, admin_password: form.password })
      // Backend confirmed creation -> account is submitted, pending verification.
      fb.success('Registration received', 'Your institution registration has been created and is awaiting System Administrator approval. You will be able to sign in after approval.')
      setForm({ name: '', crn: '', email: '', phone: '', address: '', password: '', confirm: '' })
      setFieldErrors({})
    } catch (err: any) {
      fb.error(friendlyError(err, 'We could not create the account. Please review your details and try again.'), 'Registration failed')
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [k]: e.target.value })
    if (fieldErrors[k]) setFieldErrors({ ...fieldErrors, [k]: '' })
  }
  const err = (k: string) => fieldErrors[k] ? <p className="text-xs text-red-600 mt-1.5" role="alert">{fieldErrors[k]}</p> : null

  return (
    <div className="min-h-screen app-bg">
      <TopNav />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[var(--primary)] mb-3">Legal Official registration</p>
        <h1 className="text-3xl font-bold text-[var(--text-main)]">Create your institution account</h1>
        <p className="text-[var(--text-secondary)] mt-2 mb-6">Register your legal institution. Operational access is enabled after System Administrator approval.</p>
        <div className="mb-5">{fb.NoticeBox}</div>
        <form onSubmit={submit} noValidate className="surface-card p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="form-label" htmlFor="reg-name">Institution name</label>
            <input id="reg-name" className="form-input" value={form.name} onChange={set('name')} aria-invalid={!!fieldErrors.name} required />
            {err('name')}
          </div>
          <div>
            <label className="form-label" htmlFor="reg-crn">Institution CRN / Registration No.</label>
            <input id="reg-crn" className="form-input" value={form.crn} onChange={set('crn')} aria-invalid={!!fieldErrors.crn} required />
            {err('crn')}
          </div>
          <div>
            <label className="form-label" htmlFor="reg-email">Official email</label>
            <input id="reg-email" className="form-input" type="email" autoComplete="email" value={form.email} onChange={set('email')} aria-invalid={!!fieldErrors.email} required />
            {err('email')}
          </div>
          <div>
            <label className="form-label" htmlFor="reg-phone">Phone</label>
            <input id="reg-phone" className="form-input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
          </div>
          <div>
            <label className="form-label" htmlFor="reg-address">Address</label>
            <input id="reg-address" className="form-input" value={form.address} onChange={set('address')} />
          </div>
          <div>
            <label className="form-label" htmlFor="reg-password">Administrator password</label>
            <div className="relative">
              <input id="reg-password" className="form-input pr-16" type={showPw ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} aria-invalid={!!fieldErrors.password} required />
              <button type="button" onClick={() => setShowPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--primary)]">{showPw ? 'Hide' : 'Show'}</button>
            </div>
            {err('password')}
          </div>
          <div>
            <label className="form-label" htmlFor="reg-confirm">Confirm password</label>
            <input id="reg-confirm" className="form-input pr-16" type={showPw ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} aria-invalid={!!fieldErrors.confirm} required />
            {err('confirm')}
          </div>
          <div className="md:col-span-2 rounded-xl bg-[var(--muted)] p-4 text-sm text-[var(--text-secondary)] leading-relaxed">
            The password above becomes the institution administrator's sign-in password (minimum 8 characters). Required verification documents: Business Licence, NIN identification, Certificate of Incorporation/Registration. The System Administrator reviews and approves institutions before operational use.
          </div>
          <div className="md:col-span-2 flex flex-col sm:flex-row gap-3 sm:items-center">
            <button type="submit" disabled={fb.submitting} className="rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">
              {fb.submitting ? 'Creating your account...' : 'Create account'}
            </button>
            <Link to="/login" className="px-5 py-3 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)] text-center">Back to sign in</Link>
          </div>
        </form>
      </div>
    </div>
  )
}

function ForgotPassword() {
  const [destination, setDestination] = useState('')
  const [fieldError, setFieldError] = useState('')
  const fb = useFeedback('Sending...')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!destination.trim()) { setFieldError('Enter your registered email address or phone number.'); return }
    setFieldError('')
    if (!fb.start('Sending secure code...')) return
    try {
      const r = await api.post<any>('/auth/otp/request', { destination, purpose: 'recovery' })
      fb.success('Recovery code sent', r.dev_code
        ? `If an account exists, a recovery code has been sent. Development code: ${r.dev_code}. Contact support to complete password reset.`
        : 'If an account exists, a recovery code has been sent. Contact support if you need assistance.')
    } catch (err: any) {
      fb.error(friendlyError(err, 'We could not send a recovery code. Please try again.'), 'Request failed')
    }
  }

  return (
    <div className="min-h-screen app-bg">
      <TopNav />
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[var(--primary)] mb-3">Account recovery</p>
        <h1 className="text-3xl font-bold text-[var(--text-main)]">Password recovery</h1>
        <p className="text-[var(--text-secondary)] mt-2 mb-6">Request a recovery code for your account.</p>
        <div className="mb-5">{fb.NoticeBox}</div>
        <form onSubmit={submit} noValidate className="surface-card p-6 space-y-4">
          <div>
            <label className="form-label" htmlFor="recovery-destination">Email or phone</label>
            <input id="recovery-destination" className="form-input" value={destination} onChange={e => { setDestination(e.target.value); setFieldError('') }} aria-invalid={!!fieldError} required />
            {fieldError && <p className="text-xs text-red-600 mt-1.5" role="alert">{fieldError}</p>}
          </div>
          <button type="submit" disabled={fb.submitting} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">
            {fb.submitting ? 'Sending secure code...' : 'Send recovery code'}
          </button>
          <Link to="/login" className="block text-sm text-[var(--primary)] hover:underline text-center">Back to sign in</Link>
        </form>
      </div>
    </div>
  )
}

function UserPlatformInner() {
  const { me, setMe, loading, logout } = useMe()
  if (loading) return <div className="min-h-screen flex items-center justify-center app-bg text-[var(--text-secondary)]">Loading...</div>
  return (
    <Routes>
      <Route path="/" element={me ? <Navigate to={isClient(me) ? '/client' : isStaff(me) ? '/legal-official' : '/'} replace /> : <Landing />} />
      <Route path="/login" element={me ? <Navigate to={isClient(me) ? '/client' : '/legal-official'} replace /> : <Login onSuccess={(m) => setMe(m)} initialMode="signin" />} />
      <Route path="/register" element={me ? <Navigate to={isClient(me) ? '/client' : '/legal-official'} replace /> : <Login onSuccess={(m) => setMe(m)} initialMode="signup" />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/legal-official/*" element={me && isStaff(me) ? <LegalWorkspace me={me} onLogout={logout} /> : <Navigate to="/login" replace />} />
      <Route path="/client/*" element={me && isClient(me) ? <ClientWorkspace me={me} onLogout={logout} /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export function UserPlatformAppRoutes() {
  return <UserPlatformInner />
}

export function UserPlatformApp({ basename = '/' }: { basename?: string }) {
  return (
    <ThemeProvider>
      <BrowserRouter basename={basename}>
        <UserPlatformInner />
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default function App() {
  return <UserPlatformApp />
}
