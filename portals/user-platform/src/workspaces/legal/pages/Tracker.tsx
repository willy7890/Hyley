import { useEffect, useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function TrackerPage() {
  const [cases, setCases] = useState<any[]>([])
  const [caseId, setCaseId] = useState('')
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api.get<any>('/cases').then(r => setCases(r.items || [])).catch(() => {})
  }, [])

  const load = async (id?: string) => {
    const target = id ?? caseId
    if (!target) return
    setCaseId(target)
    setLoading(true); setError(''); setData(null)
    try { setData(await api.get<any>(`/cases/${target}/tracker`)) }
    catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Case Tracker</h1><p className="page-subtitle">Track published case progress. Clients see only published updates.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Track a case" subtitle="Select a case to view its published tracker." />
        <div className="p-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
            <select value={caseId} onChange={e => setCaseId(e.target.value)} className="form-input pl-9 w-full">
              <option value="">Select a case…</option>
              {cases.map(c => <option key={c.id} value={c.id}>{c.case_number} — {c.title}</option>)}
            </select>
          </div>
          <Button type="button" onClick={() => void load()} disabled={loading || !caseId}><Search size={16} />{loading ? 'Loading...' : 'Track'}</Button>
        </div>
      </Card>
      {data && <Card>
        <CardHeader title={data.title} subtitle={`${data.case_number} • ${data.status}`} />
        <div className="p-5 space-y-4">
          {data.updates?.length === 0 ? <Empty message="No published updates yet." /> : data.updates.map((u: any, i: number) => (
            <div key={i} className="flex gap-4">
              <div className="flex flex-col items-center"><div className="w-3 h-3 rounded-full bg-[var(--primary)] mt-1.5" /><div className="w-px flex-1 bg-[var(--border)]" /></div>
              <div className="pb-4">
                <div className="font-medium text-[var(--text-main)]">{u.title || 'Update'}</div>
                <div className="text-sm text-[var(--text-secondary)] mt-1">{u.content}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-2">{formatDate(u.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>}
    </div>
  )
}
