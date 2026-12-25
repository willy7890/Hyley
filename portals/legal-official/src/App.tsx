import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation, useParams } from 'react-router-dom'
const MeetingRoomPage = lazy(() => import('@shared/meetings/MeetingRoom'))
import { useEffect, useState, createContext, useContext, lazy, Suspense, type ReactNode } from 'react'
import {
  LayoutDashboard, Users, Briefcase, Receipt, CalendarDays,
  MessageSquare, Bell, FolderOpen, Search, MapPin, CreditCard,
  LifeBuoy, Settings, LogOut, Menu, X, Moon, Sun, Building2, Scale, Shield, ChevronRight
} from 'lucide-react'
import { ThemeProvider, useTheme } from '@shared/lib/theme'
import { api, tokenStore } from '@shared/api/client'
import DashboardPage from './pages/Dashboard'
import ClientsPage from './pages/Clients'
import CasesPage from './pages/Cases'
import InvoicesPage from './pages/Invoices'
import DocumentsPage from './pages/Documents'
import MeetingsPage from './pages/Meetings'
import MessagesPage from './pages/Messages'
import NotificationsPage from './pages/Notifications'
import SettingsPage from './pages/Settings'
import SupportPage from './pages/Support'
import SubscriptionPage from './pages/Subscription'
import LawSearchPage from './pages/LawSearch'
import TrackerPage from './pages/Tracker'
import TeamPage from './pages/Team'

type Me = { id: string; email: string; full_name: string; roles: string[]; institution_ids: string[]; is_superadmin?: boolean }
type AuthCtx = { me: Me | null; loading: boolean; error: string | null; logout: () => void; refresh: () => Promise<void> }
const AuthContext = createContext<AuthCtx>(null as any)
export const useAuth = () => useContext(AuthContext)

/**
 * Mount prefix of this workspace. Inside the consolidated Hyley app the legal
 * workspace lives under /legal-official; standalone it renders at the root.
 */
export function useBase() {
  const { pathname } = useLocation()
  return pathname === '/legal-official' || pathname.startsWith('/legal-official/') ? '/legal-official' : ''
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const refresh = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    setLoading(true)
    setError(null)
    try { setMe(await api.get<Me>('/auth/me')) }
    catch (err: any) {
      const status = Number(err?.status || 0)
      // Only a genuinely invalid session should sign the user out. A network
      // or server error must not destroy the stored session.
      if (status === 401 || status === 403) { tokenStore.clear(); setMe(null) }
      else setError('We could not reach the Hyley server. Your session is still saved — retry when you are back online.')
    } finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])
  const logout = () => { api.post('/auth/logout').catch(() => {}); tokenStore.clear(); setMe(null) }
  return <AuthContext.Provider value={{ me, loading, error, logout, refresh }}>{children}</AuthContext.Provider>
}

