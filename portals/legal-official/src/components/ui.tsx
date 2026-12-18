import type { ReactNode, ButtonHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`surface-card ${className}`}>{children}</div>
}
export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="px-5 py-4 border-b border-[var(--border)] flex items-start justify-between gap-4">
      <div>
        <h3 className="font-semibold text-[var(--text-main)]">{title}</h3>
        {subtitle && <p className="text-sm text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white',
    secondary: 'bg-[var(--muted)] hover:bg-[var(--border)] text-[var(--foreground)]',
    danger: 'bg-red-600 hover:bg-red-700 text-white',
  }
  return <button className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50 ${styles[variant]} ${className}`} {...props}>{children}</button>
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
    <div className="surface-card-hover p-5 relative overflow-hidden">
      <div className="accent-bar" />
      <div className="flex items-start justify-between gap-4 pl-2">
        <div>
          <p className="text-sm text-[var(--text-secondary)]">{label}</p>
          <p className="text-2xl font-bold mt-2 text-[var(--text-main)]">{value}</p>
        </div>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${tint}`}>{icon}</div>
      </div>
    </div>
  )
}
export function Empty({ message }: { message: string }) {
  return <div className="py-12 text-center text-sm text-[var(--text-secondary)]">{message}</div>
}
export function Badge({ status }: { status: string }) {
  const s = status.toLowerCase()
  const cls = s.includes('approved') || s.includes('paid') || s.includes('active') || s.includes('open') || s.includes('completed')
    ? 'badge badge-green' : s.includes('reject') || s.includes('overdue') || s.includes('suspend') || s.includes('fail')
    ? 'badge badge-danger' : 'badge badge-neutral'
  return <span className={cls}>{status}</span>
}
