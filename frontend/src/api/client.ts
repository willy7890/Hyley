export const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'

const TOKEN_KEY = 'court_access_token'
const REFRESH_KEY = 'court_refresh_token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (access: string, refresh?: string) => { localStorage.setItem(TOKEN_KEY, access); if (refresh) localStorage.setItem(REFRESH_KEY, refresh) },
  clear: () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY) },
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers: Record<string, string> = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string,string> || {}),
  }
  const hasExplicitAuthorization = Boolean(headers.Authorization)
  const token = tokenStore.get()
  if (token && !hasExplicitAuthorization) headers['Authorization'] = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch (err) {
    console.error('[API] Network request failed', { path, base: API_BASE, err })
    throw new Error('Unable to connect to the server. Please confirm the backend is running and try again.')
  }

  if (res.status === 401 && retry && !hasExplicitAuthorization && tokenStore.getRefresh()) {
    const refreshed = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: tokenStore.getRefresh() }),
    })
    if (refreshed.ok) {
      const data = await refreshed.json()
      tokenStore.set(data.access_token, data.refresh_token)
      return api<T>(path, options, false)
    }
    tokenStore.clear()
    window.location.href = '/login'
    throw new Error('Session expired. Please sign in again.')
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const b = await res.json()
      const d = b?.detail
      if (typeof d === 'string') msg = d
      else if (Array.isArray(d)) msg = d.map((x: any) => x?.msg || x?.message || JSON.stringify(x)).join('; ')
      else if (d && typeof d === 'object' && typeof d.message === 'string') msg = d.message
      else msg = b?.error?.message || msg
    } catch {}
    if (res.status === 401 && !hasExplicitAuthorization) { tokenStore.clear(); if (window.location.pathname !== '/login') window.location.href = '/login' }
    throw new Error(msg)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}
