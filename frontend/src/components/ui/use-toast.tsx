import { useState, useCallback } from "react"
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from "lucide-react"

export type ToastType = "default" | "success" | "error" | "warning" | "info"

export interface Toast {
  id: string
  title: string
  description?: string
  type: ToastType
  duration?: number
}

const ICONS = {
  default: Info,
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
}

const ACCENTS = {
  default: "var(--primary)",
  success: "var(--primary)",
  error: "var(--destructive)",
  warning: "var(--warning)",
  info: "var(--info)",
}

/** Hook-based toast state. Call `useToast()` inside a component. */
export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([])

  const toast = useCallback(({ title, description, type = "default", duration = 5000 }: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2, 11)
    setToasts((prev) => [...prev, { id, title, description, type, duration }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration)
    return id
  }, [])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return { toast, toasts, dismiss }
}

/** Toast viewport — render at the app root. */
export function ToastViewport({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => {
        const Icon = ICONS[t.type]
        return (
          <div key={t.id} className="surface-card pointer-events-auto flex gap-3 p-4 shadow-lg fade-in-up">
            <span className="mt-0.5" style={{ color: ACCENTS[t.type] }}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>}
            </div>
            <button onClick={() => onDismiss(t.id)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
