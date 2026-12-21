import type { ReactNode, ButtonHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`surface-card min-w-0 ${className}`}>{children}</div>
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold text-[var(--text-main)]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] shadow-[0_6px_18px_color-mix(in_srgb,var(--primary)_22%,transparent)]',
    secondary: 'bg-[var(--muted)] text-[var(--text-main)] border border-[var(--border)] hover:border-[var(--primary)]',
    danger: 'bg-[var(--destructive)] text-[var(--destructive-foreground)] hover:opacity-90',
  }
  return <button className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`} {...props}>{children}</button>
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`form-input ${props.className || ''}`} />
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`form-input ${props.className || ''}`} />
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`form-input ${props.className || ''}`} />
}

export function StatCard({ label, value, icon, tint = 'bg-[var(--green-tint)] text-[var(--primary)]' }: { label: string; value: string | number; icon: ReactNode; tint?: string }) {
  return (
    <div className="surface-card-hover relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">{label}</p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-[var(--text-main)]">{value}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] ${tint}`}>{icon}</div>
      </div>
    </div>
  )
}

export function Empty({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--text-secondary)]">∅</span>
      <p className="text-sm text-[var(--text-secondary)]">{message}</p>
    </div>
  )
}

export function Badge({ status }: { status: string }) {
  const s = status.toLowerCase()
  const cls = s.includes('approved') || s.includes('paid') || s.includes('active') || s.includes('open') || s.includes('completed')
    ? 'badge badge-green' : s.includes('reject') || s.includes('overdue') || s.includes('suspend') || s.includes('fail')
    ? 'badge badge-danger' : 'badge badge-neutral'
  return <span className={cls}>{status}</span>
}
