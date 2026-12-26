import { useCallback, useEffect, useState } from 'react'
import { api, tokenStore } from '@shared/api/client'

export type Me = {
  id: string
  email: string
  full_name?: string
  roles: string[]
  institution_ids?: string[]
  is_superadmin?: boolean
}

export const STAFF_ROLES = [
  'INSTITUTION_ADMIN',
  'MANAGING_PARTNER',
  'ASSOCIATE_ADVOCATE',
  'LEGAL_OFFICER',
  'RECEPTIONIST',
  'ACCOUNTANT',
] as const

const SYSTEM_ADMIN_ROLES = new Set([
  'SUPER_ADMIN',
  'SYSTEM_ADMIN',
  'PLATFORM_ADMIN',
  'ADMIN',
])

export function isClientUser(me: Me | null | undefined): boolean {
  if (!me) return false
  return (me.roles || []).includes('CLIENT')
}

export function isStaffUser(me: Me | null | undefined): boolean {
  if (!me) return false
  return (me.roles || []).some((r) => (STAFF_ROLES as readonly string[]).includes(r))
}

export function isSystemAdmin(me: Me | null | undefined): boolean {
  if (!me) return false
  if (me.is_superadmin) return true
  return (me.roles || []).some((r) => SYSTEM_ADMIN_ROLES.has(r))
}

export function workspaceFor(me: Me | null | undefined): 'client' | 'legal' | null {
  if (!me) return null
  // One workspace for everyone: staff duties take priority, then client access.
  // The authorized administrator also keeps full access to the normal product.
  if (isStaffUser(me)) return 'legal'
  if (isClientUser(me)) return 'client'
  if (isSystemAdmin(me)) return 'legal'
  return null
}

export function adminPortalUrl(): string {
  // Same-origin /admin in every environment (dev server proxies it to the
  // admin app; production serves the assembled admin build there). An
  // explicit VITE_ADMIN_URL overrides for separately deployed origins.
  return (import.meta as any).env?.VITE_ADMIN_URL || '/admin'
}

export function useSession() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null)
      setLoading(false)
      return null
    }
    setLoading(true)
    setError(null)
    try {
      const data = await api.get<Me>('/auth/me')
      setMe(data)
      return data
    } catch (err: any) {
      const status = Number(err?.status || 0)
      // Only a genuinely invalid session signs the user out. Network and
      // server errors keep the stored session so the user can retry.
      if (status === 401 || status === 403) {
        tokenStore.clear()
        setMe(null)
      } else {
        setError('We could not reach the Hyley server. Your session is still saved.')
      }
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const logout = useCallback(() => {
    tokenStore.clear()
    setMe(null)
  }, [])

  return { me, loading, error, hasSession: Boolean(tokenStore.get()), refresh, logout, setMe }
}

export function friendlyAuthError(err: any): string {
  const msg = String(err?.message || '')
  const status = Number(err?.status || 0)
  if (!msg || msg === 'Failed to fetch' || status === 0)
    return 'Unable to connect to the server. Please check your internet connection and try again.'
  if (status === 401 || /invalid.*(password|credential|otp|code|crn)/i.test(msg))
    return 'The details you entered are incorrect. Please check and try again.'
  const code = String((err?.details as any)?.detail?.code || (err?.details as any)?.code || '')
  if (code === 'ACCOUNT_PENDING_VERIFICATION' || code === 'NO_ROLE_ASSIGNED' || /pending verification|not yet active/i.test(msg))
    return 'Your institution registration is pending verification. Your administrator account activates once the institution is approved — please sign in again after approval.'
  if (status === 423 || /inactiv|suspend|disabled|deactivat/i.test(msg))
    return 'Your account is currently disabled or suspended. Please contact support.'
  if (status === 403) {
    // Auth endpoints return safe, deliberate reasons (e.g. "Account inactive");
    // show the backend reason instead of masking it behind a generic message.
    return msg && msg.length <= 160 ? msg : 'Your account is not authorized to sign in here.'
  }
  if (/approv|pending/i.test(msg)) return 'Your account is awaiting approval.'
  if (/expired/i.test(msg)) return 'This code has expired. Please request a new one.'
  if (status === 429 || /rate|too many/i.test(msg)) return 'Too many attempts. Please wait a moment and try again.'
  if (status === 409 || /already exists|duplicate/i.test(msg)) return 'An account with these details already exists.'
  if (msg.length > 200) return 'Something went wrong. Please try again.'
  return msg || 'Something went wrong. Please try again.'
}
