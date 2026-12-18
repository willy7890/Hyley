import { useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Input, Button, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function TrackerPage() {
  const [caseId, setCaseId] = useState('')
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const load = async (e: React.FormEvent) => {
    e.preventDefault(); if (!caseId) return
    setLoading(true); setError(''); setData(null)
    try { setData(await api.get<any>(`/cases/${caseId}/tracker`)) }
    catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Case Tracker</h1><p className="page-subtitle">Track published case progress. Clients see only published updates.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Track a case" subtitle="Enter the case ID (UUID) to view its published tracker." />
        <form onSubmit={load} className="p-5 flex gap-3">
          <div className="relative flex-1"><MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" /><Input value={caseId} onChange={e => setCaseId(e.target.value)} placeholder="Case UUID" className="pl-9" /></div>
          <Button type="submit" disabled={loading}><Search size={16} />{loading ? 'Loading...' : 'Track'}</Button>
        </form>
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
