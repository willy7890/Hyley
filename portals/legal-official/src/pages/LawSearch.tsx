import { useState } from 'react'
import { Search } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Input, Button, Empty } from '../components/ui'

export default function LawSearchPage() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const search = async (e: React.FormEvent) => {
    e.preventDefault(); if (q.trim().length < 2) return
    setLoading(true); setError('')
    try { setResults(await api.get<any[]>(`/law-search?q=${encodeURIComponent(q)}`)) }
    catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Law Search</h1><p className="page-subtitle">Search case records and legal references you are authorized to access.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Search" subtitle="Results are scoped to your institution and permissions." />
        <form onSubmit={search} className="p-5 flex gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search cases by title or description..." className="pl-9" />
          </div>
          <Button type="submit" disabled={loading}>{loading ? 'Searching...' : 'Search'}</Button>
        </form>
        <div className="px-5 pb-5 space-y-3">
          {results.length === 0 ? <Empty message="No results. Try a search term." /> : results.map(r => (
            <div key={r.id} className="p-4 rounded-lg border border-[var(--border)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-[var(--text-main)]">{r.title}</div>
                  <div className="text-sm text-[var(--primary)] mt-1">{r.case_number}</div>
                </div>
                <span className="badge badge-neutral">{r.status}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
