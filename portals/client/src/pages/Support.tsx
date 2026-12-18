import { useEffect, useState } from 'react'
import { Plus, LifeBuoy } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'

export default function SupportPage() {
  const [items, setItems] = useState<any[]>([])
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const load = () => { api.get<any[]>('/support/tickets').then(setItems).catch(e => setError(e.message)) }
  useEffect(() => { void load() }, [])
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setError(''); try { await api.post('/support/tickets', { subject, description, category: 'client', priority: 'Medium' }); setSubject(''); setDescription(''); load() } catch (err: any) { setError(err.message) } }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Support</h1><p className="page-subtitle">Get help from your institution or the platform.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Create a ticket" /><form onSubmit={submit} className="p-5 space-y-4"><div><label className="form-label">Subject</label><Input value={subject} onChange={e => setSubject(e.target.value)} required /></div><div><label className="form-label">Description</label><textarea className="form-input" rows={4} value={description} onChange={e => setDescription(e.target.value)} required /></div><Button type="submit"><Plus size={16} /> Submit</Button></form></Card>
      <Card><CardHeader title="My tickets" /><div className="p-5 space-y-3">{items.length === 0 ? <Empty message="No tickets." /> : items.map(t => (<div key={t.id} className="flex items-center gap-4 p-4 rounded-lg border border-[var(--border)]"><div className="w-10 h-10 rounded-lg bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center"><LifeBuoy size={18} /></div><div className="flex-1"><div className="font-medium text-sm">{t.subject}</div><div className="text-xs text-[var(--text-secondary)] mt-1">{formatDate(t.created_at)}</div></div><Badge status={t.status} /></div>))}</div></Card>
    </div>
  )
}
