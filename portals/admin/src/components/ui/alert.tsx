import type { ReactNode } from "react"
import { Info, AlertTriangle, CheckCircle2, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"

interface AlertProps {
  className?: string
  variant?: "default" | "destructive" | "info" | "success"
  title?: string
  children: ReactNode
}

const ICONS = {
  default: Info,
  info: Info,
  success: CheckCircle2,
  destructive: XCircle,
}

export function Alert({ className, variant = "default", title, children }: AlertProps) {
  const Icon = ICONS[variant]
  const styles = {
    default: "bg-muted text-foreground",
    info: "bg-green-tint text-accent-foreground",
    success: "bg-green-tint text-accent-foreground",
    destructive: "bg-destructive/10 text-destructive",
  }

  return (
    <div className={cn("flex gap-3 rounded-lg border p-4", styles[variant], className)} style={{ borderColor: "var(--border)" }}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        {title && <p className="text-sm font-semibold">{title}</p>}
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  )
}
