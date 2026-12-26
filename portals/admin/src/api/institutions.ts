import { api } from './client'

export interface Institution {
  id: string
  name: string
  crn: string
  status: string
  subscription_tier?: string
  email?: string | null
  phone?: string | null
  admin_password?: string
  created_at?: string
}

export async function getInstitutions(): Promise<Institution[]> {
  const res = await api<{ items: Institution[] }>('/institutions?size=100')
  return res.items || []
}

export async function createInstitution(data: Partial<Institution>): Promise<Institution> {
  return api<Institution>('/institutions/register', { method: 'POST', body: JSON.stringify(data) })
}

export async function updateInstitution(id: string, data: Partial<Institution>): Promise<Institution> {
  return api<Institution>(`/institutions/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

/** There is no delete endpoint by design — suspension revokes access instead. */
export async function suspendInstitution(id: string): Promise<Institution> {
  return updateInstitution(id, { status: 'Suspended' })
}
