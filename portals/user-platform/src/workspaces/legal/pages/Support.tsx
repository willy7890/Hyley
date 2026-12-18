import { useEffect, useState } from 'react'
import { Plus, LifeBuoy } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Textarea, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function SupportPage() {
  const [items, setItems] = useState<any[]>([])
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ subject: '', category: 'general', priority: 'Medium', description: '' })
  const load = () => api.get<any[]>('/support/tickets').then(setItems).catch(e => setError(e.message))
  useEffect(() => { void load() }, [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    try { await api.post('/support/tickets', form); setShow(false); setForm({ subject: '', category: 'general', priority: 'Medium', description: '' }); load() }
    catch (err: any) { setError(err.message) }
  }
  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div><h1 className="page-title">Support</h1><p className="page-subtitle">Create support tickets and track resolutions.</p></div>
        <Button onClick={() => setShow(v => !v)}><Plus size={16} /> New ticket</Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {show && <Card><CardHeader title="Create support ticket" /><form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className="form-label">Subject</label><Input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} required /></div>
        <div><label className="form-label">Category</label><Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
        <div><label className="form-label">Priority</label><Input value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} /></div>
        <div className="md:col-span-2"><label className="form-label">Description</label><Textarea rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required /></div>
        <div className="md:col-span-2"><Button type="submit">Submit ticket</Button></div>
      </form></Card>}
      <Card><CardHeader title="My tickets" /><div className="p-5 space-y-3">
        {items.length === 0 ? <Empty message="No support tickets." /> : items.map(t => (
          <div key={t.id} className="flex items-start gap-4 p-4 rounded-lg border border-[var(--border)]">
            <div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><LifeBuoy size={18} /></div>
            <div className="flex-1"><div className="font-medium">{t.subject}</div><div className="text-sm text-[var(--text-secondary)] mt-1">{t.category} • {formatDate(t.created_at)}</div></div>
            <Badge status={t.status} />
          </div>
        ))}
      </div></Card>
    </div>
  )
}
