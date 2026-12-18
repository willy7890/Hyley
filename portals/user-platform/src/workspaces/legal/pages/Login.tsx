import { useState } from 'react'
import { Scale, ShieldCheck } from 'lucide-react'
import { api, tokenStore } from '@shared/api/client'
import { Button, Input } from '../components/ui'

export default function LoginPage({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      const data = await api.post<{ access_token: string; refresh_token: string }>('/auth/login', {
        email, password, platform: 'legal_web'
      })
      tokenStore.set(data.access_token, data.refresh_token)
      await onSuccess()
    } catch (err: any) {
      setError(err.message || 'Login failed')
    } finally { setLoading(false) }
  }

  return (
    <div className="min-h-screen bg-[var(--background)] flex">
      <div className="hidden lg:flex lg:w-1/2 bg-[var(--sidebar-bg)] text-white p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--primary)] flex items-center justify-center"><Scale size={22} /></div>
          <div>
            <div className="font-semibold text-lg">Law Suit</div>
            <div className="text-sm text-white/60">SIBARY Innovation &amp; Technology Company Ltd.</div>
          </div>
        </div>
        <div>
          <p className="text-[var(--accent-foreground)] font-semibold text-sm tracking-wide uppercase mb-3">Legal Official Portal</p>
          <h1 className="text-4xl font-bold leading-tight mb-4">Manage your institution, cases, and clients in one secure workspace.</h1>
          <p className="text-white/70 text-lg max-w-lg">Case management, client communication, invoices, documents, meetings, and team collaboration — built for legal institutions.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-white/60"><ShieldCheck size={16} className="text-[var(--accent-foreground)]" /> Secure access. Role-based permissions. Tenant-isolated data.</div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white"><Scale size={20} /></div>
            <span className="font-semibold text-lg">Law Suit</span>
          </div>
          <h2 className="text-2xl font-bold text-[var(--text-main)]">Sign in to your institution</h2>
          <p className="text-[var(--text-secondary)] mt-2 mb-8">Use your staff account to access the Legal Official Portal.</p>
          {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="form-label">Email address</label>
              <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@institution.com" required />
            </div>
            <div>
              <label className="form-label">Password</label>
              <Input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required />
            </div>
            <Button type="submit" disabled={loading} className="w-full justify-center">
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
          <p className="text-xs text-[var(--text-secondary)] mt-6">By signing in you agree to use this system responsibly. All actions are audited.</p>
        </div>
      </div>
    </div>
  )
}
