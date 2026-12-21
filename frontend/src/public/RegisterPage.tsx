import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CheckCircle2, UserCircle2, Briefcase } from 'lucide-react'
import { api } from '@shared/api/client'
import { Notice, friendlyError } from '@shared/lib/feedback'
import { PublicLayout } from './layout'
import { NightField } from './night'

type AccountType = 'client' | 'professional' | 'institution'

type RegisterForm = {
  name: string
  crn: string
  applicant_full_name: string
  applicant_email: string
  applicant_phone: string
  email: string
  phone: string
  address: string
  admin_password: string
  confirm_password: string
}

const EMPTY: RegisterForm = {
  name: '', crn: '', applicant_full_name: '', applicant_email: '', applicant_phone: '',
  email: '', phone: '', address: '', admin_password: '', confirm_password: '',
}

export function RegisterPage() {
  const [accountType, setAccountType] = useState<AccountType>('institution')
  const [form, setForm] = useState<RegisterForm>(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof RegisterForm, string>>>({})

  const set = (key: keyof RegisterForm) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setFieldErrors((fe) => ({ ...fe, [key]: undefined }))
  }

  const isInstitutionFlow = accountType === 'professional' || accountType === 'institution'

  const validate = (): boolean => {
    const next: Partial<Record<keyof RegisterForm, string>> = {}
    const req: (keyof RegisterForm)[] = ['name', 'crn', 'applicant_full_name', 'applicant_email', 'applicant_phone', 'email', 'phone', 'address', 'admin_password', 'confirm_password']
    for (const k of req) {
      if (!String(form[k]).trim()) next[k] = 'This field is required.'
    }
    if (form.applicant_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.applicant_email)) next.applicant_email = 'Enter a valid email address.'
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email address.'
    if (form.admin_password && form.admin_password.length < 8) next.admin_password = 'Password must be at least 8 characters.'
    if (form.confirm_password && form.admin_password !== form.confirm_password) next.confirm_password = 'Passwords do not match.'
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    if (!validate()) {
      setError('Please correct the highlighted fields and try again.')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/institutions/register', {
        name: form.name.trim(),
        crn: form.crn.trim(),
        applicant_full_name: form.applicant_full_name.trim(),
        applicant_email: form.applicant_email.trim(),
        applicant_phone: form.applicant_phone.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        admin_password: form.admin_password,
      })
      setSuccess(true)
    } catch (err: any) {
      setError(friendlyError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const intro = useMemo(() => {
    if (accountType === 'client') return { title: 'Client access', desc: 'Client accounts are created by the legal institution serving you.' }
    if (accountType === 'professional') return { title: 'Legal professional registration', desc: 'Register your institution workspace to manage legal work on Hyley.' }
    return { title: 'Institution registration', desc: 'Register your legal institution to access a structured workspace on Hyley.' }
  }, [accountType])

  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <div className="hy-auth-card-header">
            <h1 className="hy-nt-auth-title">Create account</h1>
            <p className="hy-nt-auth-sub">Choose the account type that fits your role.</p>
          </div>

          {success ? (
            <div>
              <Notice type="success" title="Your account has been successfully created." message="Your institution registration has been received and is pending approval. You will be able to sign in once your account has been approved." dismissible={false} />
              <div style={{ marginTop: 20, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Link className="hy-btn hy-btn--primary" to="/login">Go to sign in</Link>
                <Link className="hy-btn hy-btn--outline" to="/">Return home</Link>
              </div>
            </div>
          ) : (
            <>
              <div className="hy-reg-types" role="radiogroup" aria-label="Account type">
                {([
                  { value: 'client', icon: UserCircle2, title: 'Client', desc: 'For individuals and organizations receiving legal services.' },
                  { value: 'professional', icon: Briefcase, title: 'Legal professional', desc: 'For advocates and legal practitioners working within an institution.' },
                  { value: 'institution', icon: Building2, title: 'Legal institution', desc: 'For law firms and legal institutions managing operations.' },
                ] as const).map((opt) => {
                  const Icon = opt.icon
                  const active = accountType === opt.value
                  return (
                    <button key={opt.value} type="button" role="radio" aria-checked={active} className={`hy-reg-type ${active ? 'is-active' : ''}`} onClick={() => { setAccountType(opt.value); setError(null); setFieldErrors({}) }}>
                      <span className="hy-reg-type-radio" aria-hidden="true" />
                      <Icon size={18} aria-hidden="true" style={{ color: active ? 'var(--nt-teal)' : '#7E919D', marginTop: 2, flexShrink: 0 }} />
                      <span>
                        <span className="hy-reg-type-title">{opt.title}</span>
                        <span className="hy-reg-type-desc">{opt.desc}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {error && <div style={{ marginBottom: 18 }}><Notice type="error" title="Could not create account" message={error} onDismiss={() => setError(null)} /></div>}

              {accountType === 'client' ? (
                <div className="hy-notice hy-notice--info" role="status">
                  <div className="hy-notice-title">Client accounts are provisioned by your legal institution</div>
                  <p style={{ marginTop: 6 }}>For security and proper matter access, client accounts are created by the institution serving you. If you already have an account, sign in. If you represent a legal institution, you can register the institution below.</p>
                  <div style={{ marginTop: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <Link className="hy-btn hy-btn--primary" to="/login">Go to sign in</Link>
                    <button type="button" className="hy-btn hy-btn--outline" onClick={() => setAccountType('institution')}>Register an institution</button>
                  </div>
                </div>
              ) : (
                  <form className="hy-form" onSubmit={submit} noValidate>
                    <div style={{ marginBottom: 4 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--nt-ink)', marginBottom: 4 }}>{intro.title}</div>
                      <div style={{ fontSize: 13, color: 'var(--nt-muted)', lineHeight: 1.7 }}>{intro.desc}</div>
                    </div>

                    <div className="hy-field">
                      <label className="hy-label" htmlFor="name">Institution name</label>
                      <input className={`hy-input ${fieldErrors.name ? 'hy-input--error' : ''}`} id="name" value={form.name} onChange={set('name')} placeholder="Legal institution name" required />
                      {fieldErrors.name && <span className="hy-field-error">{fieldErrors.name}</span>}
                    </div>
                    <div className="hy-field-row">
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="crn">Institution CRN / registration number</label>
                        <input className={`hy-input ${fieldErrors.crn ? 'hy-input--error' : ''}`} id="crn" value={form.crn} onChange={set('crn')} placeholder="Registration number" required />
                        {fieldErrors.crn && <span className="hy-field-error">{fieldErrors.crn}</span>}
                      </div>
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="phone">Institution phone number</label>
                        <input className={`hy-input ${fieldErrors.phone ? 'hy-input--error' : ''}`} id="phone" value={form.phone} onChange={set('phone')} placeholder="+255..." required />
                        {fieldErrors.phone && <span className="hy-field-error">{fieldErrors.phone}</span>}
                      </div>
                    </div>
                    <div className="hy-field">
                      <label className="hy-label" htmlFor="email">Institution email address</label>
                      <input className={`hy-input ${fieldErrors.email ? 'hy-input--error' : ''}`} id="email" type="email" value={form.email} onChange={set('email')} placeholder="institution@example.com" required />
                      {fieldErrors.email && <span className="hy-field-error">{fieldErrors.email}</span>}
                    </div>
                    <div className="hy-field">
                      <label className="hy-label" htmlFor="address">Institution address</label>
                      <input className={`hy-input ${fieldErrors.address ? 'hy-input--error' : ''}`} id="address" value={form.address} onChange={set('address')} placeholder="Physical or postal address" required />
                      {fieldErrors.address && <span className="hy-field-error">{fieldErrors.address}</span>}
                    </div>

                    <div className="hy-auth-divider" style={{ margin: '6px 0' }}>Administrator / applicant details</div>

                    <div className="hy-field">
                      <label className="hy-label" htmlFor="applicant_full_name">Applicant full name</label>
                      <input className={`hy-input ${fieldErrors.applicant_full_name ? 'hy-input--error' : ''}`} id="applicant_full_name" value={form.applicant_full_name} onChange={set('applicant_full_name')} placeholder="Full name" required />
                      {fieldErrors.applicant_full_name && <span className="hy-field-error">{fieldErrors.applicant_full_name}</span>}
                    </div>
                    <div className="hy-field-row">
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="applicant_email">Applicant email address</label>
                        <input className={`hy-input ${fieldErrors.applicant_email ? 'hy-input--error' : ''}`} id="applicant_email" type="email" value={form.applicant_email} onChange={set('applicant_email')} placeholder="you@example.com" required />
                        {fieldErrors.applicant_email && <span className="hy-field-error">{fieldErrors.applicant_email}</span>}
                      </div>
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="applicant_phone">Applicant phone number</label>
                        <input className={`hy-input ${fieldErrors.applicant_phone ? 'hy-input--error' : ''}`} id="applicant_phone" value={form.applicant_phone} onChange={set('applicant_phone')} placeholder="+255..." required />
                        {fieldErrors.applicant_phone && <span className="hy-field-error">{fieldErrors.applicant_phone}</span>}
                      </div>
                    </div>
                    <div className="hy-field-row">
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="admin_password">Password</label>
                        <input className={`hy-input ${fieldErrors.admin_password ? 'hy-input--error' : ''}`} id="admin_password" type="password" value={form.admin_password} onChange={set('admin_password')} placeholder="At least 8 characters" required minLength={8} />
                        {fieldErrors.admin_password && <span className="hy-field-error">{fieldErrors.admin_password}</span>}
                      </div>
                      <div className="hy-field">
                        <label className="hy-label" htmlFor="confirm_password">Confirm password</label>
                        <input className={`hy-input ${fieldErrors.confirm_password ? 'hy-input--error' : ''}`} id="confirm_password" type="password" value={form.confirm_password} onChange={set('confirm_password')} placeholder="Confirm password" required minLength={8} />
                        {fieldErrors.confirm_password && <span className="hy-field-error">{fieldErrors.confirm_password}</span>}
                      </div>
                    </div>

                    <p style={{ fontSize: 12, lineHeight: 1.7, color: 'var(--nt-muted)' }}>
                      By submitting, you confirm the information is accurate and you are authorized to register this institution. Registration is subject to review and approval.
                    </p>

                    <button className="hy-btn hy-btn--primary hy-btn--block" type="submit" disabled={submitting}>
                      {submitting ? 'Submitting registration…' : 'Create Account'}
                    </button>
                  </form>
                )}

                <div className="hy-auth-alt">
                  <span>Already have an account? </span>
                  <Link to="/login">Sign in</Link>
                </div>
              </>
            )}
        </div>
      </div>
    </PublicLayout>
  )
}
