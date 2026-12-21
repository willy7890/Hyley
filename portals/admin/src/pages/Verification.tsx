import { useEffect, useState } from 'react'
import { ShieldCheck, RefreshCw, CheckCircle2, XCircle, AlertCircle, FileCheck2 } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { api } from '@/api/client'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { Institution, VerificationDoc, Paged } from '@/api/types'

const PENDING = ['Draft', 'Pending Verification', 'Under Review', 'More Information Required']
const DOC_LABELS: Record<string, string> = {
  business_licence: 'Business Licence',
  nin: 'NIN Identification',
  certificate_of_incorporation: 'Certificate of Incorporation',
}

export default function Verification() {
  const institutions = useApi<Paged<Institution>>('/institutions?size=100')
  const [selected, setSelected] = useState<string | null>(null)
  const [docs, setDocs] = useState<VerificationDoc[]>([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [docsError, setDocsError] = useState('')
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  const list = institutions.data?.items ?? []
  const shown = filter === 'pending' ? list.filter(i => PENDING.includes(i.status)) : list

  useEffect(() => {
    if (!selected) { setDocs([]); return }
    let alive = true
    const load = async () => {
      setDocsLoading(true); setDocsError('')
      try {
        const result = await api<VerificationDoc[]>(`/institutions/${selected}/documents`)
        if (alive) setDocs(result)
      } catch (e: any) {
        if (alive) setDocsError(e?.message || 'Failed to load documents')
      } finally {
        if (alive) setDocsLoading(false)
      }
    }
    void load()
    return () => { alive = false }
  }, [selected])

  const actOnDoc = async (doc: VerificationDoc, action: 'approve' | 'reject' | 'request_info') => {
    let reason: string | undefined
    if (action !== 'approve') {
      reason = window.prompt(action === 'reject' ? 'Reason for rejection:' : 'What information is required?') || undefined
      if (!reason) return
    }
    setBusy(doc.id); setMessage('')
    try {
      await api(`/verification/documents/${doc.id}`, {
        method: 'POST', body: JSON.stringify({ action, reason }),
      })
      setMessage(`${DOC_LABELS[doc.document_type] || doc.document_type}: ${action.replace('_', ' ')}d.`)
      const [d, inst] = await Promise.all([
        api<VerificationDoc[]>(`/institutions/${selected}/documents`),
        api<Paged<Institution>>('/institutions?size=100'),
      ])
      setDocs(d)
      institutions.setData(inst)
    } catch (e: any) {
      setMessage(e?.message || 'Action failed')
    } finally { setBusy('') }
  }

  const setInstitutionStatus = async (id: string, status: string) => {
    setBusy(id); setMessage('')
    try {
      await api(`/institutions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMessage(`Institution status set to ${status}.`)
      await institutions.reload()
    } catch (e: any) {
      setMessage(e?.message || 'Failed to update status')
    } finally { setBusy('') }
  }

  const suspendInstitution = async (id: string) => {
    const reason = window.prompt('Reason for suspension (optional):') || undefined
    setBusy(id); setMessage('')
    try {
      await api(`/institutions/${id}/suspend${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`, { method: 'POST' })
      setMessage('Institution suspended.')
      await institutions.reload()
    } catch (e: any) {
      setMessage(e?.message || 'Failed to suspend institution')
    } finally { setBusy('') }
  }

  const restoreInstitution = async (id: string) => {
    setBusy(id); setMessage('')
    try {
      await api(`/institutions/${id}/restore`, { method: 'POST' })
      setMessage('Institution restored.')
      await institutions.reload()
    } catch (e: any) {
      setMessage(e?.message || 'Failed to restore institution')
    } finally { setBusy('') }
  }

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Institution Verification"
          subtitle="Review registrations and supporting documents, then approve or request more information."
          icon={<ShieldCheck className="h-5 w-5" />}
          actions={
            <Button variant="outline" size="sm" onClick={() => void institutions.reload()}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
          }
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm text-foreground">{message}</div>}
        {institutions.error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{institutions.error}</div>}

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Registration queue */}
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h3 className="font-semibold">Registration queue</h3>
                <p className="page-subtitle">{shown.length} institution(s)</p>
              </div>
              <select className="form-input w-40" value={filter} onChange={e => setFilter(e.target.value as any)}>
                <option value="pending">Pending only</option>
                <option value="all">All institutions</option>
              </select>
            </div>
            {institutions.loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading registrations…</div>
            ) : shown.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-primary" />
                No pending registrations. Everything is reviewed.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {shown.map(inst => (
                  <button
                    key={inst.id}
                    onClick={() => { setSelected(inst.id); setMessage('') }}
                    className={`block w-full px-5 py-4 text-left transition hover:bg-accent/40 ${selected === inst.id ? 'bg-accent/50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{inst.name}</div>
                        <div className="mt-1 text-xs text-muted-foreground">CRN {inst.crn} · {inst.email || 'no email'} · {formatDate(inst.created_at)}</div>
                      </div>
                      <span className={statusClass(inst.status)}>{inst.status}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Review panel */}
          <div className="surface-card overflow-hidden">
            <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
              <h3 className="font-semibold">Review panel</h3>
              <p className="page-subtitle">
                {selected ? 'Verify documents or set the institution status directly.' : 'Select a registration from the queue.'}
              </p>
            </div>
            {!selected ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <FileCheck2 className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                Choose an institution to see its verification documents.
              </div>
            ) : (
              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" disabled={!!busy} onClick={() => void setInstitutionStatus(selected, 'Approved')}>
                    <CheckCircle2 className="h-4 w-4" /> Approve institution
                  </Button>
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void setInstitutionStatus(selected, 'Under Review')}>Under review</Button>
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void setInstitutionStatus(selected, 'More Information Required')}><AlertCircle className="h-4 w-4" /> Need info</Button>
                  <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => void setInstitutionStatus(selected, 'Rejected')}><XCircle className="h-4 w-4" /> Reject</Button>
                  {(() => { const inst = (institutions.data?.items || []).find(i => i.id === selected); const isSuspended = inst?.status === 'Suspended'; return isSuspended ? (
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void restoreInstitution(selected!)}>Restore</Button>
                  ) : (
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void suspendInstitution(selected!)}>Suspend</Button>
                  ); })()}
                </div>

                <div>
                  <h4 className="mb-3 text-sm font-semibold">Verification documents</h4>
                  {docsError && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{docsError}</div>}
                  {docsLoading ? (
                    <div className="py-6 text-center text-sm text-muted-foreground">Loading documents…</div>
                  ) : docs.length === 0 ? (
                    <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground" style={{ borderColor: 'var(--border)' }}>
                      No documents submitted yet. You can still set the status using the buttons above.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {docs.map(doc => (
                        <div key={doc.id} className="rounded-lg border p-4" style={{ borderColor: 'var(--border)' }}>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="font-medium">{DOC_LABELS[doc.document_type] || doc.document_type}</div>
                              <div className="mt-1 text-xs text-muted-foreground">{doc.file_name || 'file'} · {formatDate(doc.created_at)}</div>
                            </div>
                            <span className={statusClass(doc.status)}>{doc.status}</span>
                          </div>
                          {doc.rejection_reason && <p className="mt-2 text-xs text-muted-foreground">Reason: {doc.rejection_reason}</p>}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button size="sm" disabled={!!busy} onClick={() => void actOnDoc(doc, 'approve')}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void actOnDoc(doc, 'request_info')}>Request info</Button>
                            <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => void actOnDoc(doc, 'reject')}>Reject</Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
