import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { ThemeProvider } from '@/lib/theme'
import { api, tokenStore } from '@/api/client'
import './index.css'

import Dashboard from './pages/Dashboard'
import Institutions from './pages/Institutions'
import Verification from './pages/Verification'
import Users from './pages/Users'
import Finance from './pages/Finance'
import Subscriptions from './pages/Subscriptions'
import Settings from './pages/Settings'
import Support from './pages/Support'
import Notifications from './pages/Notifications'
import System from './pages/System'
import RolesPage from './pages/Roles'
import PaymentsPage from './pages/Payments'
import RefundsPage from './pages/Refunds'
import AuditPage from './pages/Audit'
import ReportsPage from './pages/Reports'
import Sidebar, { AdminTopBar } from './components/layout/Sidebar'
import LoginPage, { isSystemAdmin } from './pages/public/Login'

export type Me = { id?: string; full_name: string; email: string; roles: string[]; is_superadmin?: boolean }

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--background)', color: 'var(--text-secondary)', fontFamily: 'Inter, sans-serif' }}>
      <div className="text-center">
        <div className="mx-auto mb-4 h-10 w-10 rounded-full border-2 border-[var(--green-tint-strong)] border-t-[var(--primary)] animate-spin" />
        <p className="text-sm font-medium">Loading administration workspace…</p>
      </div>
    </div>
  )
}

function Unauthorized({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--background)', color: 'var(--text-main)', fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full max-w-lg rounded-2xl border bg-[var(--card)] p-8 shadow-sm" style={{ borderColor: 'var(--border)' }}>
        <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: 'color-mix(in srgb, var(--destructive) 10%, transparent)', color: 'var(--destructive)' }}>
          <ShieldAlert className="h-6 w-6" />
        </div>
        <p className="text-xs font-semibold tracking-[0.18em] uppercase mb-2" style={{ color: 'var(--primary)' }}>Access restricted</p>
        <h1 className="text-3xl mb-3" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>System administration only</h1>
        <p className="text-sm leading-7 mb-2" style={{ color: 'var(--text-secondary)' }}>
          This workspace is reserved for the authorized Hyley system administrator. Your account does not have permission to access this portal.
        </p>
        <p className="text-sm leading-7 mb-7" style={{ color: 'var(--text-secondary)' }}>
          If you believe this is an error, sign out and use the authorized administrator account.
        </p>
        <div className="flex flex-wrap gap-3">
          <button onClick={onLogout} className="inline-flex items-center rounded-lg px-4 py-2.5 text-sm font-semibold text-white" style={{ backgroundColor: 'var(--primary)' }}>
            Sign out
          </button>
          <a href="/login" className="inline-flex items-center rounded-lg border px-4 py-2.5 text-sm font-medium" style={{ borderColor: 'var(--border)', color: 'var(--text-main)' }}>
            Go to admin sign in
          </a>
        </div>
      </div>
    </div>
  )
}

