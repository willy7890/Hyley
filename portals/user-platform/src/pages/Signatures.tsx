import { useState } from 'react'
import { PenLine, RefreshCw, CheckCircle2, XCircle } from 'lucide-react'
import { api } from '@shared/api/client'
import { useApi, formatDate, statusClass } from '../useApi'

type SignatureRequest = {
  id: string
  document_id: string
  institution_id: string
  signer_email: string
  status: string
  signature_data?: string | null
  signed_at?: string | null
  created_at: string
}

export default function SignaturesPage({ canManage = false }: { canManage?: boolean }) {
  const requests = useApi<SignatureRequest[]>('/signatures')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  const act = async (id: string, action: 'sign' | 'decline') => {
    let value: string | undefined
    if (action === 'sign') {
      value = window.prompt('Type your full name to sign:') || undefined
    } else {
      value = window.prompt('Reason for declining:') || undefined
    }
    if (!value) return
    setBusy(id); setMessage('')
    try {
      const key = action === 'sign' ? 'signature_data' : 'reason'
      await api.post(`/signatures/${id}/${action}?${key}=${encodeURIComponent(value)}`)
      setMessage(action === 'sign' ? 'Document signed.' : 'Request declined.')
      await requests.reload()
    } catch (e: any) {
      setMessage(e?.message || 'Action failed')
    } finally { setBusy('') }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div>
        <h1 className="page-title">Electronic Signatures</h1>
        <p className="page-subtitle">Review signature requests, sign documents or decline with a reason.</p>
      </div>
      {message && <div className="rounded-lg border border-[var(--border)] bg-[var(--green-tint)] px-4 py-3 text-sm">{message}</div>}
      {requests.error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{requests.error}</div>}
      <div className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div><h3 className="font-semibold">Requests</h3><p className="page-subtitle">{requests.data?.length ?? 0} request(s)</p></div>
          <button onClick={() => void requests.reload()} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--muted)]"><RefreshCw size={14} /> Refresh</button>
        </div>
        {requests.loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">Loading requests…</div>
        ) : (requests.data || []).length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-secondary)]"><PenLine className="mx-auto mb-2 h-8 w-8" />No signature requests yet.</div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {(requests.data || []).map(r => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.signer_email}</div>
                  <div className="text-xs text-[var(--text-secondary)]">Document {r.document_id.slice(0, 8)} · {formatDate(r.created_at)}</div>
                  {r.signature_data && <div className="mt-1 text-xs text-[var(--text-secondary)]">Signed as: {r.signature_data}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={statusClass(r.status)}>{r.status}</span>
                  {(r.status === 'Pending' || r.status === 'Sent') && (
                    <>
                      <button disabled={!!busy} onClick={() => void act(r.id, 'sign')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"><CheckCircle2 size={14} /> Sign</button>
                      <button disabled={!!busy} onClick={() => void act(r.id, 'decline')} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--muted)] disabled:opacity-50"><XCircle size={14} /> Decline</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {canManage && <p className="text-xs text-[var(--text-secondary)]">Staff with the <code>signatures.manage</code> permission can create requests from the Records &amp; Documents page.</p>}
    </div>
  )
}
