import { useCallback, useEffect, useState } from 'react'
import { api } from '@shared/api/client'

export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try { setData(await api.get<T>(path)) }
    catch (e: any) { setError(e?.message || 'Failed to load data') }
    finally { setLoading(false) }
  }, [path])
  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload }
}

export function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

export function statusClass(status: string): string {
  const s = status.toLowerCase()
  if (['approved', 'active', 'paid', 'completed', 'signed', 'read'].includes(s)) return 'badge badge-green'
  if (['rejected', 'suspended', 'critical', 'high', 'declined'].includes(s)) return 'badge badge-danger'
  return 'badge badge-neutral'
}
