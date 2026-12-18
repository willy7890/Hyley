import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Scale, ArrowRight, ShieldCheck, Users, Briefcase, Clock, FileText, MessageSquare, CheckCircle2, Moon, Sun, Building2, UserCircle2 } from 'lucide-react'
import { ThemeProvider, useTheme } from '@shared/lib/theme'
import { api, tokenStore } from '@shared/api/client'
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
          <div><div className="font-semibold text-[var(--text-main)] leading-tight">Law Suit</div><div className="text-xs text-[var(--text-secondary)]">SIBARY Innovation &amp; Technology</div></div>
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
              <Scale size={13} /> Online Law Maker Office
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
        © {new Date().getFullYear()} SIBARY Innovation &amp; Technology Company Ltd. All rights reserved.
      </footer>
    </div>
  )
}

function Login({ onSuccess }: { onSuccess: (me: Me) => void }) {
  const [tab, setTab] = useState<'staff' | 'client'>('staff')
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [crn, setCrn] = useState(''); const [otp, setOtp] = useState(''); const [pin, setPin] = useState(''); const [otpSent, setOtpSent] = useState(false)
  const [error, setError] = useState(''); const [msg, setMsg] = useState(''); const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const finish = async () => {
    const me = await api.get<Me>('/auth/me')
    if (isAdminOnly(me)) { tokenStore.clear(); setError('This is the User Platform. System Administrators must sign in through the Admin Platform.'); return false }
    onSuccess(me)
    navigate(isClient(me) ? '/user/client' : '/user/legal-official')
    return true
  }

  const staffLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('')
    try {
      const data = await api.post<any>('/auth/login', { email, password, platform: 'legal_web' })
      tokenStore.set(data.access_token, data.refresh_token)
      await finish()
    } catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }
  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError(''); setMsg('')
    try { const r = await api.post<any>('/auth/otp/request', { destination: crn, purpose: 'login' }); setMsg(r.dev_code ? `OTP sent. Development code: ${r.dev_code}` : 'OTP sent to your registered contact.'); setOtpSent(true) }
    catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }
  const clientLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('')
    try {
      const data = await api.post<any>('/auth/client/login', { crn, otp, pin: pin || undefined, platform: 'client_web' })
      tokenStore.set(data.access_token, data.refresh_token)
      await finish()
    } catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }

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
            <div><div className="font-bold text-xl tracking-tight text-[var(--text-main)]">Law Suit</div><div className="text-xs text-[var(--text-secondary)] tracking-[0.18em] uppercase">Digital Justice Platform</div></div>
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
          <span>SIBARY Innovation &amp; Technology Company Ltd.</span>
          <span className="hidden xl:inline">Online Law Maker Office</span>
        </div>
      </div>

      {/* Form side */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <Link to="/" className="lg:hidden flex items-center gap-3 mb-8"><div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white"><Scale size={20} /></div><span className="font-semibold text-lg">Law Suit</span></Link>
          <div className="surface-card p-7 sm:p-8">
          <div className="mb-7">
            <p className="text-[var(--primary)] font-semibold text-xs tracking-[0.2em] uppercase mb-2">Welcome back</p>
            <h2 className="text-3xl font-bold text-[var(--text-main)] tracking-tight">Sign in</h2>
            <p className="text-[var(--text-secondary)] mt-2">Access your Legal or Client workspace.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[var(--muted)] border border-[var(--border)] mb-6">
            <button onClick={() => setTab('staff')} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${tab==='staff'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Legal Official</button>
            <button onClick={() => setTab('client')} className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition ${tab==='client'?'bg-[var(--card)] shadow-sm text-[var(--text-main)] border border-[var(--border)]':'text-[var(--text-secondary)] hover:text-[var(--text-main)]'}`}>Client (CRN)</button>
          </div>
          {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
          {msg && <div className="mb-4 rounded-xl border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{msg}</div>}
          {tab === 'staff' ? (
            <form onSubmit={staffLogin} className="space-y-5">
              <div><label className="form-label">Email address</label><input className="form-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@institution.co.tz" required /></div>
              <div><label className="form-label">Password</label><input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required /></div>
              <button disabled={loading} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{loading ? 'Signing in...' : 'Sign in securely'}</button>
              <div className="flex justify-between text-sm pt-1"><Link to="/forgot-password" className="text-[var(--primary)] font-medium hover:underline">Forgot password?</Link><Link to="/register" className="text-[var(--primary)] font-medium hover:underline">Register institution</Link></div>
            </form>
          ) : (
            !otpSent ? (
              <form onSubmit={requestOtp} className="space-y-5">
                <div><label className="form-label">Client CRN</label><input className="form-input" value={crn} onChange={e => setCrn(e.target.value)} placeholder="CRN provided by your institution" required /></div>
                <p className="text-xs text-[var(--text-secondary)] -mt-2">We will send a one-time code to your registered contact.</p>
                <button disabled={loading} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{loading ? 'Sending OTP...' : 'Send secure code'}</button>
              </form>
            ) : (
              <form onSubmit={clientLogin} className="space-y-5">
                <div><label className="form-label">CRN</label><input className="form-input" value={crn} onChange={e => setCrn(e.target.value)} required /></div>
                <div><label className="form-label">OTP code</label><input className="form-input" value={otp} onChange={e => setOtp(e.target.value)} placeholder="Enter the 6-digit code" required /></div>
                <div><label className="form-label">PIN (optional)</label><input className="form-input" type="password" value={pin} onChange={e => setPin(e.target.value)} placeholder="Your PIN if set" /></div>
                <button disabled={loading} className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-sm transition">{loading ? 'Verifying...' : 'Verify & sign in'}</button>
                <button type="button" onClick={() => setOtpSent(false)} className="text-sm text-[var(--primary)] font-medium hover:underline">Use a different CRN</button>
              </form>
            )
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
  const [error, setError] = useState(''); const [ok, setOk] = useState(''); const [loading, setLoading] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setOk('')
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return }
    setLoading(true)
    try {
      const { confirm: _confirm, ...payload } = form
      await api.post('/institutions/register', { ...payload, admin_password: form.password })
      setOk(`Registration submitted. Your institution is pending verification. After approval, sign in with ${form.email} and the password you just set.`)
      setForm({ name: '', crn: '', email: '', phone: '', address: '', password: '', confirm: '' })
    } catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }
  return (
    <div className="min-h-screen app-bg">
      <TopNav />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="text-3xl font-bold text-[var(--text-main)]">Register as a Legal Official</h1>
        <p className="text-[var(--text-secondary)] mt-2 mb-8">Register your institution. Operational access is enabled after System Administrator approval.</p>
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
        {ok && <div className="mb-4 rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{ok}</div>}
        <form onSubmit={submit} className="surface-card p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2"><label className="form-label">Institution name</label><input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="form-label">Institution CRN / Registration No.</label><input className="form-input" value={form.crn} onChange={e => setForm({ ...form, crn: e.target.value })} required /></div>
          <div><label className="form-label">Official email</label><input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /></div>
          <div><label className="form-label">Phone</label><input className="form-input" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="md:col-span-2"><label className="form-label">Address</label><input className="form-input" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
          <div><label className="form-label">Administrator password</label><input className="form-input" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} minLength={8} required /></div>
          <div><label className="form-label">Confirm password</label><input className="form-input" type="password" value={form.confirm} onChange={e => setForm({ ...form, confirm: e.target.value })} minLength={8} required /></div>
          <div className="md:col-span-2 rounded-lg bg-[var(--muted)] p-4 text-sm text-[var(--text-secondary)]">
            The password above becomes the institution administrator's sign-in password (minimum 8 characters). Required verification documents: Business Licence, NIN identification, Certificate of Incorporation/Registration. The System Administrator reviews and approves institutions before operational use.
          </div>
          <div className="md:col-span-2 flex gap-3"><button disabled={loading} className="rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? 'Submitting...' : 'Submit registration'}</button><Link to="/login" className="px-5 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)]">Back to sign in</Link></div>
        </form>
      </div>
    </div>
  )
}

function ForgotPassword() {
  const [destination, setDestination] = useState(''); const [msg, setMsg] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError(''); setMsg('')
    try { const r = await api.post<any>('/auth/otp/request', { destination, purpose: 'recovery' }); setMsg(r.dev_code ? `Recovery OTP generated (dev): ${r.dev_code}. Contact support/admin to complete password reset.` : 'If the account exists, a recovery code has been sent. Contact support if you need assistance.') }
    catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }
  return (
    <div className="min-h-screen app-bg">
      <TopNav />
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <h1 className="text-3xl font-bold text-[var(--text-main)]">Password recovery</h1>
        <p className="text-[var(--text-secondary)] mt-2 mb-8">Request a recovery OTP for your account.</p>
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
        {msg && <div className="mb-4 rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{msg}</div>}
        <form onSubmit={submit} className="surface-card p-6 space-y-4">
          <div><label className="form-label">Email or phone</label><input className="form-input" value={destination} onChange={e => setDestination(e.target.value)} required /></div>
          <button disabled={loading} className="w-full rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? 'Sending...' : 'Send recovery code'}</button>
          <Link to="/login" className="block text-sm text-[var(--primary)] hover:underline">Back to sign in</Link>
        </form>
      </div>
    </div>
  )
}

export default function App() {
  const { me, setMe, loading, logout } = useMe()
  if (loading) return <div className="min-h-screen flex items-center justify-center app-bg text-[var(--text-secondary)]">Loading...</div>
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={me ? <Navigate to={isClient(me) ? '/user/client' : isStaff(me) ? '/user/legal-official' : '/'} replace /> : <Landing />} />
          <Route path="/login" element={me ? <Navigate to={isClient(me) ? '/user/client' : '/user/legal-official'} replace /> : <Login onSuccess={(m) => setMe(m)} />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/user/legal-official/*" element={me && isStaff(me) ? <LegalWorkspace me={me} onLogout={logout} /> : <Navigate to="/login" replace />} />
          <Route path="/user/client/*" element={me && isClient(me) ? <ClientWorkspace me={me} onLogout={logout} /> : <Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  )
}
