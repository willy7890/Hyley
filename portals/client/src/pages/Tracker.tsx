import { useEffect, useState } from 'react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function TrackerPage() {
  const [cases, setCases] = useState<any[]>([])
  const [selected, setSelected] = useState('')
  const [tracker, setTracker] = useState<any>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get<any[]>('/clients/me/cases').then(setCases).catch(e => setError(e.message)) }, [])
  const load = async (id: string) => {
    setSelected(id); setError(''); setTracker(null)
    try { setTracker(await api.get<any>(`/cases/${id}/tracker`)) } catch (e: any) { setError(e.message) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Case Tracker</h1><p className="page-subtitle">Published progress updates for your cases.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardHeader title="Your cases" subtitle="Select a case" />
          <div className="p-3 space-y-2">
            {cases.length === 0 ? <Empty message="No cases." /> : cases.map(c => (
              <button key={c.id} onClick={() => void load(c.id)} className={`w-full text-left p-3 rounded-lg border ${selected===c.id?'border-[var(--primary)] bg-[var(--green-tint)] dark:bg-[var(--green-tint)]':'border-[var(--border)] hover:bg-[var(--muted)]'}`}>
                <div className="font-medium text-sm">{c.title}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">{c.case_number}</div>
              </button>
            ))}
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={tracker?.title || 'Published updates'} subtitle={tracker ? `${tracker.case_number} • ${tracker.status}` : 'Select a case to see progress'} />
          <div className="p-5 space-y-4">
            {!tracker ? <Empty message="Choose a case to view published updates." /> : tracker.updates?.length === 0 ? <Empty message="No published updates yet." /> : tracker.updates.map((u: any, i: number) => (
              <div key={i} className="flex gap-4"><div className="flex flex-col items-center"><div className="w-3 h-3 rounded-full bg-[var(--primary)] mt-1.5" /><div className="w-px flex-1 bg-[var(--border)]" /></div><div className="pb-4"><div className="font-medium">{u.title || 'Update'}</div><div className="text-sm text-[var(--text-secondary)] mt-1">{u.content}</div><div className="text-xs text-[var(--text-secondary)] mt-2">{formatDate(u.created_at)}</div></div></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
