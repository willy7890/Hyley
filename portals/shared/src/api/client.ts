/** Typed API client shared by all web portals — talks ONLY to /api/v1. */

export const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message)
    this.name = "ApiError"
  }
}

const TOKEN_KEY = "court_access_token"
const REFRESH_KEY = "court_refresh_token"

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (access: string, refresh?: string) => {
    localStorage.setItem(TOKEN_KEY, access)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
}

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  }
  const token = tokenStore.get()
  if (token) headers["Authorization"] = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch (err) {
    console.error('[API] Network request failed', { path, base: API_BASE, err })
    throw new ApiError(0, 'Unable to connect to the server. Please check your connection and try again.')
  }

  if (response.status === 401 && retry && tokenStore.getRefresh()) {
    const refreshed = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: tokenStore.getRefresh() }),
    })
    if (refreshed.ok) {
      const data = await refreshed.json()
      tokenStore.set(data.access_token, data.refresh_token)
      return request<T>(path, options, false)
    }
    tokenStore.clear()
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    let details: unknown
    try {
      const body = await response.json()
      const detail = body?.detail
      if (typeof detail === 'string') message = detail
      else if (Array.isArray(detail)) {
        message = detail.map((d: any) => d?.msg || d?.message || JSON.stringify(d)).join('; ')
      } else if (body?.error?.message) message = body.error.message
      details = body
    } catch { /* non-JSON error */ }
    throw new ApiError(response.status, String(message), details)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  upload: async <T>(path: string, file: File | null, extra: Record<string, string> = {}) => {
    const form = new FormData()
    if (file) form.append("file", file)
    Object.entries(extra).forEach(([key, value]) => form.append(key, value))
    const headers: Record<string, string> = {}
    const token = tokenStore.get()
    if (token) headers["Authorization"] = `Bearer ${token}`
    const response = await fetch(`${API_BASE}${path}`, { method: "POST", headers, body: form })
    if (!response.ok) {
      let message = `Upload failed (${response.status})`
      let details: unknown
      try {
        const body = await response.json()
        const detail = body?.detail
        if (typeof detail === 'string') message = detail
        else if (detail && typeof detail === 'object' && detail.message) message = detail.message
        else if (Array.isArray(detail)) message = detail.map((d: any) => d?.msg || d?.message || JSON.stringify(d)).join('; ')
        details = body
      } catch { /* non-JSON error */ }
      throw new ApiError(response.status, String(message), details)
    }
    return response.json() as Promise<T>
  },
}

export interface Page<T> { items: T[]; total: number; page: number; size: number }
