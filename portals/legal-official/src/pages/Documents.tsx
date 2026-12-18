import { useEffect, useState } from 'react'
import { Upload, FileText, Download } from 'lucide-react'
import { api, API_BASE, tokenStore } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function DocumentsPage() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [uploading, setUploading] = useState(false)

  const load = () => { setLoading(true); api.get<any>('/collaboration/documents').then(r => setItems(r.items || [])).catch(e => setError(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { void load() }, [])

  const upload = async (e: React.FormEvent) => {
    e.preventDefault(); if (!file) return
    setUploading(true); setError('')
    try {
      await api.upload('/collaboration/documents/upload', file, { title: title || file.name, visibility: 'internal', category: 'case_document' })
      setFile(null); setTitle(''); load()
    } catch (err: any) { setError(err.message) } finally { setUploading(false) }
  }

  const download = async (id: string, name: string) => {
    const token = tokenStore.get()
    const res = await fetch(`${API_BASE}/collaboration/documents/${id}/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) { setError('Download failed or access denied.'); return }
    const blob = await res.blob(); const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Records & Documents</h1><p className="page-subtitle">Secure document storage for case files, eOffice records, and libraries. Access is permission-controlled.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card>
        <CardHeader title="Upload document" subtitle="Files are stored privately and never exposed as public URLs." />
        <form onSubmit={upload} className="p-5 flex flex-col sm:flex-row gap-4 items-end">
          <div className="flex-1"><label className="form-label">Title</label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Document title" /></div>
          <div className="flex-1"><label className="form-label">File (PDF, image, DOCX, TXT)</label><input type="file" className="form-input" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
          <Button type="submit" disabled={uploading || !file}><Upload size={16} />{uploading ? 'Uploading...' : 'Upload'}</Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Documents" subtitle={`${items.length} document(s)`} />
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
            <th className="px-5 py-3 font-medium">Title</th><th className="px-5 py-3 font-medium">Category</th><th className="px-5 py-3 font-medium">Visibility</th><th className="px-5 py-3 font-medium">Size</th><th className="px-5 py-3 font-medium">Created</th><th className="px-5 py-3 font-medium">Action</th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6}><Empty message="Loading documents..." /></td></tr> :
             items.length === 0 ? <tr><td colSpan={6}><Empty message="No documents uploaded yet." /></td></tr> :
             items.map(d => (<tr key={d.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
              <td className="px-5 py-3 font-medium flex items-center gap-2"><FileText size={15} className="text-[var(--primary)]" />{d.title}</td>
              <td className="px-5 py-3 text-[var(--text-secondary)] capitalize">{(d.category || '—').replace('_',' ')}</td>
              <td className="px-5 py-3"><Badge status={d.visibility === 'client_visible' ? 'Published' : 'Internal'} /></td>
              <td className="px-5 py-3 text-[var(--text-secondary)]">{d.size_bytes ? `${Math.round(d.size_bytes/1024)} KB` : '—'}</td>
              <td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(d.created_at)}</td>
              <td className="px-5 py-3"><button onClick={() => download(d.id, d.title)} className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline font-medium"><Download size={14} />Download</button></td>
            </tr>))}
          </tbody>
        </table></div>
      </Card>
    </div>
  )
}
