// Local development talks to the local backend; deployed builds default to the
// production API. Override at build time with VITE_API_BASE_URL.
const env = ((import.meta as any).env || {}) as Record<string, any>
export const API_BASE: string =
  env.VITE_API_BASE_URL ||
  (env.DEV ? 'http://localhost:8000/api/v1' : 'https://hyley.onrender.com/api/v1')

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

const TOKEN_KEY = 'court_access_token'
const REFRESH_KEY = 'court_refresh_token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (access: string, refresh?: string) => { localStorage.setItem(TOKEN_KEY, access); if (refresh) localStorage.setItem(REFRESH_KEY, refresh) },
  clear: () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY) },
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as Record<string,string> || {}) }
  const token = tokenStore.get()
  if (token) headers['Authorization'] = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch (err) {
    console.error('[API] Network request failed', { path, base: API_BASE, err })
    throw new ApiError(0, 'Unable to connect to the server. Please confirm the backend is running and try again.')
  }

  if (res.status === 401 && retry && tokenStore.getRefresh()) {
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
    window.location.href = '/admin/login'
    throw new ApiError(401, 'Session expired. Please sign in again.')
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const b = await res.json()
      const d = b?.detail
      if (typeof d === 'string') msg = d
      else if (Array.isArray(d)) msg = d.map((x: any) => x?.msg || x?.message || JSON.stringify(x)).join('; ')
      else msg = b?.error?.message || msg
    } catch {}
    if (res.status === 401) { tokenStore.clear(); if (window.location.pathname !== '/admin/login') window.location.href = '/admin/login' }
    throw new ApiError(res.status, msg)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}
