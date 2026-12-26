import { useCallback, useEffect, useState } from 'react'
import { api } from './client'

/** Tiny fetch helper so every admin module gets loading / error / reload for free. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!path) { setLoading(false); return }
    setLoading(true)
    setError('')
    try {
      setData(await api<T>(path))
    } catch (e: any) {
      setError(e?.message || 'Failed to load data')
    } finally {
      setLoading(false)
    }
  }, [path])

  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload, setData }
}

export function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

export function statusClass(status: string): string {
  const s = status.toLowerCase()
  if (['approved', 'active', 'paid', 'completed', 'read'].includes(s)) return 'badge badge-green'
  if (['rejected', 'suspended', 'critical', 'high', 'failed'].includes(s)) return 'badge badge-danger'
  return 'badge badge-neutral'
}
