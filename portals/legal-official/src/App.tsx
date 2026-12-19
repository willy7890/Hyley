import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom'
import { useEffect, useState, createContext, useContext, type ReactNode } from 'react'
import {
  LayoutDashboard, Users, Briefcase, FileText, Receipt, CalendarDays,
  MessageSquare, Bell, FolderOpen, Search, PenTool, MapPin, CreditCard,
  LifeBuoy, Settings, LogOut, Menu, X, Moon, Sun, Building2, Scale
} from 'lucide-react'
import { ThemeProvider, useTheme } from '@shared/lib/theme'
import { api, tokenStore } from '@shared/api/client'
import LoginPage from './pages/Login'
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

type Me = { id: string; email: string; full_name: string; roles: string[]; institution_ids: string[] }
type AuthCtx = { me: Me | null; loading: boolean; logout: () => void; refresh: () => Promise<void> }
const AuthContext = createContext<AuthCtx>(null as any)
export const useAuth = () => useContext(AuthContext)

function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const refresh = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    try { setMe(await api.get<Me>('/auth/me')) } catch { tokenStore.clear(); setMe(null) }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])
  const logout = () => { api.post('/auth/logout').catch(() => {}); tokenStore.clear(); setMe(null) }
  return <AuthContext.Provider value={{ me, loading, logout, refresh }}>{children}</AuthContext.Provider>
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

function Shell() {
  const { me, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const onLogout = () => { logout(); navigate('/login') }
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex">
      <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] border-r border-white/10 transform transition-transform lg:translate-x-0 lg:static ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-full flex flex-col">
          <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white font-bold"><Scale size={20} /></div>
            <div>
              <div className="font-semibold leading-tight">HYMAZON</div>
              <div className="text-xs text-[var(--sidebar-text-muted)]">Legal Official Portal</div>
            </div>
            <button className="ml-auto lg:hidden text-white/70" onClick={() => setOpen(false)}><X size={20} /></button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            {nav.map(item => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => setOpen(false)}
                className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${isActive ? 'bg-[var(--primary)] text-white shadow-sm' : 'text-[var(--sidebar-text-muted)] hover:bg-white/5 hover:text-white'}`}>
                <item.icon size={18} /> {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="p-4 border-t border-white/10">
            <div className="text-sm font-medium truncate">{me?.full_name}</div>
            <div className="text-xs text-[var(--sidebar-text-muted)] truncate">{me?.email}</div>
            <div className="text-xs text-[var(--accent-foreground)] mt-1">{me?.roles?.join(', ')}</div>
          </div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-[var(--card)]/95 backdrop-blur border-b border-[var(--border)] px-4 sm:px-6 py-3 flex items-center gap-3">
          <button className="lg:hidden p-2 rounded-lg hover:bg-[var(--muted)]" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <div className="flex-1">
            <div className="text-sm text-[var(--text-secondary)]">SIBARY Innovation &amp; Technology Company Ltd.</div>
          </div>
          <button onClick={toggle} className="p-2 rounded-lg hover:bg-[var(--muted)] text-[var(--text-secondary)]" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button onClick={onLogout} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]">
            <LogOut size={16} /> <span className="hidden sm:inline">Sign out</span>
          </button>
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
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/law-search" element={<LawSearchPage />} />
            <Route path="/subscription" element={<SubscriptionPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

const STAFF_ROLES = ['INSTITUTION_ADMIN','MANAGING_PARTNER','ASSOCIATE_ADVOCATE','LEGAL_OFFICER','RECEPTIONIST','ACCOUNTANT']
function isStaffUser(me: Me) { return me.roles?.some(r => STAFF_ROLES.includes(r)) }
function Protected() {
  const { me, loading, logout } = useAuth()
  const navigate = useNavigate()
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-[var(--background)]"><div className="text-[var(--text-secondary)]">Loading...</div></div>
  if (!me) return <Navigate to="/login" replace />
  if (!isStaffUser(me)) return <div className="min-h-screen flex items-center justify-center bg-[var(--background)] p-6"><div className="max-w-md text-center space-y-3"><h2 className="text-xl font-semibold">Access denied</h2><p className="text-[var(--text-secondary)]">This portal is for legal official/staff accounts only.</p><button className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white" onClick={() => { logout(); navigate('/login') }}>Sign out</button></div></div>
  return <Shell />
}

export function LegalOfficialPortalAppRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginGate />} />
        <Route path="/*" element={<Protected />} />
      </Routes>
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

function LoginGate() {
  const { me, loading, refresh } = useAuth()
  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>
  if (me) return <Navigate to="/" replace />
  return <LoginPage onSuccess={refresh} />
}
