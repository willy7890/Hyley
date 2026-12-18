import { useEffect, useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Empty, Badge } from '../components/ui'
import { formatDate } from '@shared/lib/utils'
import { useAuth } from '../App'

export default function ClientsPage() {
  const { me } = useAuth()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const institutionId = me?.institution_ids?.[0]

  const load = () => { setLoading(true); api.get<any>('/clients').then(r => setItems(r.items || [])).catch(e => setError(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { void load() }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!institutionId) { setError('No institution context found for your account.'); return }
    setSaving(true); setError('')
    try {
      await api.post('/clients', { ...form, institution_id: institutionId })
      setForm({ full_name: '', email: '', phone: '' }); setShow(false); load()
    } catch (err: any) { setError(err.message) } finally { setSaving(false) }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">Register and manage clients for your institution.</p>
        </div>
        <Button onClick={() => setShow(v => !v)}><Plus size={16} /> Add client</Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {show && (
        <Card>
          <CardHeader title="New client" subtitle="Client will receive a CRN for secure portal/app access." />
          <form onSubmit={submit} className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><label className="form-label">Full name</label><Input value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required /></div>
            <div><label className="form-label">Email</label><Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /></div>
            <div><label className="form-label">Phone</label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="md:col-span-3 flex gap-3"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create client'}</Button><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Client registry" subtitle={`${items.length} client(s)`} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
              <th className="px-5 py-3 font-medium">Client</th><th className="px-5 py-3 font-medium">Email</th>
              <th className="px-5 py-3 font-medium">CRN</th><th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Created</th>
            </tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5}><Empty message="Loading clients..." /></td></tr> :
               items.length === 0 ? <tr><td colSpan={5}><Empty message="No clients yet." /></td></tr> :
               items.map(c => (
                <tr key={c.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--muted)]/40">
                  <td className="px-5 py-3 font-medium flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center"><Users size={14} /></span>{c.user?.full_name || c.id}</td>
                  <td className="px-5 py-3 text-[var(--text-secondary)]">{c.user?.email || '—'}</td>
                  <td className="px-5 py-3 font-mono text-xs">{c.user?.crn || '—'}</td>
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
