/** Shared shapes used by the administrator pages (all backed by /api/v1). */

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  size: number
}

export interface Institution {
  id: string
  name: string
  crn: string
  status: string
  subscription_tier: string
  email?: string | null
  phone?: string | null
  created_at: string
}

export interface VerificationDoc {
  id: string
  institution_id: string
  document_type: string
  file_name?: string | null
  status: string
  rejection_reason?: string | null
  verified_at?: string | null
  created_at: string
}

export interface AdminUser {
  id: string
  email: string
  full_name: string
  is_active: boolean
  crn?: string | null
}

export interface Role {
  id: string
  name: string
  code: string
  permissions: string[]
}

export interface Invoice {
  id: string
  institution_id: string
  number: string
  amount: number | string
  currency: string
  status: string
  description?: string | null
  issued_at: string
  due_at?: string | null
}

export interface LedgerEntry {
  id: string
  institution_id: string
  kind: string
  direction: string
  amount: number | string
  reference_type?: string | null
  description?: string | null
  created_at: string
}

export interface Plan {
  id: string
  code: string
  name: string
  price_monthly: number | string | null
  price_monthly_custom?: boolean
  currency?: string
  features: Record<string, boolean | string | number>
  limits: Record<string, number>
}

export interface Subscription {
  plan: string
  status: string
  limits: Record<string, number>
  current_period_end?: string | null
}

export interface SupportTicket {
  id: string
  institution_id?: string | null
  requester_id: string
  subject: string
  category: string
  priority: string
  status: string
  created_at: string
  resolved_at?: string | null
}

export interface AppNotification {
  id: string
  title: string
  body: string
  type: string
  is_read: boolean
  created_at: string
}

export interface AuditEntry {
  id: string
  actor_id?: string | null
  institution_id?: string | null
  action: string
  entity_type?: string | null
  entity_id?: string | null
  ip_address?: string | null
  purpose_note?: string | null
  created_at: string
}

export interface SecurityEvent {
  id: string
  event_type: string
  user_id?: string | null
  institution_id?: string | null
  severity: string
  details?: Record<string, unknown> | null
  ip_address?: string | null
  created_at: string
}