const nav = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/clients', icon: Users, label: 'Clients' },
  { to: '/cases', icon: Briefcase, label: 'Cases' },
  { to: '/tracker', icon: MapPin, label: 'Case Tracker' },
  { to: '/documents', icon: FolderOpen, label: 'Records & Documents' },
  { to: '/invoices', icon: Receipt, label: 'Invoices & Payments' },
  { to: '/calendar', icon: CalendarDays, label: 'Calendar & Meetings' },
  { to: '/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/team', icon: Building2, label: 'Staff & Roles' },
  { to: '/law-search', icon: Search, label: 'Law Search' },
  { to: '/subscription', icon: CreditCard, label: 'Subscription' },
  { to: '/notifications', icon: Bell, label: 'Notifications' },
  { to: '/support', icon: LifeBuoy, label: 'Support' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

function MeetingJoinRoute() {
  const { meetingId } = useParams()
  const base = useBase()
  return (
    <Suspense fallback={<div className="py-10 text-[var(--text-secondary)]">Loading meeting room…</div>}>
      <MeetingRoomPage meetingId={meetingId || ''} backTo={`${base}/calendar`} />
    </Suspense>
  )
}

function signOut(clear: () => void) {
  clear()
  window.location.assign('/login')
}

function Shell() {
  const { me, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const base = useBase()
  const { pathname } = useLocation()
  const homePath = base || '/'
  const itemPath = (to: string) => (to ? `${base}${to}` : homePath)
  const activeItem = nav.find(item => (item.to === '/' ? pathname === homePath : pathname.startsWith(`${base}${item.to}`)))
  const isSystemAdmin = Boolean(me?.is_superadmin) || (me?.roles || []).includes('SUPER_ADMIN')
  const adminUrl = (import.meta as any).env?.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:3010/admin/' : '/admin')
  return (
    <div className="min-h-screen app-bg text-[var(--foreground)] flex">
      <aside className={`app-sidebar fixed inset-y-0 left-0 z-40 w-72 transform transition-transform lg:translate-x-0 lg:static ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-full flex flex-col">
          <div className="app-brand">
            <span className="app-brand-mark"><Scale size={20} strokeWidth={1.8} /></span>
            <div className="min-w-0">
              <div className="app-brand-name">Hyley</div>
              <div className="app-brand-sub">Legal workspace</div>
            </div>
            <button className="ml-auto text-[var(--sidebar-text-muted)] lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={20} /></button>
          </div>
          <p className="app-nav-label">Practice management</p>
          <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
            {nav.map(item => (
              <NavLink key={item.to} to={itemPath(item.to)} end={item.to === '/'} onClick={() => setOpen(false)}
                className={({ isActive }) => `app-nav-item ${isActive ? 'app-nav-item--active' : ''}`}>
                <item.icon size={18} strokeWidth={1.8} /> {item.label}
              </NavLink>
            ))}
            {isSystemAdmin && (
              <a href={adminUrl} onClick={() => setOpen(false)}
                className="mt-2 flex items-center gap-3 rounded-[var(--radius)] border border-dashed border-[var(--sidebar-border)] px-3 py-2.5 text-sm font-medium text-[var(--sidebar-text-muted)] transition hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]">
                <Shield size={18} strokeWidth={1.8} /> System Administration
              </a>
            )}
          </nav>
          <div className="app-user-card">
            <div className="flex items-center gap-3 rounded-xl border border-[var(--sidebar-border)] bg-[var(--sidebar-bg-soft)] p-3">
              <span className="app-avatar">{(me?.full_name || 'L').charAt(0).toUpperCase()}</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[var(--sidebar-text)]">{me?.full_name}</div>
                <div className="truncate text-xs text-[var(--sidebar-text-muted)]">{me?.email}</div>
                {me?.roles?.length ? <div className="mt-1 truncate text-[10px] uppercase tracking-wide text-[var(--accent-foreground)]">{me.roles.join(' · ')}</div> : null}
              </div>
            </div>
          </div>
        </div>
      </aside>
      {open && <button aria-label="Close navigation" className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="app-topbar flex">
          <button className="app-icon-btn lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="flex min-w-0 items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span className="hidden sm:inline font-medium">Legal workspace</span>
            <ChevronRight size={14} className="hidden shrink-0 sm:inline opacity-60" />
            <span className="truncate font-semibold text-[var(--text-main)]">{activeItem?.label || 'Overview'}</span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={toggle} className="app-icon-btn" aria-label="Toggle theme" title="Toggle theme">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button onClick={() => signOut(logout)} className="app-signout">
              <LogOut size={16} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/cases" element={<CasesPage />} />
            <Route path="/tracker" element={<TrackerPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/invoices" element={<InvoicesPage />} />
            <Route path="/calendar" element={<MeetingsPage />} />
            <Route path="/calendar/:meetingId/join" element={<MeetingJoinRoute />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/law-search" element={<LawSearchPage />} />
            <Route path="/subscription" element={<SubscriptionPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to={base || '/'} replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

const STAFF_ROLES = ['INSTITUTION_ADMIN', 'MANAGING_PARTNER', 'ASSOCIATE_ADVOCATE', 'LEGAL_OFFICER', 'RECEPTIONIST', 'ACCOUNTANT']
function isStaffUser(me: Me) { return Boolean(me.is_superadmin) || me.roles?.some(r => STAFF_ROLES.includes(r)) }
function RedirectToLogin() {
  useEffect(() => { window.location.assign('/login') }, [])
  return <div className="min-h-screen flex items-center justify-center bg-[var(--background)] text-[var(--text-secondary)]">Redirecting to sign in…</div>
}
function Protected() {
  const { me, loading, error, logout, refresh } = useAuth()
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-[var(--background)] text-[var(--text-secondary)]">Loading your workspace…</div>
  if (error) return (
    <div className="min-h-screen app-bg flex items-center justify-center p-6">
      <div className="surface-card max-w-md w-full p-8 text-center">
        <h2 className="text-2xl text-[var(--text-main)]" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Connection problem</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-3 leading-relaxed">{error}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-sm font-semibold" onClick={() => void refresh()}>Retry</button>
          <button className="inline-flex items-center px-5 py-2.5 rounded-lg border border-[var(--border)] text-sm font-medium" onClick={logout}>Sign out</button>
        </div>
      </div>
    </div>
  )
  if (!me) return <RedirectToLogin />
  if (!isStaffUser(me)) return (
    <div className="min-h-screen app-bg flex items-center justify-center p-6">
      <div className="surface-card max-w-md w-full p-8 text-center">
        <h2 className="text-2xl text-[var(--text-main)]" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Workspace unavailable</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-3 leading-relaxed">This workspace is for legal professionals and institutions. Your role determines the workspace you can access.</p>
        <button className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-sm font-semibold" onClick={() => signOut(logout)}>Sign out</button>
      </div>
    </div>
  )
  return <Shell />
}

export function LegalOfficialPortalAppRoutes() {
  return (
    <AuthProvider>
      <Routes><Route path="/*" element={<Protected />} /></Routes>
    </AuthProvider>
  )
}

export function LegalOfficialPortalApp({ basename = '/' }: { basename?: string }) {
  return (
    <ThemeProvider>
      <BrowserRouter basename={basename}>
        <LegalOfficialPortalAppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default function App() {
  return <LegalOfficialPortalApp />
}
