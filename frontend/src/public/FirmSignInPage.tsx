import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, X } from 'lucide-react'
import { api, tokenStore } from '@/api/client'
import { friendlyError } from '@/lib/feedback'
import './firm-sign-in.css'

type LoginResponse = {
  access_token?: string
  refresh_token?: string
  mfa_required?: boolean
  destination_hint?: string
  dev_code?: string | null
}

const OTP_LENGTH = 6
const RESEND_DELAY_SECONDS = 55

export function FirmSignInPage() {
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [verificationDigits, setVerificationDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''))
  const [destinationHint, setDestinationHint] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [stage, setStage] = useState<'credentials' | 'verification' | 'verified'>('credentials')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const [error, setError] = useState('')
  const otpInputs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (stage === 'verification') otpInputs.current[0]?.focus()
  }, [stage])

  useEffect(() => {
    if (stage !== 'verification' || resendIn === 0) return
    const timer = window.setTimeout(() => setResendIn((seconds) => Math.max(0, seconds - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn, stage])

  useEffect(() => {
    if (stage !== 'verified') return
    const timer = window.setTimeout(() => window.location.assign('/legal-official'), 1100)
    return () => window.clearTimeout(timer)
  }, [stage])

  const acceptCode = (code: string) => {
    const digits = code.replace(/\D/g, '').slice(0, OTP_LENGTH).split('')
    setVerificationDigits([...digits, ...Array(OTP_LENGTH - digits.length).fill('')])
    otpInputs.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus()
  }

  const handleDigitChange = (index: number, value: string) => {
    setError('')
    const digits = value.replace(/\D/g, '')
    if (digits.length > 1) {
      acceptCode(digits)
      return
    }
    const digit = digits.slice(-1)
    setVerificationDigits((current) => current.map((item, position) => position === index ? digit : item))
    if (digit && index < OTP_LENGTH - 1) otpInputs.current[index + 1]?.focus()
  }

  const handleCodePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    event.preventDefault()
    setError('')
    acceptCode(pasted)
  }

  const handleCodeKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !verificationDigits[index] && index > 0) {
      otpInputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      otpInputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault()
      otpInputs.current[index + 1]?.focus()
    }
  }

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      const result = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: identifier.trim(),
          password,
          platform: 'legal_web',
        }),
      })
      if (result.mfa_required) {
        setDestinationHint(result.destination_hint || 'your registered contact')
        setDevCode(result.dev_code || null)
        setVerificationDigits(Array(OTP_LENGTH).fill(''))
        setResendIn(RESEND_DELAY_SECONDS)
        setStage('verification')
        return
      }
      if (!result.access_token) {
        setError('Sign-in could not be completed. Please check your details and try again.')
        return
      }
      tokenStore.set(result.access_token, result.refresh_token)
      window.location.assign('/legal-official')
    } catch (err) {
      setError(friendlyError(err, 'Unable to sign in. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    const verificationCode = verificationDigits.join('')
    if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(verificationCode)) {
      setError('Enter the complete 6-digit verification code.')
      return
    }
    setSubmitting(true)
    try {
      const result = await api<LoginResponse>('/auth/login/mfa', {
        method: 'POST',
        body: JSON.stringify({
          email: identifier.trim(),
          password,
          otp: verificationCode.trim(),
          platform: 'legal_web',
        }),
      })
      if (!result.access_token) {
        setError('Verification could not be completed. Please try again.')
        return
      }
      tokenStore.set(result.access_token, result.refresh_token)
      setStage('verified')
    } catch (err) {
      setError(friendlyError(err, 'The verification code is invalid or has expired.'))
    } finally {
      setSubmitting(false)
    }
  }

  const resendCode = async () => {
    if (resending || resendIn > 0) return
    setError('')
    setResending(true)
    try {
      const result = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: identifier.trim(),
          password,
          platform: 'legal_web',
        }),
      })
      if (!result.mfa_required) {
        setError('A new verification code could not be sent. Please sign in again.')
        return
      }
      setDestinationHint(result.destination_hint || 'your registered contact')
      setDevCode(result.dev_code || null)
      setVerificationDigits(Array(OTP_LENGTH).fill(''))
      setResendIn(RESEND_DELAY_SECONDS)
      otpInputs.current[0]?.focus()
    } catch (err) {
      setError(friendlyError(err, 'Could not resend the verification code. Please try again.'))
    } finally {
      setResending(false)
    }
  }

  if (stage === 'verified') {
    return (
      <main className="hy-firm-signin hy-firm-signin--verified">
        <div className="hy-firm-signin-orb hy-firm-signin-orb--top" aria-hidden="true" />
        <div className="hy-firm-signin-orb hy-firm-signin-orb--bottom" aria-hidden="true" />
        <section className="hy-firm-verified-card" aria-labelledby="hy-firm-verified-title" role="status">
          <Link className="hy-firm-verified-close" to="/portal-entry" aria-label="Close">
            <X size={22} />
          </Link>
          <span className="hy-firm-verified-icon"><Check size={22} strokeWidth={3} /></span>
          <h1 id="hy-firm-verified-title">2FA Verified!</h1>
          <p>Your security code was verified. Opening your workspace now.</p>
          <div className="hy-firm-otp-digits hy-firm-otp-digits--confirmed" aria-label="Verification successful">
            {verificationDigits.map((digit, index) => <span key={index}>{digit}</span>)}
          </div>
          <button className="hy-firm-submit" type="button" disabled>
            <span>Verified! Opening Workspace...</span>
            <ArrowRight size={20} strokeWidth={2.2} />
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="hy-firm-signin">
      <div className="hy-firm-signin-orb hy-firm-signin-orb--top" aria-hidden="true" />
      <div className="hy-firm-signin-orb hy-firm-signin-orb--bottom" aria-hidden="true" />

      <div className="hy-firm-signin-inner">
        <header className="hy-firm-signin-header">
          <Link className="hy-firm-back" to="/portal-entry" aria-label="Back to portal selection">
            <ArrowLeft size={23} strokeWidth={2.2} />
          </Link>
          <nav className="hy-firm-auth-tabs" aria-label="Firm account">
            <span className="is-active">Sign In</span>
            <Link to="/register">Register Firm</Link>
          </nav>
        </header>

        <section className="hy-firm-signin-main" aria-labelledby="hy-firm-signin-title">
          <h1 id="hy-firm-signin-title">
            {stage === 'credentials' ? 'Firm Workspace Sign In' : '2FA Verification'}
          </h1>
          <p className="hy-firm-signin-lead">
            {stage === 'credentials'
              ? 'Access your law firm registry, assigned cases, and eOffice.'
              : `Enter the 6-digit security code sent to ${destinationHint}.`}
          </p>

          <div className="hy-firm-form-card">
            {error && <p className="hy-firm-error" role="alert">{error}</p>}

            {stage === 'credentials' ? (
              <form className="hy-firm-form" onSubmit={submitCredentials}>
                <div className="hy-firm-field">
                  <label htmlFor="firm-identifier">Work Email or Phone</label>
                  <div className="hy-firm-input-wrap">
                    <Mail size={20} aria-hidden="true" />
                    <input
                      id="firm-identifier"
                      autoComplete="username"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      placeholder="advocate@lawfirm.co.tz or +255..."
                      required
                    />
                  </div>
                </div>

                <div className="hy-firm-field">
                  <label htmlFor="firm-password">Password</label>
                  <div className="hy-firm-input-wrap">
                    <LockKeyhole size={20} aria-hidden="true" />
                    <input
                      id="firm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      required
                    />
                    <button
                      className="hy-firm-password-toggle"
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                    </button>
                  </div>
                </div>

                <button className="hy-firm-submit" type="submit" disabled={submitting}>
                  <span>{submitting ? 'Checking your details…' : 'Continue to 2FA Verification'}</span>
                  <ArrowRight size={20} strokeWidth={2.2} />
                </button>
              </form>
            ) : (
              <form className="hy-firm-form" onSubmit={submitVerification}>
                {devCode && (
                  <p className="hy-firm-dev-code" role="status">
                    Development verification code: <strong>{devCode}</strong>
                  </p>
                )}
                <div className="hy-firm-otp-digits" role="group" aria-label="6-digit verification code">
                  {verificationDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(element) => { otpInputs.current[index] = element }}
                      aria-label={`Digit ${index + 1}`}
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      inputMode="numeric"
                      maxLength={OTP_LENGTH}
                      pattern="[0-9]*"
                      required
                      value={digit}
                      onChange={(event) => handleDigitChange(index, event.target.value)}
                      onKeyDown={(event) => handleCodeKeyDown(index, event)}
                      onPaste={handleCodePaste}
                    />
                  ))}
                </div>
                <div className="hy-firm-resend">
                  {resendIn > 0 ? (
                    <span>Resend code in {resendIn}s</span>
                  ) : (
                    <button type="button" onClick={resendCode} disabled={resending}>
                      {resending ? 'Sending code…' : 'Resend code'}
                    </button>
                  )}
                </div>
                <button className="hy-firm-submit" type="submit" disabled={submitting || resending}>
                  <span>{submitting ? 'Verifying…' : 'Verify and Open Workspace'}</span>
                  <ArrowRight size={20} strokeWidth={2.2} />
                </button>
                <button
                  className="hy-firm-back-to-signin"
                  type="button"
                  onClick={() => { setStage('credentials'); setVerificationDigits(Array(OTP_LENGTH).fill('')); setError('') }}
                >
                  Back to sign in
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