function AdminShell({ me, onLogout }: { me: Me; onLogout: () => void }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar me={me} onLogout={onLogout} />
      <AdminTopBar me={me} onLogout={onLogout} />
      <main className="p-4 md:ml-[272px] md:p-8">
        <Routes>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="institutions" element={<Institutions />} />
          <Route path="verification" element={<Verification />} />
          <Route path="users" element={<Users />} />
          <Route path="roles" element={<RolesPage />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="refunds" element={<RefundsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="support" element={<Support />} />
          <Route path="settings" element={<Settings />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="system" element={<System />} />
          {/* Keep existing/legacy admin paths working */}
          <Route path="finance" element={<Finance />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function RetryScreen({ message, onRetry, onSignOut }: { message: string; onRetry: () => void; onSignOut: () => void }) {
  return (
    <div className="min-h-screen app-bg flex items-center justify-center p-6" style={{ color: 'var(--text-main)', fontFamily: 'Inter, sans-serif' }}>
      <div className="surface-card w-full max-w-md p-8 text-center">
        <h2 className="text-2xl" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Connection problem</h2>
        <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={onRetry} className="inline-flex items-center rounded-lg px-5 py-2.5 text-sm font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)' }}>Retry</button>
          <button onClick={onSignOut} className="inline-flex items-center rounded-lg border px-5 py-2.5 text-sm font-medium" style={{ borderColor: 'var(--border)' }}>Sign out</button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)

  const loadMe = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    setLoading(true)
    setAuthError(null)
    try {
      const next = await api<Me>('/auth/me')
      setMe(next)
    } catch (err: any) {
      // Only a genuinely invalid session signs the user out.
      if (err?.status === 401 || err?.status === 403) {
        tokenStore.clear()
        setMe(null)
      } else {
        setAuthError(err?.message || 'Unable to reach the Hyley server.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadMe() }, [])
  const logout = () => { tokenStore.clear(); setMe(null); setAuthError(null) }

  if (loading) return <LoadingScreen />
  if (authError && tokenStore.get()) return <RetryScreen message={authError} onRetry={() => void loadMe()} onSignOut={logout} />

  const admin = isSystemAdmin(me)

  return (
    <Router>
      <ThemeProvider>
        <Routes>
          {/* Admin-only entry */}
          <Route path="/" element={admin ? <Navigate to="/admin/dashboard" replace /> : <Navigate to="/login" replace />} />
          <Route path="/login" element={admin ? <Navigate to="/admin/dashboard" replace /> : <LoginPage onDone={loadMe} />} />
          <Route path="/unauthorized" element={me && !admin ? <Unauthorized onLogout={logout} /> : <Navigate to={admin ? '/admin/dashboard' : '/login'} replace />} />

          {/* Protected admin workspace */}
          <Route path="/admin/*" element={admin && me ? <AdminShell me={me} onLogout={logout} /> : me ? <Navigate to="/unauthorized" replace /> : <Navigate to="/login" replace />} />

          {/* Legacy paths -> matching /admin/* only for authorized admins */}
          <Route path="/dashboard" element={admin ? <Navigate to="/admin/dashboard" replace /> : <Navigate to="/login" replace />} />
          <Route path="/institutions" element={admin ? <Navigate to="/admin/institutions" replace /> : <Navigate to="/login" replace />} />
          <Route path="/verification" element={admin ? <Navigate to="/admin/verification" replace /> : <Navigate to="/login" replace />} />
          <Route path="/users" element={admin ? <Navigate to="/admin/users" replace /> : <Navigate to="/login" replace />} />
          <Route path="/finance" element={admin ? <Navigate to="/admin/payments" replace /> : <Navigate to="/login" replace />} />
          <Route path="/payments" element={admin ? <Navigate to="/admin/payments" replace /> : <Navigate to="/login" replace />} />
          <Route path="/subscriptions" element={admin ? <Navigate to="/admin/subscriptions" replace /> : <Navigate to="/login" replace />} />
          <Route path="/refunds" element={admin ? <Navigate to="/admin/refunds" replace /> : <Navigate to="/login" replace />} />
          <Route path="/audit" element={admin ? <Navigate to="/admin/audit" replace /> : <Navigate to="/login" replace />} />
          <Route path="/settings" element={admin ? <Navigate to="/admin/settings" replace /> : <Navigate to="/login" replace />} />
          <Route path="/support" element={admin ? <Navigate to="/admin/support" replace /> : <Navigate to="/login" replace />} />
          <Route path="/notifications" element={admin ? <Navigate to="/admin/notifications" replace /> : <Navigate to="/login" replace />} />
          <Route path="/system" element={admin ? <Navigate to="/admin/system" replace /> : <Navigate to="/login" replace />} />
          <Route path="/reports" element={admin ? <Navigate to="/admin/reports" replace /> : <Navigate to="/login" replace />} />
          <Route path="/roles" element={admin ? <Navigate to="/admin/roles" replace /> : <Navigate to="/login" replace />} />

          <Route path="*" element={<Navigate to={admin ? '/admin/dashboard' : '/login'} replace />} />
        </Routes>
      </ThemeProvider>
    </Router>
  )
}
