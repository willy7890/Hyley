/**
 * Typed API client shared by all web portals — talks ONLY to /api/v1.
 *
 * Local development talks to the local backend. Deployed builds default to the
 * production API (documented in DEPLOYMENT_ARCHITECTURE.md) and can always be
 * overridden at build time with VITE_API_BASE_URL.
 */
const env = ((import.meta as any).env || {}) as Record<string, any>
export const API_BASE: string = (
  env.VITE_API_BASE_URL ||
  (env.DEV ? "http://localhost:8000/api/v1" : "https://hyley.onrender.com/api/v1")
).replace(/\/+$/, "")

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

/**
 * Single-flight token refresh.
 *
 * The backend rotates refresh tokens (each one is single-use), so when several
 * requests 401 at once — access tokens last 15 minutes and pages fire parallel
 * calls — they must share ONE /auth/refresh request. Previously each request
 * refreshed independently: the winner rotated the token, the losers got 401
 * and unconditionally cleared localStorage, wiping the winner's fresh tokens
 * and logging the user out.
 */
let refreshInFlight: Promise<boolean> | null = null

function refreshTokensOnce(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight
  const attemptedRefresh = tokenStore.getRefresh()
  refreshInFlight = (async () => {
    if (!attemptedRefresh) return false
    try {
      const refreshed = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: attemptedRefresh }),
      })
      if (refreshed.ok) {
        const data = await refreshed.json()
        tokenStore.set(data.access_token, data.refresh_token)
        return true
      }
      // Genuinely rejected (revoked/expired): sign out — but only if nobody
      // (e.g. another tab) has since stored a newer refresh token.
      if ((refreshed.status === 401 || refreshed.status === 403) && tokenStore.getRefresh() === attemptedRefresh) {
        tokenStore.clear()
      }
      // Transient failures (5xx/network) keep the stored tokens so a later
      // request can retry the refresh instead of destroying the session.
      return false
    } catch {
      return false
    }
  })().finally(() => { refreshInFlight = null })
  return refreshInFlight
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

  // Credential endpoints must not trigger refresh-retry (a 401 there means bad
  // credentials, and retrying /auth/refresh itself would loop). /auth/me IS
  // refresh-eligible: an expired access token there is the normal trigger for
  // refreshing, and skipping it leaves callers to clear a still-valid session.
  const isCredentialPath =
    path === "/auth/login" || path === "/auth/login/mfa" ||
    path === "/auth/refresh" || path === "/auth/client/login" ||
    path === "/auth/otp/request" || path === "/auth/otp/verify" ||
    path === "/auth/client/otp/request"
  if (response.status === 401 && retry && !isCredentialPath && tokenStore.getRefresh()) {
    const tokenUsed = token as string | null
    if (await refreshTokensOnce()) {
      return request<T>(path, options, false)
    }
    // Another tab may have rotated the tokens while we waited: retry once
    // with whatever is currently stored if it differs from what we sent.
    const current = tokenStore.get()
    if (current && current !== tokenUsed) {
      return request<T>(path, options, false)
    }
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
      } else if (detail && typeof detail === 'object' && detail.message) {
        // Structured errors e.g. {code:"FEATURE_NOT_AVAILABLE", message:"...", upgrade_required:true}
        message = detail.message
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
