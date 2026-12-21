import { Server, RefreshCw, ShieldAlert } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useApi, formatDate, statusClass } from '@/api/useApi'
import type { Paged, AuditEntry, SecurityEvent } from '@/api/types'

export default function System() {
  const audit = useApi<Paged<AuditEntry>>('/admin/audit?size=100')
  const events = useApi<SecurityEvent[]>('/admin/security-events')

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="System & Security"
          subtitle="Append-only audit trail and security events across the platform."
          icon={<Server className="h-5 w-5" />}
          actions={<Button variant="outline" size="sm" onClick={() => { void audit.reload(); void events.reload() }}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
        />
        {(audit.error || events.error) && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{audit.error || events.error}</div>}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Audit entries', value: audit.data?.total ?? 0 },
            { label: 'Security events', value: events.data?.length ?? 0 },
            { label: 'High / critical', value: (events.data || []).filter(e => ['HIGH', 'CRITICAL'].includes(e.severity)).length },
          ].map(s => (
            <div key={s.label} className="surface-card p-5">
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <p className="mt-2 text-2xl font-bold">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="surface-card mb-6 overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}><h3 className="font-semibold">Audit log</h3><p className="page-subtitle">Every sensitive action is recorded and cannot be edited</p></div>
          {audit.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading audit log…</div>
          ) : (audit.data?.items.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No audit entries yet.</div>
          ) : (
            <div className="max-h-96 overflow-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['When', 'Action', 'Entity', 'IP', 'Note'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(audit.data?.items || []).map(a => (
                    <tr key={a.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(a.created_at)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-primary">{a.action}</td>
                      <td className="px-4 py-3 text-sm">{a.entity_type ? `${a.entity_type} ${a.entity_id?.slice(0, 8) || ''}` : '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{a.ip_address || '—'}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{a.purpose_note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4 text-destructive" /> Security events</h3>
            <p className="page-subtitle">Failed logins, rate limits and other security signals</p>
          </div>
          {events.loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading security events…</div>
          ) : (events.data || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No security events recorded.</div>
          ) : (
            <div className="max-h-96 overflow-auto">
              <table className="min-w-full divide-y" style={{ borderColor: 'var(--border)' }}>
                <thead style={{ backgroundColor: 'var(--muted-bg)' }}>
                  <tr>{['When', 'Event', 'Severity', 'IP', 'Details'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {(events.data || []).map(e => (
                    <tr key={e.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 text-sm text-muted-foreground">{formatDate(e.created_at)}</td>
                      <td className="px-4 py-3 text-sm font-medium">{e.event_type}</td>
                      <td className="px-4 py-3 text-sm"><span className={statusClass(e.severity)}>{e.severity}</span></td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{e.ip_address || '—'}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{e.details ? JSON.stringify(e.details) : '—'}</td>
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
