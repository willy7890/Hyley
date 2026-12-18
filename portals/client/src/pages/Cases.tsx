import { useEffect, useState } from 'react'
import { Briefcase } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function CasesPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => { api.get<any[]>('/clients/me/cases').then(setItems).catch(e => setError(e.message)) }, [])
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">My Cases</h1><p className="page-subtitle">Cases registered for you by your legal institution.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Case registry" subtitle={`${items.length} case(s)`} />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
            <th className="px-5 py-3 font-medium">CRN</th><th className="px-5 py-3 font-medium">Title</th><th className="px-5 py-3 font-medium">Category</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Opened</th>
          </tr></thead>
          <tbody>
            {items.length === 0 ? <tr><td colSpan={5}><Empty message="No cases are linked to your account yet." /></td></tr> : items.map(c => (
              <tr key={c.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
                <td className="px-5 py-3 font-medium text-[var(--primary)] flex items-center gap-2"><Briefcase size={14} />{c.case_number}</td>
                <td className="px-5 py-3">{c.title}</td>
                <td className="px-5 py-3 capitalize text-[var(--text-secondary)]">{(c.category || '').replace('_',' ')}</td>
                <td className="px-5 py-3"><Badge status={c.status} /></td>
                <td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(c.opened_at || c.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
    </div>
  )
}
