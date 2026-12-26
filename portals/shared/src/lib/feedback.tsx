import { useState, type ReactNode, type FormEvent } from 'react'

export type NoticeType = 'success' | 'error' | 'warning' | 'info'

/* Inline SVG icons keep this module dependency-free so every portal can share it. */
function Icon({ path, className }: { path: string; className: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className={`shrink-0 mt-0.5 ${className}`}>
      <path d={path} />
    </svg>
  )
}
const ICONS = {
  success: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
  error: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM15 9l-6 6M9 9l6 6',
  warning: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM12 9v4M12 17h.01',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 16v-4M12 8h.01',
} as const

const styles: Record<NoticeType, { wrap: string; icon: string; title: string }> = {
  success: { wrap: 'notice notice--success', icon: 'notice-icon--success', title: 'text-[var(--text-main)]' },
  error: { wrap: 'notice notice--error', icon: 'notice-icon--error', title: 'text-[var(--text-main)]' },
  warning: { wrap: 'notice notice--warning', icon: 'notice-icon--warning', title: 'text-[var(--text-main)]' },
  info: { wrap: 'notice notice--info', icon: 'notice-icon--info', title: 'text-[var(--text-main)]' },
}

export function Notice({
  type = 'info',
  title,
  message,
  onDismiss,
  dismissible = true,
  children,
}: {
  type?: NoticeType
  title?: string
  message?: string
  onDismiss?: () => void
  dismissible?: boolean
  children?: ReactNode
}) {
  const s = styles[type]
  return (
    <div role={type === 'error' ? 'alert' : 'status'} aria-live={type === 'error' ? 'assertive' : 'polite'}
      className={`${s.wrap} transition-all duration-200`}>
      <Icon path={ICONS[type]} className={s.icon} />
      <div className="min-w-0 flex-1">
        {title && <div className={`text-sm font-semibold ${s.title}`}>{title}</div>}
        {message && <div className="text-sm mt-0.5 leading-relaxed">{message}</div>}
        {children}
      </div>
      {dismissible && onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 hover:bg-black/5 transition">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      )}
    </div>
  )
}

export type FeedbackState =
  | { kind: 'idle' }
  | { kind: 'loading'; message: string }
  | { kind: 'success'; title: string; message?: string }
  | { kind: 'error'; title?: string; message: string }

/** Shared form feedback hook: loading, success/error notices, duplicate-submit guard. */
export function useFeedback(initialMessage = 'Working...') {
  const [state, setState] = useState<FeedbackState>({ kind: 'idle' })
  const [submitting, setSubmitting] = useState(false)

  const start = (message = initialMessage) => {
    if (submitting) return false // block duplicate submissions
    setSubmitting(true)
    setState({ kind: 'loading', message })
    return true
  }
  const success = (title: string, message?: string) => {
    setSubmitting(false)
    setState({ kind: 'success', title, message })
  }
  const error = (message: string, title?: string) => {
    setSubmitting(false)
    setState({ kind: 'error', title, message })
  }
  const reset = () => { setSubmitting(false); setState({ kind: 'idle' }) }

  const NoticeBox: ReactNode = state.kind === 'idle' ? null : state.kind === 'loading' ? (
    <Notice type="info" title={state.message} dismissible={false}>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--muted)]" role="progressbar" aria-label={state.message}>
        <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--info)]" />
      </div>
    </Notice>
  ) : state.kind === 'success' ? (
    <Notice type="success" title={state.title} message={state.message} onDismiss={reset} />
  ) : (
    <Notice type="error" title={state.title} message={state.message} onDismiss={reset} />
  )

  /** Wraps a submit handler with loading + duplicate-submit protection. */
  const guard = (fn: (e: FormEvent) => Promise<void> | void, loadingMessage?: string) =>
    async (e: FormEvent) => {
      e.preventDefault()
      if (!start(loadingMessage)) return
      try { await fn(e) } catch (err: any) { error(friendlyError(err)) }
    }

  return { state, submitting, start, success, error, reset, NoticeBox, guard }
}

/** Maps raw backend/API errors to safe, user-friendly messages (never leaks internals). */
export function friendlyError(err: any, fallback = 'Something went wrong. Please try again.'): string {
  const msg = String(err?.message || '')
  const status = Number(err?.status || 0)
  if (!msg || msg === 'Failed to fetch' || status === 0)
    return 'Unable to connect to the server. Please check your internet connection and try again.'
  if (status === 401 || /invalid.*(password|credential|otp|code)/i.test(msg)) return 'Invalid credentials. Please check your details and try again.'
  const code = String((err?.details as any)?.detail?.code || (err?.details as any)?.code || '')
  if (code === 'ACCOUNT_PENDING_VERIFICATION' || code === 'NO_ROLE_ASSIGNED' || /pending verification|not yet active/i.test(msg)) {
    return 'Your institution registration is pending verification. Your administrator account activates once the institution is approved — please sign in again after approval.'
  }
  if (status === 409 || /already exists|duplicate|already registered/i.test(msg)) {
    if (/crn/i.test(msg)) return 'This institution CRN is already registered. If this is your institution, sign in with the administrator account you created instead of registering again.'
    if (/phone/i.test(msg)) return 'An account with this phone number is already registered. Sign in or use a different phone number.'
    if (/email/i.test(msg)) return 'This administrator email is already registered. Sign in or use a different email.'
    return 'An account with these details already exists.'
  }
  if (status === 429 || /rate|too many/i.test(msg)) return 'Too many attempts. Please wait a moment and try again.'
  if (status === 423 || /inactiv|suspend|disabled|deactivat/i.test(msg)) return 'Your account is currently disabled or suspended. Please contact support.'
  if (status === 403) return 'Your account is not authorized to perform this action.'
  if (/approv|pending/i.test(msg)) return 'Your account is awaiting approval.'
  if (/expired/i.test(msg)) return 'This code has expired. Please request a new one.'
  if (/verification|verify/i.test(msg)) return 'Verification failed. Please check the code and try again.'
  if (msg.length > 200) return fallback // never show raw/technical payloads
  return msg || fallback
}
