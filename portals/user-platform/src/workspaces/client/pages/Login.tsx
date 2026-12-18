import { useState } from 'react'
import { Scale, ShieldCheck, KeyRound } from 'lucide-react'
import { api, tokenStore } from '@shared/api/client'
import { Button, Input } from '../components/ui'

export default function LoginPage({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [crn, setCrn] = useState('')
  const [otp, setOtp] = useState('')
  const [pin, setPin] = useState('')
  const [step, setStep] = useState<'request' | 'verify'>('request')
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError(''); setMsg('')
    try {
      const res = await api.post<any>('/auth/otp/request', { destination: crn, purpose: 'login' })
      setMsg(res.dev_code ? `OTP sent. Development code: ${res.dev_code}` : 'OTP sent. Check your registered contact.')
      setStep('verify')
    } catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('')
    try {
      const data = await api.post<any>('/auth/client/login', { crn, otp, pin: pin || undefined, platform: 'client_web' })
      tokenStore.set(data.access_token, data.refresh_token)
      await onSuccess()
    } catch (err: any) { setError(err.message) } finally { setLoading(false) }
  }

  return (
    <div className="min-h-screen bg-[var(--background)] flex">
      <div className="hidden lg:flex lg:w-1/2 bg-[var(--sidebar-bg)] text-white p-12 flex-col justify-between">
        <div className="flex items-center gap-3"><div className="w-11 h-11 rounded-xl bg-[var(--primary)] flex items-center justify-center"><Scale size={22} /></div><div><div className="font-semibold text-lg">Law Suit</div><div className="text-sm text-white/60">Client Portal</div></div></div>
        <div>
          <p className="text-[var(--accent-foreground)] font-semibold text-sm tracking-wide uppercase mb-3">For ordinary clients</p>
          <h1 className="text-4xl font-bold leading-tight mb-4">Follow your case clearly and securely.</h1>
          <p className="text-white/70 text-lg max-w-lg">See published updates, invoices, meetings, and messages from your legal institution — on web or Android.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-white/60"><ShieldCheck size={16} className="text-[var(--accent-foreground)]" /> CRN + OTP access. Your confidential information stays protected.</div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8"><div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white"><Scale size={20} /></div><span className="font-semibold text-lg">Law Suit</span></div>
          <h2 className="text-2xl font-bold text-[var(--text-main)]">Sign in with your CRN</h2>
          <p className="text-[var(--text-secondary)] mt-2 mb-8">Use the Case/Client Reference Number provided by your institution.</p>
          {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
          {msg && <div className="mb-4 rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">{msg}</div>}
          {step === 'request' ? (
            <form onSubmit={requestOtp} className="space-y-5">
              <div><label className="form-label">Client CRN</label><Input value={crn} onChange={e => setCrn(e.target.value)} placeholder="e.g. CLI-XXXX-00001" required /></div>
              <Button type="submit" disabled={loading} className="w-full justify-center">{loading ? 'Sending OTP...' : 'Send OTP'}</Button>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-5">
              <div><label className="form-label">Client CRN</label><Input value={crn} onChange={e => setCrn(e.target.value)} required /></div>
              <div><label className="form-label">OTP code</label><Input value={otp} onChange={e => setOtp(e.target.value)} placeholder="6-digit code" required /></div>
              <div><label className="form-label">PIN (optional)</label><Input type="password" value={pin} onChange={e => setPin(e.target.value)} placeholder="If you set a PIN" /></div>
              <Button type="submit" disabled={loading} className="w-full justify-center"><KeyRound size={16} />{loading ? 'Verifying...' : 'Verify & sign in'}</Button>
              <button type="button" className="text-sm text-[var(--primary)] hover:underline" onClick={() => setStep('request')}>Request a new OTP</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
