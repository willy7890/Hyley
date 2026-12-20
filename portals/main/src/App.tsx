import { ClientPortalApp } from '../../client/src/App'
import { LegalOfficialPortalApp } from '../../legal-official/src/App'
import { UserPlatformApp } from '../../user-platform/src/App'
import { Scale, Building2, UserCircle2, Shield, ArrowRight, Gavel } from 'lucide-react'

const PORTALS = [
  {
    key: 'client',
    href: '/client/login',
    icon: UserCircle2,
    eyebrow: 'For clients',
    title: 'Client Portal',
    description: 'For individuals and organizations seeking legal services and tracking their legal matters.',
    action: 'Continue to Client Portal',
    accent: 'var(--portal-client)',
    accentSoft: 'var(--portal-client-soft)',
    featured: false,
  },
  {
    key: 'institution',
    href: '/user-platform/login',
    icon: Building2,
    eyebrow: 'For institutions',
    title: 'Institution Portal',
    description: 'For registered law firms and legal institutions managing their legal operations.',
    action: 'Continue to Institution Portal',
    accent: 'var(--portal-institution)',
    accentSoft: 'var(--portal-institution-soft)',
    featured: false,
  },
  {
    key: 'legal',
    href: '/legal-official/login',
    icon: Gavel,
    eyebrow: 'For legal professionals',
    title: 'Legal Official Portal',
    description: 'For legal professionals and authorized staff managing cases, clients and legal operations.',
    action: 'Continue to Legal Official Portal',
    accent: 'var(--portal-legal)',
    accentSoft: 'var(--portal-legal-soft)',
    featured: false,
  },
] as const

function WelcomePage() {
  return (
    <div className="welcome-root">
      <div className="welcome-bg" aria-hidden="true">
        <span className="welcome-orb welcome-orb-a" />
        <span className="welcome-orb welcome-orb-b" />
        <span className="welcome-grid" />
      </div>

      <header className="welcome-header">
        <a className="welcome-brand" href="/" aria-label="Hyley home">
          <span className="welcome-brand-mark">
            <Scale size={20} strokeWidth={1.8} />
          </span>
          <span className="welcome-brand-name">Hyley</span>
        </a>
        <div className="welcome-header-note">
          <Shield size={14} />
          <span>Secure access for authorized users</span>
        </div>
      </header>

      <main className="welcome-main">
        <section className="welcome-hero">
          <p className="welcome-eyebrow">The legal workspace platform</p>
          <h1 className="welcome-title">
            Welcome to <span className="welcome-title-accent">Hyley</span>
          </h1>
          <p className="welcome-subtitle">
            A smarter platform connecting clients, legal institutions and legal professionals.
          </p>
          <p className="welcome-lead">
            Choose your portal to sign in or get started. Each workspace is tailored to your role,
            with secure access to the tools and information you need.
          </p>
        </section>

        <section className="welcome-cards" aria-label="Portal selection">
          {PORTALS.map((portal) => {
            const Icon = portal.icon
            return (
              <a key={portal.key} href={portal.href} className="portal-card">
                <div className="portal-card-top">
                  <span className="portal-icon" style={{ color: portal.accent, background: portal.accentSoft }}>
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                  <span className="portal-eyebrow">{portal.eyebrow}</span>
                </div>
                <h2 className="portal-title">{portal.title}</h2>
                <p className="portal-desc">{portal.description}</p>
                <span className="portal-action" style={{ color: portal.accent }}>
                  <span>{portal.action}</span>
                  <ArrowRight size={16} className="portal-action-arrow" />
                </span>
              </a>
            )
          })}
        </section>

        <section className="welcome-admin" aria-label="System administration">
          <div className="welcome-admin-inner">
            <div className="welcome-admin-copy">
              <span className="welcome-admin-icon"><Shield size={18} strokeWidth={1.8} /></span>
              <div>
                <p className="welcome-admin-label">System Administrator</p>
                <p className="welcome-admin-desc">Restricted access for authorized platform administrators.</p>
              </div>
            </div>
            <a className="welcome-admin-link" href={(import.meta as any).env?.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:3000' : '/admin/login')}>
              System Administration
              <ArrowRight size={14} />
            </a>
          </div>
          <p className="welcome-admin-note">
            Administrator access is protected by authentication and role-based authorization.
          </p>
        </section>
      </main>

      <footer className="welcome-footer">
        <p>© {new Date().getFullYear()} Hyley. Secure legal technology platform.</p>
        <p className="welcome-footer-right">Authorized access only. Activity may be logged for security.</p>
      </footer>
    </div>
  )
}

export default function App() {
  const path = window.location.pathname
  if (path === '/client' || path.startsWith('/client/')) {
    return <ClientPortalApp basename="/client" />
  }
  if (path === '/legal-official' || path.startsWith('/legal-official/')) {
    return <LegalOfficialPortalApp basename="/legal-official" />
  }
  if (path === '/user-platform' || path.startsWith('/user-platform/')) {
    return <UserPlatformApp basename="/user-platform" />
  }
  if (path === '/admin' || path.startsWith('/admin/')) {
    // System Administrator entry: standalone admin portal (frontend app) is the
    // secured admin surface. In dev it runs on :3000; in production configure
    // VITE_ADMIN_URL to the deployed admin portal URL.
    const adminUrl = (import.meta as any).env?.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:3000' : '')
    if (adminUrl) {
      window.location.replace(adminUrl)
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)]">
          <div className="text-sm tracking-wide" style={{ fontFamily: 'Inter, sans-serif' }}>Redirecting to System Administration…</div>
        </div>
      )
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F6] text-[#1A2E1A] p-6" style={{ fontFamily: 'Inter, sans-serif' }}>
        <div className="max-w-md w-full bg-white border border-[#DCE8DD] rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#F0F2F0] text-[#5F6F61] flex items-center justify-center mx-auto mb-4"><Shield size={22} /></div>
          <h1 className="text-2xl mb-2" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>System Administration</h1>
          <p className="text-sm text-[#5F6F61] leading-relaxed mb-6">This restricted portal is deployed separately. Please use the authorized System Administration URL provided by your platform administrator.</p>
          <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1F5C45]">Return to Hyley</a>
        </div>
      </div>
    )
  }
  return <WelcomePage />
}
