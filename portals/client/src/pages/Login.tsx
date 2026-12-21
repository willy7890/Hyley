import { useState } from 'react'
import { Scale, ShieldCheck, ArrowRight, KeyRound, BadgeCheck, Clock } from 'lucide-react'
import { api, tokenStore } from '@shared/api/client'
import { useFeedback, friendlyError } from '@shared/lib/feedback'
import { Button, Input } from '../components/ui'

export default function LoginPage({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [crn, setCrn] = useState('')
  const [otp, setOtp] = useState('')
  const [pin, setPin] = useState('')
  const [step, setStep] = useState<'request' | 'verify'>('request')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const fb = useFeedback('Working...')

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!crn.trim()) { setFieldErrors({ crn: 'Client CRN is required.' }); return }
    setFieldErrors({})
    if (!fb.start('Sending secure code...')) return
    try {
      const res = await api.post<any>('/auth/otp/request', { destination: crn, purpose: 'login' })
      fb.success('Code sent', res.dev_code
        ? `A one-time code has been sent to your registered contact. Development code: ${res.dev_code}`
        : 'A one-time code has been sent to your registered contact.')
      setStep('verify')
    } catch (err: any) {
      fb.error(friendlyError(err, 'We could not send a code. Please check your CRN and try again.'), 'Request failed')
    }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!crn.trim()) errs.crn = 'Client CRN is required.'
    if (!otp.trim()) errs.otp = 'One-time code is required.'
    else if (!/^\d{6}$/.test(otp.trim())) errs.otp = 'Enter the 6-digit code.'
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return
    if (!fb.start('Verifying your code...')) return
    try {
      const data = await api.post<any>('/auth/client/login', { crn, otp, pin: pin || undefined, platform: 'client_web' })
      tokenStore.set(data.access_token, data.refresh_token)
      fb.success('Login successful!', 'Welcome back. Redirecting you to your workspace...')
      await new Promise(r => setTimeout(r, 1000))
      await onSuccess()
    } catch (err: any) {
      fb.error(friendlyError(err, 'Invalid or expired code. Please try again.'), 'Verification failed')
    }
  }

  const err = (k: string) => fieldErrors[k] ? <p className="text-xs text-red-600 mt-1.5" role="alert">{fieldErrors[k]}</p> : null

  return (
    <div className="min-h-screen bg-[var(--background)] grid lg:grid-cols-2">
      <section className="hidden lg:flex relative overflow-hidden border-r border-[var(--border)] bg-[linear-gradient(160deg,var(--card)_0%,var(--background)_55%,var(--muted)_100%)] p-12 xl:p-16 flex-col justify-between">
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full border border-[var(--border)]" />
        <div className="absolute top-24 right-10 w-40 h-40 rounded-full border border-[var(--border)]" />
        <div className="relative flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center shadow-sm"><Scale size={22} /></div>
          <div>
            <div className="text-xl font-bold tracking-tight text-[var(--text-main)]">Hyley</div>
            <div className="text-xs tracking-[0.18em] uppercase text-[var(--text-secondary)]">Client Portal</div>
          </div>
        </div>

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/80 px-4 py-1.5 text-xs font-semibold text-[var(--primary)] mb-6">
            <ShieldCheck size={14} /> Secure client access
          </p>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight text-[var(--text-main)]">
            Follow your legal matters with clarity and confidence.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-[var(--text-secondary)] max-w-lg">
            Access case updates, invoices, meetings, documents, and messages from your legal institution in one secure workspace.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-5 max-w-lg">
            {[{icon:<BadgeCheck size={16}/>,t:'Secure',d:'Protected access'},{icon:<Clock size={16}/>,t:'Transparent',d:'Real-time updates'},{icon:<ShieldCheck size={16}/>,t:'Confidential',d:'Private records'}].map(i=>(
              <div key={i.t} className="rounded-xl border border-[var(--border)] bg-[var(--card)]/70 p-4">
                <div className="w-8 h-8 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center mb-3">{i.icon}</div>
                <div className="text-sm font-semibold text-[var(--text-main)]">{i.t}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">{i.d}</div>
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
            <div><div className="font-semibold">Hyley</div><div className="text-xs text-[var(--text-secondary)]">Client Portal</div></div>
          </div>

          <div className="mb-6">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[var(--primary)] mb-3">Client sign in</p>
            <h2 className="text-3xl font-bold tracking-tight text-[var(--text-main)]">Welcome back</h2>
            <p className="text-[var(--text-secondary)] mt-2 leading-relaxed">Sign in with your CRN and one-time code to access your case workspace.</p>
          </div>

          <div className="mb-5">{fb.NoticeBox}</div>

          <div className="surface-card p-6 sm:p-7">
            {step === 'request' ? (
              <form onSubmit={requestOtp} noValidate className="space-y-5">
                <div>
                  <label className="form-label" htmlFor="crn">Client CRN</label>
                  <Input id="crn" value={crn} onChange={e => { setCrn(e.target.value); if (fieldErrors.crn) setFieldErrors({}) }} placeholder="Enter your CRN" aria-invalid={!!fieldErrors.crn} required />
                  {err('crn')}
                  <p className="text-xs text-[var(--text-secondary)] mt-2">Use the case/client reference number provided by your institution.</p>
                </div>
                <Button type="submit" disabled={fb.submitting} className="w-full justify-center">
                  {fb.submitting ? 'Sending secure code...' : 'Send secure code'} <ArrowRight size={16} />
                </Button>
              </form>
            ) : (
              <form onSubmit={verify} noValidate className="space-y-5">
                <div>
                  <label className="form-label" htmlFor="crn-verify">Client CRN</label>
                  <Input id="crn-verify" value={crn} onChange={e => setCrn(e.target.value)} aria-invalid={!!fieldErrors.crn} required />
                  {err('crn')}
                </div>
                <div>
                  <label className="form-label" htmlFor="otp">One-time code (OTP)</label>
                  <Input id="otp" inputMode="numeric" maxLength={6} value={otp} onChange={e => { setOtp(e.target.value.replace(/\D/g, '')); if (fieldErrors.otp) setFieldErrors({ ...fieldErrors, otp: '' }) }} placeholder="Enter 6-digit code" aria-invalid={!!fieldErrors.otp} required />
                  {err('otp')}
                </div>
                <div>
                  <label className="form-label" htmlFor="pin">PIN <span className="text-[var(--text-secondary)] font-normal">(optional)</span></label>
                  <Input id="pin" type="password" autoComplete="off" value={pin} onChange={e => setPin(e.target.value)} placeholder="Enter PIN if set" />
                </div>
                <Button type="submit" disabled={fb.submitting} className="w-full justify-center">
                  <KeyRound size={16} /> {fb.submitting ? 'Verifying...' : 'Verify and sign in'}
                </Button>
                <button type="button" className="text-sm text-[var(--primary)] hover:underline font-medium" onClick={() => { setStep('request'); setOtp(''); fb.reset(); setFieldErrors({}) }}>
                  Use a different CRN / resend code
                </button>
              </form>
            )}
          </div>

          <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-4">
            <p className="text-sm font-semibold text-[var(--text-main)]">New client?</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">Client accounts are created by your legal institution. Contact your institution to be registered and receive your CRN for secure access.</p>
            <p className="text-xs text-[var(--text-secondary)] mt-3 leading-relaxed">Representing an institution? <a className="text-[var(--primary)] font-semibold hover:underline" href="/user-platform/register">Register your institution</a></p>
          </div>

          <p className="text-xs text-[var(--text-secondary)] mt-6 leading-relaxed">
            Protected access. Your information is handled confidentially and actions may be logged for security.
          </p>
        </div>
      </section>
    </div>
  )
}
