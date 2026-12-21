import type { ReactNode } from "react"

interface PageHeaderProps {
  title: string
  subtitle?: string
  icon?: ReactNode
  actions?: ReactNode
}

/** Consistent page header used across every administrator module. */
export default function PageHeader({ title, subtitle, icon, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4 fade-in-up">
      <div className="flex items-start gap-3">
        {icon && (
          <span className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-green-tint text-primary">
            {icon}
          </span>
        )}
        <div>
          <h1 className="page-title flex items-center gap-2">{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  )
}
