import { useState } from 'react'
import { ScrollText, RefreshCw, ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { Paged, AuditEntry, SecurityEvent } from '@/api/types'

export default function Audit() {
  const [page, setPage] = useState(1)
  const audit = useApi<Paged<AuditEntry>>(`/admin/audit?page=${page}&size=20`)
  const events = useApi<SecurityEvent[]>('/admin/security-events')

  const total = audit.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / 20))
  const highCritical = (events.data || []).filter((e) => ['HIGH', 'CRITICAL'].includes(String(e.severity).toUpperCase())).length

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Audit Logs"
          subtitle="Append-only administrative activity and security events for platform accountability."
          icon={<ScrollText className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => { void audit.reload(); void events.reload() }}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />

        {(audit.error || events.error) && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{audit.error || events.error}</div>}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Audit entries</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{total}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">Security events</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{events.data?.length ?? 0}</p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm text-muted-foreground">High / critical</p>
            <p className="mt-2 text-2xl font-bold" style={{ color: highCritical > 0 ? 'var(--destructive)' : 'var(--primary)' }}>{highCritical}</p>
          </div>
        </div>

        <div className="surface-card mb-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="font-semibold text-foreground">Audit trail</h3>
              <p className="page-subtitle">Every sensitive action is recorded and cannot be edited.</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Button>
              <span className="text-sm text-muted-foreground">{page} / {pages}</span>
              <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
          {audit.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading audit log…</div>
          ) : (audit.data?.items.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No audit entries yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['When', 'Action', 'Entity', 'IP address', 'Note'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(audit.data?.items || []).map((a) => (
                    <tr key={a.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">{formatDate(a.created_at)}</td>
                      <td className="px-4 py-3 text-sm font-medium" style={{ color: 'var(--primary)' }}>{a.action}</td>
                      <td className="px-4 py-3 text-sm text-foreground">{a.entity_type ? `${a.entity_type}${a.entity_id ? ` · ${a.entity_id.slice(0, 8)}` : ''}` : '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{a.ip_address || '—'}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground max-w-[320px] truncate">{a.purpose_note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="flex items-center gap-2 font-semibold text-foreground"><ShieldAlert className="h-4 w-4" style={{ color: 'var(--destructive)' }} /> Security events</h3>
            <p className="page-subtitle">Failed logins, rate limits and other security signals.</p>
          </div>
          {events.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading security events…</div>
          ) : (events.data || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No security events recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['When', 'Event', 'Severity', 'IP address', 'Details'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(events.data || []).map((e) => (
                    <tr key={e.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">{formatDate(e.created_at)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-foreground">{e.event_type}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(e.severity)}>{e.severity}</span></td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{e.ip_address || '—'}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground max-w-[320px] truncate">{e.details ? JSON.stringify(e.details) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
