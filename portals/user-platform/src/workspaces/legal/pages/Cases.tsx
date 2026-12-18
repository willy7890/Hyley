import { useEffect, useState } from 'react'
import { Plus, Briefcase } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Select, Textarea, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function CasesPage() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', category: 'litigation', client_id: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = () => { setLoading(true); api.get<any>('/cases').then(r => setItems(r.items || [])).catch(e => setError(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { void load() }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      const payload: any = { title: form.title, description: form.description, category: form.category }
      const clientId = form.client_id.trim()
      if (clientId) {
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        if (!uuid.test(clientId)) throw new Error('Client ID must be a valid UUID (leave empty if not linking a client).')
        payload.client_id = clientId
      }
      await api.post('/cases', payload)
      setForm({ title: '', description: '', category: 'litigation', client_id: '' }); setShow(false); load()
    } catch (err: any) { setError(err.message) } finally { setSaving(false) }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="page-title">Cases</h1>
          <p className="page-subtitle">Register and manage litigation and non-litigation cases. CRN is generated per case.</p>
        </div>
        <Button onClick={() => setShow(v => !v)}><Plus size={16} /> New case</Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {show && (
        <Card>
          <CardHeader title="Register case" subtitle="A case reference number (CRN) will be generated." />
          <form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2"><label className="form-label">Case title</label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
            <div><label className="form-label">Category</label>
              <Select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                <option value="litigation">Litigation</option>
                <option value="non_litigation">Non-litigation</option>
              </Select>
            </div>
            <div><label className="form-label">Client ID (optional)</label><Input value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} placeholder="Client UUID" /></div>
            <div className="md:col-span-2"><label className="form-label">Description</label><Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
            <div className="md:col-span-2 flex gap-3"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create case'}</Button><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Case register" subtitle={`${items.length} case(s)`} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
              <th className="px-5 py-3 font-medium">CRN</th><th className="px-5 py-3 font-medium">Title</th>
              <th className="px-5 py-3 font-medium">Category</th><th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Created</th>
            </tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5}><Empty message="Loading cases..." /></td></tr> :
               items.length === 0 ? <tr><td colSpan={5}><Empty message="No cases registered yet." /></td></tr> :
               items.map(c => (
                <tr key={c.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
                  <td className="px-5 py-3 font-medium text-[var(--primary)] flex items-center gap-2"><Briefcase size={14} />{c.case_number}</td>
                  <td className="px-5 py-3">{c.title}</td>
                  <td className="px-5 py-3 capitalize text-[var(--text-secondary)]">{c.category?.replace('_',' ')}</td>
                  <td className="px-5 py-3"><Badge status={c.status} /></td>
                  <td className="px-5 py-3 text-[var(--text-secondary)]">{formatDate(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
