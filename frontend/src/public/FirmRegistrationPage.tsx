import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CirclePlus,
  Eye,
  EyeOff,
  FileBadge,
  FileUp,
  Fingerprint,
  FileText,
  Hourglass,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MapPin,
  Smartphone,
  UserRound,
} from 'lucide-react'
import { api } from '@/api/client'
import { friendlyError } from '@/lib/feedback'
import './firm-registration.css'

type RegistrationForm = {
  applicant_full_name: string
  applicant_phone: string
  applicant_email: string
  applicant_nin: string
  name: string
  business_licence_details: string
  crn: string
  address: string
  company_registration_details: string
  professional_credentials: string
  admin_password: string
  confirm_password: string
}

type RegistrationField = keyof RegistrationForm
type RegistrationErrors = Partial<Record<RegistrationField, string>>
type DocumentType = 'business_licence' | 'nin' | 'certificate_of_incorporation'
type UploadedDocuments = Partial<Record<DocumentType, string>>
type PendingRegistration = {
  institutionId: string
  institutionName: string
  uploadToken: string
  expiresAt: number
  uploadedDocuments: UploadedDocuments
}
type PendingVerification = Pick<PendingRegistration, 'institutionName' | 'uploadedDocuments'>
type RegistrationWorkflow = {
  stage: 'details'
  registration: null
} | {
  stage: 'documents'
  registration: PendingRegistration
} | {
  stage: 'complete'
  registration: PendingVerification
}

const PENDING_REGISTRATION_KEY = 'hyley_pending_institution_registration'
const SUBMITTED_REGISTRATION_KEY = 'hyley_submitted_institution_registration'
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024
const DOCUMENT_TYPES: Array<{
  type: DocumentType
  title: string
  description: string
}> = [
  {
    type: 'business_licence',
    title: 'Business Licence',
    description: 'Valid municipal or BRELA business licence (PDF/JPG)',
  },
  {
    type: 'nin',
    title: 'NIN Identification',
    description: 'NIDA card or official NIN slip of Institution Admin',
  },
  {
    type: 'certificate_of_incorporation',
    title: 'Certificate of Incorporation / Registration',
    description: 'BRELA registration or partnership deed certificate',
  },
]

const EMPTY_FORM: RegistrationForm = {
  applicant_full_name: '',
  applicant_phone: '',
  applicant_email: '',
  applicant_nin: '',
  name: '',
  business_licence_details: '',
  crn: '',
  address: '',
  company_registration_details: '',
  professional_credentials: '',
  admin_password: '',
  confirm_password: '',
}

function restorePendingRegistration(): PendingRegistration | null {
  try {
    const saved = sessionStorage.getItem(PENDING_REGISTRATION_KEY)
    if (!saved) return null
    const pending = JSON.parse(saved) as PendingRegistration
    if (
      typeof pending.institutionId !== 'string'
      || typeof pending.uploadToken !== 'string'
      || typeof pending.expiresAt !== 'number'
      || pending.expiresAt <= Date.now()
    ) {
      sessionStorage.removeItem(PENDING_REGISTRATION_KEY)
      return null
    }
    return {
      ...pending,
      institutionName: typeof pending.institutionName === 'string' && pending.institutionName.trim()
        ? pending.institutionName
        : 'Your institution',
    }
  } catch {
    return null
  }
}

function restoreSubmittedRegistration(): PendingVerification | null {
  try {
    const saved = sessionStorage.getItem(SUBMITTED_REGISTRATION_KEY)
    if (!saved) return null
    const pending = JSON.parse(saved) as PendingVerification
    if (
      typeof pending.institutionName !== 'string'
      || !pending.institutionName.trim()
      || !DOCUMENT_TYPES.every(({ type }) => (
        typeof pending.uploadedDocuments?.[type] === 'string'
        && pending.uploadedDocuments[type].trim().length > 0
      ))
    ) {
      sessionStorage.removeItem(SUBMITTED_REGISTRATION_KEY)
      return null
    }
    return pending
  } catch {
    return null
  }
}

