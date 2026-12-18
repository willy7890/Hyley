import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom'
import { useState, createContext, useContext } from 'react'
import { LayoutDashboard, Users, Briefcase, FolderOpen, Receipt, CalendarDays, MessageSquare, Building2, Search, MapPin, CreditCard, Bell, LifeBuoy, Settings, LogOut, Menu, X, Moon, Sun, Scale, PenLine } from 'lucide-react'
import { useTheme } from '@shared/lib/theme'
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
import SignaturesPage from '../../pages/Signatures'
import SupportPage from './pages/Support'
import SubscriptionPage from './pages/Subscription'
import LawSearchPage from './pages/LawSearch'
import TrackerPage from './pages/Tracker'
import TeamPage from './pages/Team'

type Me = { id: string; email: string; full_name: string; roles: string[]; institution_ids: string[] }
const AuthContext = createContext<{ me: Me }>(null as any)
export const useAuth = () => useContext(AuthContext)

const nav = [
  { to: '', icon: LayoutDashboard, label: 'Dashboard' },
  { to: 'clients', icon: Users, label: 'Clients' },
  { to: 'cases', icon: Briefcase, label: 'Cases' },
  { to: 'tracker', icon: MapPin, label: 'Case Tracker' },
  { to: 'documents', icon: FolderOpen, label: 'Records & Documents' },
  { to: 'invoices', icon: Receipt, label: 'Invoices & Payments' },
  { to: 'calendar', icon: CalendarDays, label: 'Calendar & Meetings' },
  { to: 'messages', icon: MessageSquare, label: 'Messages' },
  { to: 'team', icon: Building2, label: 'Staff & Roles' },
  { to: 'law-search', icon: Search, label: 'Law Search' },
  { to: 'subscription', icon: CreditCard, label: 'Subscription' },
  { to: 'notifications', icon: Bell, label: 'Notifications' },
  { to: 'support', icon: LifeBuoy, label: 'Support' },
  { to: 'signatures', icon: PenLine, label: 'E-Signatures' },
  { to: 'settings', icon: Settings, label: 'Settings' },
]

export default function LegalWorkspace({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const base = '/user/legal-official'
  const logout = () => { api.post('/auth/logout').catch(() => {}); tokenStore.clear(); onLogout(); navigate('/login') }
  return (
    <AuthContext.Provider value={{ me }}>
      <div className="min-h-screen app-bg text-[var(--foreground)] flex">
        <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] border-r border-[var(--sidebar-border)] transform transition-transform lg:translate-x-0 lg:static ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="h-full flex flex-col">
            <div className="px-5 py-5 border-b border-[var(--sidebar-border)] flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary)] flex items-center justify-center text-white font-bold"><Scale size={20} /></div>
              <div><div className="font-semibold leading-tight">Law Suit</div><div className="text-xs text-[var(--sidebar-text-muted)]">Legal Official Workspace</div></div>
              <button className="ml-auto lg:hidden text-[var(--sidebar-text-muted)]" onClick={() => setOpen(false)}><X size={20} /></button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {nav.map(item => (<NavLink key={item.to} to={`${base}/${item.to}`.replace(/\/$/, '')} end={item.to === ''} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${isActive ? 'bg-[var(--primary)] text-white shadow-sm' : 'text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]'}`}><item.icon size={18} /> {item.label}</NavLink>))}
            </nav>
            <div className="p-4 border-t border-[var(--sidebar-border)]"><div className="text-sm font-medium truncate">{me.full_name}</div><div className="text-xs text-[var(--sidebar-text-muted)] truncate">{me.email}</div><div className="text-xs text-[var(--accent-foreground)] mt-1">{me.roles?.join(', ')}</div></div>
          </div>
        </aside>
        {open && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)} />}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-20 bg-[var(--card)]/95 backdrop-blur border-b border-[var(--border)] px-4 sm:px-6 py-3 flex items-center gap-3">
            <button className="lg:hidden p-2 rounded-lg hover:bg-[var(--muted)]" onClick={() => setOpen(true)}><Menu size={20} /></button>
            <div className="flex-1 text-sm text-[var(--text-secondary)]">SIBARY Innovation &amp; Technology Company Ltd.</div>
            <button onClick={toggle} className="p-2 rounded-lg hover:bg-[var(--muted)] text-[var(--text-secondary)]">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button onClick={logout} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--muted)]"><LogOut size={16} /> <span className="hidden sm:inline">Sign out</span></button>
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
              <Route path="/signatures" element={<SignaturesPage canManage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/user/legal-official" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </AuthContext.Provider>
  )
}
