import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import { api, tokenStore } from '@shared/api/client'
import { friendlyError } from '@shared/lib/feedback'
import { PublicLayout } from './layout'
import { friendlyAuthError, workspaceFor, type Me } from './auth'
import { GoogleMark, NightField } from './night'

type LoginResponse = {
  access_token?: string
  refresh_token?: string
  token_type?: string
  mfa_required?: boolean
  enrollment_required?: boolean
  destination_hint?: string
  delivery_channel?: string
  dev_code?: string | null
}

type ClientOtpResponse = { sent: boolean; destination_hint: string; delivery_channel?: string; dev_code?: string | null }

export function LoginPage() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [googleNotice, setGoogleNotice] = useState(false)

  // MFA
  const [mfaRequired, setMfaRequired] = useState(false)
  const [otp, setOtp] = useState('')
  const [destinationHint, setDestinationHint] = useState<string | null>(null)
  const [devCode, setDevCode] = useState<string | null>(null)

  // Client CRN
  const [crnOpen, setCrnOpen] = useState(false)
  const [crn, setCrn] = useState('')
  const [crnOtp, setCrnOtp] = useState('')
  const [crnPin, setCrnPin] = useState('')
  const [crnStep, setCrnStep] = useState<'request' | 'verify'>('request')
  const [crnLoading, setCrnLoading] = useState(false)
  const [crnError, setCrnError] = useState<string | null>(null)
  const [crnHint, setCrnHint] = useState<string | null>(null)
  const [crnDevCode, setCrnDevCode] = useState<string | null>(null)

  const routeAfterAuth = async () => {
    const me = await api.get<Me>('/auth/me')
    setSuccess('Welcome back to Hyley. Login successful.')
    const dest = workspaceFor(me)
    window.setTimeout(() => {
      if (dest === 'client') { nav('/client', { replace: true }); return }
      // Everyone else enters the shared legal workspace; the authorized
      // administrator also sees the System Administration entry there.
      nav('/legal-official', { replace: true })
    }, 700)
  }

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError(null)
    setSuccess(null)
    setGoogleNotice(false)
    setLoading(true)
    try {
      const res = await api.post<LoginResponse>('/auth/login', { email: email.trim(), password, platform: 'legal_web' })
      if (res.mfa_required) {
        setMfaRequired(true)
        setDestinationHint(res.destination_hint || null)
        setDevCode(res.dev_code || null)
        setLoading(false)
        return
      }
      if (res.access_token) {
        tokenStore.set(res.access_token, res.refresh_token)
        await routeAfterAuth()
        return
      }
      setError('Sign-in could not be completed. Please try again.')
    } catch (err: any) {
      setError(friendlyAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleMfaVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError(null)
    setLoading(true)
    try {
      const res = await api.post<LoginResponse>('/auth/login/mfa', {
        email: email.trim(),
        password,
        otp: otp.trim(),
        platform: 'legal_web',
      })
      if (res.access_token) {
        tokenStore.set(res.access_token, res.refresh_token)
        await routeAfterAuth()
        return
      }
      setError('Verification could not be completed. Please try again.')
    } catch (err: any) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleCrnRequest = async (e: FormEvent) => {
    e.preventDefault()
    if (crnLoading) return
    setCrnError(null)
    setCrnLoading(true)
    try {
      const res = await api.post<ClientOtpResponse>('/auth/client/otp/request', { destination: crn.trim(), purpose: 'login' })
      setCrnHint(res.destination_hint || 'your registered contact')
      setCrnDevCode(res.dev_code || null)
      setCrnStep('verify')
    } catch (err: any) {
      setCrnError(friendlyError(err))
    } finally {
      setCrnLoading(false)
    }
  }

  const handleCrnLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (crnLoading) return
    setCrnError(null)
    setCrnLoading(true)
    try {
      const body: any = { crn: crn.trim(), otp: crnOtp.trim(), platform: 'client_web' }
      if (crnPin.trim()) body.pin = crnPin.trim()
      const res = await api.post<LoginResponse>('/auth/client/login', body)
      if (res.access_token) {
        tokenStore.set(res.access_token, res.refresh_token)
        await routeAfterAuth()
        return
      }
      setCrnError('Sign-in could not be completed. Please try again.')
    } catch (err: any) {
      setCrnError(friendlyError(err))
    } finally {
      setCrnLoading(false)
    }
  }

  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner">
          <h1 className="hy-nt-auth-title">Welcome back</h1>
          <p className="hy-nt-auth-sub">Log in to your Hyley account.</p>

          {success && <div className="hy-nt-notice hy-nt-notice--success" role="status">{success}</div>}
          {error && <div className="hy-nt-notice hy-nt-notice--error" role="alert">{error}</div>}

          {!mfaRequired ? (
            <form className="hy-nt-form" onSubmit={handlePasswordLogin}>
              <div className="hy-nt-field">
                <label className="hy-nt-label" htmlFor="login-email">Email address</label>
                <div className="hy-nt-input-wrap">
                  <Mail size={15} className="hy-nt-input-icon" aria-hidden="true" />
                  <input
                    className="hy-nt-input"
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>
              <div className="hy-nt-field">
                <div className="hy-nt-label-row">
                  <label className="hy-nt-label" htmlFor="login-password">Password</label>
                  <Link className="hy-nt-forgot" to="/forgot-password">Forgot password?</Link>
                </div>
                <div className="hy-nt-input-wrap">
                  <Lock size={15} className="hy-nt-input-icon" aria-hidden="true" />
                  <input
                    className="hy-nt-input hy-nt-input--pw"
                    id="login-password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="hy-nt-input-toggle"
                    onClick={() => setShowPw(v => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <button className="hy-nt-btn-primary" type="submit" disabled={loading || !!success}>
                {loading ? 'Signing in…' : 'Log in'}
              </button>
            </form>
          ) : (
            <form className="hy-nt-form" onSubmit={handleMfaVerify}>
              <div className="hy-nt-notice hy-nt-notice--info" role="status">
                <div className="hy-nt-notice-title">Verification required</div>
                <div>We sent a verification code to {destinationHint || 'your registered contact'}.</div>
                {devCode ? <div className="hy-nt-dev">Dev code: <strong>{devCode}</strong></div> : null}
              </div>
              <div className="hy-nt-field">
                <label className="hy-nt-label" htmlFor="login-otp">Verification code</label>
                <div className="hy-nt-input-wrap">
                  <KeyRound size={15} className="hy-nt-input-icon" aria-hidden="true" />
                  <input
                    className="hy-nt-input"
                    id="login-otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit code"
                    required
                  />
                </div>
              </div>
              <button className="hy-nt-btn-primary" type="submit" disabled={loading || !!success}>
                {loading ? 'Verifying…' : 'Verify and sign in'}
              </button>
              <button
                type="button"
                className="hy-nt-text-btn"
                onClick={() => { setMfaRequired(false); setOtp(''); setError(null) }}
              >
                Back to sign in
              </button>
            </form>
          )}

          <div className="hy-nt-divider"><span>or continue with</span></div>

          <button type="button" className="hy-nt-google" onClick={() => setGoogleNotice(true)}>
            <GoogleMark /> Continue with Google
          </button>
          {googleNotice && (
            <p className="hy-nt-hint">Google sign-in isn&apos;t available yet. Use your Hyley email and password.</p>
          )}

          <p className="hy-nt-signup">
            Don&apos;t have an account? <Link to="/register">Sign up free</Link>
          </p>

          <div className="hy-nt-crn">
            <button
              type="button"
              className="hy-nt-text-btn"
              onClick={() => { setCrnOpen(v => !v); setCrnError(null) }}
            >
              <KeyRound size={14} aria-hidden="true" />
              {crnOpen ? 'Hide client CRN access' : 'Client access with CRN'}
            </button>

            {crnOpen && (
              <div className="hy-nt-crn-body">
                <p className="hy-nt-hint">
                  Clients provisioned by an institution can sign in using their CRN and a one-time code.
                </p>
                {crnError && <div className="hy-nt-notice hy-nt-notice--error" role="alert">{crnError}</div>}
                {crnStep === 'request' ? (
                  <form className="hy-nt-form" onSubmit={handleCrnRequest}>
                    <div className="hy-nt-field">
                      <label className="hy-nt-label" htmlFor="crn">Client reference number (CRN)</label>
                      <div className="hy-nt-input-wrap">
                        <KeyRound size={15} className="hy-nt-input-icon" aria-hidden="true" />
                        <input className="hy-nt-input" id="crn" value={crn} onChange={(e) => setCrn(e.target.value)} placeholder="Enter your CRN" required />
                      </div>
                    </div>
                    <button className="hy-nt-btn-outline" type="submit" disabled={crnLoading}>
                      {crnLoading ? 'Sending code…' : 'Send verification code'}
                    </button>
                  </form>
                ) : (
                  <form className="hy-nt-form" onSubmit={handleCrnLogin}>
                    <div className="hy-nt-notice hy-nt-notice--info" role="status">
                      <div>We sent a verification code to {crnHint || 'your registered contact'}.</div>
                      {crnDevCode ? <div className="hy-nt-dev">Dev code: <strong>{crnDevCode}</strong></div> : null}
                    </div>
                    <div className="hy-nt-field">
                      <label className="hy-nt-label" htmlFor="crn-otp">Verification code</label>
                      <div className="hy-nt-input-wrap">
                        <KeyRound size={15} className="hy-nt-input-icon" aria-hidden="true" />
                        <input className="hy-nt-input" id="crn-otp" inputMode="numeric" autoComplete="one-time-code" value={crnOtp} onChange={(e) => setCrnOtp(e.target.value)} placeholder="Enter 6-digit code" required />
                      </div>
                    </div>
                    <div className="hy-nt-field">
                      <label className="hy-nt-label" htmlFor="crn-pin">PIN (if set)</label>
                      <div className="hy-nt-input-wrap">
                        <Lock size={15} className="hy-nt-input-icon" aria-hidden="true" />
                        <input className="hy-nt-input" id="crn-pin" type="password" value={crnPin} onChange={(e) => setCrnPin(e.target.value)} placeholder="Enter your PIN (optional)" />
                      </div>
                    </div>
                    <button className="hy-nt-btn-primary" type="submit" disabled={crnLoading || !!success}>
                      {crnLoading ? 'Signing in…' : 'Sign in as client'}
                    </button>
                    <button type="button" className="hy-nt-text-btn" onClick={() => { setCrnStep('request'); setCrnOtp(''); setCrnError(null) }}>
                      Use a different CRN
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