export function FirmRegistrationPage() {
  const [workflow, setWorkflow] = useState<RegistrationWorkflow>(() => {
    const submitted = restoreSubmittedRegistration()
    if (submitted) return { stage: 'complete', registration: submitted }
    const registration = restorePendingRegistration()
    return registration
      ? { stage: 'documents', registration }
      : { stage: 'details', registration: null }
  })
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState<RegistrationErrors>({})
  const [error, setError] = useState('')
  const [documentErrors, setDocumentErrors] = useState<Partial<Record<DocumentType, string>>>({})
  const [uploading, setUploading] = useState<Partial<Record<DocumentType, boolean>>>({})
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const fileInputRefs = useRef<Partial<Record<DocumentType, HTMLInputElement | null>>>({})

  const set = (field: RegistrationField) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setError('')
  }

  const validateRegistration = (): boolean => {
    const fields: RegistrationField[] = [
      'applicant_full_name',
      'applicant_phone',
      'applicant_email',
      'applicant_nin',
      'name',
      'business_licence_details',
      'crn',
      'address',
      'company_registration_details',
      'professional_credentials',
      'admin_password',
      'confirm_password',
    ]
    const next: RegistrationErrors = {}
    for (const field of fields) {
      if (!form[field].trim()) next[field] = 'This field is required.'
    }

    if (form.applicant_full_name.trim().length < 2) {
      next.applicant_full_name = 'Enter your full name.'
    }
    if (form.applicant_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.applicant_email.trim())) {
      next.applicant_email = 'Enter a valid email address.'
    }
    if (form.applicant_phone && !/^\+?[0-9\s().-]{7,50}$/.test(form.applicant_phone.trim())) {
      next.applicant_phone = 'Enter a valid phone number, including the country code.'
    }
    if (form.applicant_nin.trim().length > 50) {
      next.applicant_nin = 'National ID must be 50 characters or fewer.'
    } else if (form.applicant_nin.trim().length > 0 && form.applicant_nin.trim().length < 4) {
      next.applicant_nin = 'Enter a valid national ID number.'
    }
    if (form.name.trim().length < 2) next.name = 'Enter the institution name.'
    if (form.name.trim().length > 255) next.name = 'Institution name must be 255 characters or fewer.'
    if (form.crn.trim().length > 50) next.crn = 'Registration number must be 50 characters or fewer.'
    if (form.admin_password && form.admin_password.length < 8) {
      next.admin_password = 'Use at least 8 characters.'
    }
    if (form.admin_password && form.confirm_password && form.admin_password !== form.confirm_password) {
      next.confirm_password = 'Passwords do not match.'
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    if (!validateRegistration()) return
    setSubmitting(true)
    try {
      const result = await api<{
        id: string
        registration_upload_token: string
        registration_token_expires_in: number
      }>('/institutions/register', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          crn: form.crn.trim(),
          applicant_full_name: form.applicant_full_name.trim(),
          applicant_email: form.applicant_email.trim(),
          applicant_phone: form.applicant_phone.trim(),
          applicant_nin: form.applicant_nin.trim(),
          email: form.applicant_email.trim(),
          phone: form.applicant_phone.trim(),
          address: form.address.trim(),
          business_licence_details: form.business_licence_details.trim(),
          company_registration_details: form.company_registration_details.trim(),
          professional_credentials: form.professional_credentials.trim(),
          admin_password: form.admin_password,
        }),
      })
      if (!result.id || !result.registration_upload_token || !result.registration_token_expires_in) {
        throw new Error('Registration was saved but the secure document-upload session could not be started. Contact support.')
      }
      const registration: PendingRegistration = {
        institutionId: result.id,
        institutionName: form.name.trim(),
        uploadToken: result.registration_upload_token,
        expiresAt: Date.now() + result.registration_token_expires_in * 1000,
        uploadedDocuments: {},
      }
      setWorkflow({ stage: 'documents', registration })
      setError('')
      try {
        sessionStorage.setItem(PENDING_REGISTRATION_KEY, JSON.stringify(registration))
      } catch {
        setError('Keep this browser tab open while you upload the required documents.')
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(friendlyError(err, 'Unable to submit registration. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const uploadDocument = async (type: DocumentType, file: File) => {
    if (workflow.stage !== 'documents' || uploading[type]) return
    const registration = workflow.registration
    setDocumentErrors((current) => ({ ...current, [type]: undefined }))
    if (file.size === 0) {
      setDocumentErrors((current) => ({ ...current, [type]: 'The selected file is empty.' }))
      return
    }
    if (file.size > MAX_DOCUMENT_SIZE) {
      setDocumentErrors((current) => ({ ...current, [type]: 'File size must be 10 MB or less.' }))
      return
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      setDocumentErrors((current) => ({ ...current, [type]: 'Choose a PDF, JPG, or PNG file.' }))
      return
    }

    setUploading((current) => ({ ...current, [type]: true }))
    const data = new FormData()
    data.append('file', file)
    try {
      await api(`/institutions/registration/${registration.institutionId}/documents/upload?document_type=${type}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${registration.uploadToken}` },
        body: data,
      })
      const updated: PendingRegistration = {
        ...registration,
        uploadedDocuments: { ...registration.uploadedDocuments, [type]: file.name },
      }
      setWorkflow({ stage: 'documents', registration: updated })
      try {
        sessionStorage.setItem(PENDING_REGISTRATION_KEY, JSON.stringify(updated))
      } catch {
        setError('A document uploaded, but browser storage is unavailable. Keep this tab open until submission.')
      }
    } catch (err) {
      setDocumentErrors((current) => ({
        ...current,
        [type]: friendlyError(err, 'Could not upload this document. Please try again.'),
      }))
    } finally {
      setUploading((current) => ({ ...current, [type]: false }))
    }
  }

  const handleFileChange = (type: DocumentType) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void uploadDocument(type, file)
  }

  const submitForVerification = async () => {
    if (submitting || workflow.stage !== 'documents') return
    const registration = workflow.registration
    setError('')
    const missing = DOCUMENT_TYPES.some(({ type }) => !registration.uploadedDocuments[type])
    const isUploading = Object.values(uploading).some(Boolean)
    if (isUploading) {
      setError('Please wait for all document uploads to finish.')
      return
    }
    if (missing) {
      setError('Upload all three mandatory documents before submitting for verification.')
      return
    }

    setSubmitting(true)
    try {
      await api(`/institutions/registration/${registration.institutionId}/submit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${registration.uploadToken}` },
      })
      const submitted: PendingVerification = {
        institutionName: registration.institutionName,
        uploadedDocuments: registration.uploadedDocuments,
      }
      setWorkflow({ stage: 'complete', registration: submitted })
      try {
        sessionStorage.removeItem(PENDING_REGISTRATION_KEY)
        sessionStorage.setItem(SUBMITTED_REGISTRATION_KEY, JSON.stringify(submitted))
      } catch {
        setError('Documents were submitted. Keep this page open to view the verification status.')
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(friendlyError(err, 'Unable to submit documents for verification. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const field = (
    id: RegistrationField,
    label: string,
    Icon: typeof UserRound,
    placeholder: string,
    options: { type?: string; autoComplete?: string; maxLength?: number; inputMode?: 'text' | 'email' | 'tel' } = {},
  ) => (
    <div className="hy-firm-register-field">
      <label htmlFor={`firm-register-${id}`}>{label}</label>
      <div className={`hy-firm-register-input ${errors[id] ? 'is-invalid' : ''}`}>
        <Icon size={20} aria-hidden="true" />
        <input
          id={`firm-register-${id}`}
          name={id}
          type={options.type || 'text'}
          inputMode={options.inputMode}
          autoComplete={options.autoComplete}
          maxLength={options.maxLength}
          value={form[id]}
          onChange={set(id)}
          placeholder={placeholder}
          aria-invalid={Boolean(errors[id])}
          aria-describedby={errors[id] ? `firm-register-${id}-error` : undefined}
          required
        />
      </div>
      {errors[id] && <span className="hy-firm-register-field-error" id={`firm-register-${id}-error`}>{errors[id]}</span>}
    </div>
  )

  const passwordField = (confirm = false) => {
    const id: RegistrationField = confirm ? 'confirm_password' : 'admin_password'
    const visible = confirm ? showConfirmPassword : showPassword
    const toggle = confirm ? setShowConfirmPassword : setShowPassword
    return (
      <div className="hy-firm-register-field">
        <label htmlFor={`firm-register-${id}`}>{confirm ? 'CONFIRM PASSWORD' : 'CREATE PASSWORD'}</label>
        <div className={`hy-firm-register-input ${errors[id] ? 'is-invalid' : ''}`}>
          <LockKeyhole size={20} aria-hidden="true" />
          <input
            id={`firm-register-${id}`}
            name={id}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            value={form[id]}
            onChange={set(id)}
            placeholder={confirm ? 'Re-enter your password' : 'At least 8 characters'}
            aria-invalid={Boolean(errors[id])}
            aria-describedby={errors[id] ? `firm-register-${id}-error` : undefined}
            required
          />
          <button
            className="hy-firm-register-password-toggle"
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => toggle((current) => !current)}
          >
            {visible ? <Eye size={19} /> : <EyeOff size={19} />}
          </button>
        </div>
        {errors[id] && <span className="hy-firm-register-field-error" id={`firm-register-${id}-error`}>{errors[id]}</span>}
      </div>
    )
  }

  return (
    <main className="hy-firm-register">
      <div className="hy-firm-register-orb hy-firm-register-orb--top" aria-hidden="true" />
      <div className="hy-firm-register-orb hy-firm-register-orb--bottom" aria-hidden="true" />
      <div className="hy-firm-register-inner">
        <header className="hy-firm-register-header">
          <Link className="hy-firm-register-back" to="/portal-entry" aria-label="Back to portal selection">
            <ArrowLeft size={23} strokeWidth={2.2} />
          </Link>
          {workflow.stage !== 'complete' && (
            <nav className="hy-firm-register-tabs" aria-label="Firm account">
              <Link to="/legal-official/login">Sign In</Link>
              <span className="is-active" aria-current="page">Register Firm</span>
            </nav>
          )}
        </header>

        {workflow.stage === 'complete' ? (
          <section className="hy-firm-register-pending" aria-labelledby="firm-register-pending-title">
            <div className="hy-firm-register-pending-heading">
              <span className="hy-firm-register-pending-icon"><Hourglass size={24} strokeWidth={2.4} /></span>
              <div>
                <h1 id="firm-register-pending-title">Pending Verification</h1>
                <p>{workflow.registration.institutionName}</p>
              </div>
            </div>
            <p className="hy-firm-register-pending-message">
              Your documents have been sent to the Institution Verification Officer. You will receive an SMS,
              email, or push notification once your institution is approved.
            </p>
            <div className="hy-firm-register-pending-documents" aria-label="Submitted documents">
              {DOCUMENT_TYPES.map(({ type, title }) => (
                <article className="hy-firm-register-pending-document" key={type}>
                  <FileText size={20} aria-hidden="true" />
                  <div className="hy-firm-register-pending-document-copy">
                    <h2>{title}</h2>
                    <p>{workflow.registration.uploadedDocuments[type]}</p>
                  </div>
                  <span className="hy-firm-register-pending-status">Pending Verification</span>
                </article>
              ))}
            </div>
            {error && <p className="hy-firm-register-pending-notice" role="status">{error}</p>}
            <Link className="hy-firm-register-pending-back" to="/legal-official/login">
              <span>Back to Sign In</span>
            </Link>
          </section>
        ) : (
          <>
            <div className="hy-firm-register-progress" aria-label={`Step ${workflow.stage === 'details' ? 1 : 2} of 2`}>
              {workflow.stage === 'details' ? (
                <>
                  <span className="is-active">STEP 1 OF 2 · INSTITUTION DETAILS</span>
                  <span>STEP 2</span>
                </>
              ) : (
                <span className="is-active">STEP 2 OF 2 · MANDATORY VERIFICATION</span>
              )}
            </div>

            <section className="hy-firm-register-main" aria-labelledby="hy-firm-register-title">
              {workflow.stage === 'details' ? (
                <>
                  <h1 id="hy-firm-register-title">Register Law Firm</h1>
                  <p className="hy-firm-register-lead">Enter primary administrator and institution credentials.</p>
                  <div className="hy-firm-register-card">
                    {error && <p className="hy-firm-register-error" role="alert">{error}</p>}
                    <form className="hy-firm-register-form" onSubmit={submitRegistration} noValidate>
                      {field('applicant_full_name', 'ADMINISTRATOR FULL NAME', UserRound, 'Adv. Juma Mwakayusa', { autoComplete: 'name', maxLength: 255 })}
                      {field('applicant_phone', 'MOBILE NUMBER', Smartphone, '+255 7XX XXX XXX', { autoComplete: 'tel', inputMode: 'tel', maxLength: 50 })}
                      {field('applicant_email', 'OFFICIAL EMAIL', Mail, 'admin@firm.co.tz', { type: 'email', autoComplete: 'email', inputMode: 'email', maxLength: 255 })}
                      {field('applicant_nin', 'NATIONAL ID NUMBER (NIN)', Fingerprint, '1990XXXX-XXXXX-XXXXX-XX', { maxLength: 50 })}
                      {field('name', 'LAW FIRM / INSTITUTION NAME', Landmark, 'Your law firm or institution', { maxLength: 255 })}
                      {field('business_licence_details', 'PRACTICING LICENCE / REG NO.', FileBadge, 'Licence or registration number', { maxLength: 2000 })}
                      <div className="hy-firm-register-divider">Institution details</div>
                      {field('crn', 'INSTITUTION CRN / REGISTRATION NUMBER', BriefcaseBusiness, 'Institution registration number', { maxLength: 50 })}
                      {field('address', 'INSTITUTION ADDRESS', MapPin, 'Physical or postal address', { maxLength: 500 })}
                      {field('company_registration_details', 'COMPANY REGISTRATION DETAILS', FileBadge, 'Certificate or company registration number', { maxLength: 2000 })}
                      {field('professional_credentials', 'PROFESSIONAL CREDENTIALS', BriefcaseBusiness, 'Bar number or professional credentials', { maxLength: 2000 })}
                      <div className="hy-firm-register-divider">Administrator account security</div>
                      {passwordField()}
                      {passwordField(true)}
                      <p className="hy-firm-register-note">
                        Your national ID is securely hashed. Registration is subject to verification and approval.
                      </p>
                      <button className="hy-firm-register-submit" type="submit" disabled={submitting}>
                        <span>{submitting ? 'Creating registration…' : 'Continue to document verification'}</span>
                        <ArrowRight size={20} strokeWidth={2.2} />
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                <>
                  <h1 id="hy-firm-register-title">Upload Firm Documents</h1>
                  <p className="hy-firm-register-lead">
                    Each document is reviewed separately by the System Administrator before workspace activation.
                  </p>
                  <div className="hy-firm-register-documents">
                    {DOCUMENT_TYPES.map(({ type, title, description }) => (
                      <article className="hy-firm-register-document" key={type}>
                        <span className="hy-firm-register-document-icon"><FileUp size={23} strokeWidth={2} /></span>
                        <div className="hy-firm-register-document-copy">
                          <h2>{title}</h2>
                          <p>{description}</p>
                          {workflow.registration?.uploadedDocuments[type] && (
                            <span className="hy-firm-register-file-name">
                              {workflow.registration.uploadedDocuments[type]}
                            </span>
                          )}
                          {documentErrors[type] && (
                            <span className="hy-firm-register-document-error" role="alert">{documentErrors[type]}</span>
                          )}
                        </div>
                        <input
                          ref={(element) => { fileInputRefs.current[type] = element }}
                          id={`firm-register-file-${type}`}
                          className="hy-firm-register-file-input"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          aria-label={`Choose ${title} file`}
                          onChange={handleFileChange(type)}
                        />
                        <button
                          className="hy-firm-register-upload-button"
                          type="button"
                          aria-label={workflow.registration?.uploadedDocuments[type] ? `Replace ${title}` : `Upload ${title}`}
                          disabled={Boolean(uploading[type])}
                          onClick={() => fileInputRefs.current[type]?.click()}
                        >
                          {uploading[type]
                            ? <LoaderCircle className="hy-firm-register-spinner" size={23} />
                            : workflow.registration?.uploadedDocuments[type]
                              ? <Check size={23} strokeWidth={2.8} />
                              : <CirclePlus size={23} strokeWidth={2.2} />}
                        </button>
                      </article>
                    ))}
                    {error && <p className="hy-firm-register-error" role="alert">{error}</p>}
                    <button className="hy-firm-register-submit hy-firm-register-submit--center" type="button" disabled={submitting} onClick={() => void submitForVerification()}>
                      <span>{submitting ? 'Submitting for verification…' : 'Submit for Verification'}</span>
                    </button>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}
