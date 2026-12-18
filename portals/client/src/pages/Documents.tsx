import { useEffect, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { api, API_BASE, tokenStore } from '@shared/api/client'
import { Card, CardHeader, Empty } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function DocumentsPage() {
  const [items, setItems] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => { api.get<any>('/collaboration/documents').then(r => setItems(r.items || [])).catch(e => setError(e.message)) }, [])
  const download = async (id: string, name: string) => {
    const token = tokenStore.get()
    const res = await fetch(`${API_BASE}/collaboration/documents/${id}/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) { setError('Download not allowed or file missing.'); return }
    const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Documents</h1><p className="page-subtitle">Documents your institution has made available to you.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Available documents" subtitle="Only authorized, client-visible documents are shown." />
        <div className="divide-y divide-[var(--border)]">{items.length === 0 ? <Empty message="No documents available." /> : items.map(d => (<div key={d.id} className="px-5 py-4 flex items-center gap-4"><div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center"><FileText size={18} /></div><div className="flex-1 min-w-0"><div className="font-medium text-sm">{d.title}</div><div className="text-xs text-[var(--text-secondary)] mt-1">{formatDate(d.created_at)}</div></div><button onClick={() => void download(d.id, d.title)} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline"><Download size={14} />Download</button></div>))}</div>
      </Card>
    </div>
  )
}
