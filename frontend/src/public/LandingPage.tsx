import { Link } from 'react-router-dom'
import {
  ShieldCheck, KeyRound, Database,
  Users, Briefcase, FileText, CalendarDays, PenTool, Search,
  CheckCircle2,
} from 'lucide-react'
import { PublicLayout } from './layout'

const CAPABILITIES = [
  { icon: Briefcase, name: 'Case Management', desc: 'Organize and track legal matters.' },
  { icon: Users, name: 'Client Management', desc: 'Maintain structured client information.' },
  { icon: FileText, name: 'Document Management', desc: 'Securely organize legal documents.' },
  { icon: CalendarDays, name: 'Meetings & Communication', desc: 'Coordinate meetings and legal communication.' },
  { icon: PenTool, name: 'eOffice & Electronic Signatures', desc: 'Support digital institutional workflows and signing.' },
  { icon: Search, name: 'Legal Research', desc: 'Access legal reference and research capabilities.' },
] as const

const STEPS = [
  { num: '01', title: 'Create Your Account', desc: 'Register your legal institution or professional account.' },
  { num: '02', title: 'Access Your Workspace', desc: 'Sign in and access a workspace designed for your role.' },
  { num: '03', title: 'Manage Legal Services', desc: 'Manage cases, documents, communication and other legal workflows.' },
]

const SECURITY = [
  { icon: ShieldCheck, title: 'Secure Access', desc: 'Protected sign-in and authenticated sessions keep your account and legal information safe.' },
  { icon: KeyRound, title: 'Role-Based Permissions', desc: 'Every user sees and does only what their role allows across your institution.' },
  { icon: Database, title: 'Institutional Data Protection', desc: 'Sensitive legal records stay isolated per institution and available only to authorized users.' },
]

export function LandingPage() {
  const scrollTo = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.pushState(null, '', `/#${id}`)
  }

  return (
    <PublicLayout night>
      <main>
        {/* Hero */}
        <section className="hy-nt-hero hy-nt-hero--justice" id="top">
          <div className="hy-nt-justice-overlay" aria-hidden="true" />
          <div className="hy-nt-hero-inner hy-nt-hero-inner--justice">
            <div className="hy-nt-hero-copy hy-nt-hero-copy--left">
              <span className="hy-nt-badge">Modern Legal Technology</span>
              <h1 className="hy-nt-title hy-nt-title--left">
                Modern Legal Services.
                <br />
                One Connected Platform.
              </h1>
              <p className="hy-nt-sub hy-nt-sub--left">
                Connect legal professionals, clients, and institutions through one secure
                digital platform designed to simplify legal services, case management,
                communication, and collaboration.
              </p>
              <div className="hy-nt-actions hy-nt-actions--left">
                <Link className="hy-nt-btn hy-nt-btn--primary" to="/register">
                  Get Started
                </Link>
                <a className="hy-nt-btn hy-nt-btn--ghost" href="/#services" onClick={scrollTo('services')}>
                  Explore Hyley
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Platform capabilities */}
        <section className="hy-section hy-section--ivory" id="services">
          <div className="hy-container">
            <div className="hy-section-intro hy-section-intro--center">
              <p className="hy-eyebrow">Platform capabilities</p>
              <h2 className="hy-heading hy-heading--lg">Everything legal work needs, in one place.</h2>
              <p className="hy-lead">A focused set of tools for managing legal services &mdash; from client engagement to institutional operations.</p>
            </div>
            <div className="hy-features-grid">
              {CAPABILITIES.map((f) => (
                <div className="hy-feature" key={f.name}>
                  <div className="hy-feature-icon">
                    <f.icon size={20} strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <h3 className="hy-feature-name">{f.name}</h3>
                  <p className="hy-feature-desc">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How Hyley works */}
        <section className="hy-section hy-section--sage" id="how-it-works">
          <div className="hy-container">
            <div className="hy-section-intro hy-section-intro--center">
              <p className="hy-eyebrow">How Hyley works</p>
              <h2 className="hy-heading hy-heading--lg">A clear path to your legal workspace.</h2>
            </div>
            <div className="hy-steps">
              {STEPS.map((step) => (
                <div className="hy-step" key={step.num}>
                  <span className="hy-step-num">{step.num}</span>
                  <h3 className="hy-step-title">{step.title}</h3>
                  <p className="hy-step-desc">{step.desc}</p>
                </div>
              ))}
            </div>
            <p className="hy-clients-note">
              <CheckCircle2 size={15} aria-hidden="true" />
              Clients receive access through their legal institution.
            </p>
          </div>
        </section>

        {/* Security highlights */}
        <section className="hy-section hy-section--white" id="security">
          <div className="hy-container">
            <div className="hy-section-intro hy-section-intro--center">
              <p className="hy-eyebrow">Security</p>
              <h2 className="hy-heading hy-heading--lg">Confidence built into every matter.</h2>
            </div>
            <div className="hy-security-grid">
              {SECURITY.map((item) => (
                <div className="hy-trust-point" key={item.title}>
                  <div className="hy-trust-point-icon"><item.icon size={22} strokeWidth={1.6} aria-hidden="true" /></div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="hy-cta">
          <div className="hy-container hy-cta-inner">
            <div className="hy-cta-copy">
              <p className="hy-eyebrow">Get started</p>
              <h2 className="hy-heading hy-heading--lg">Your Legal Journey Starts Here.</h2>
              <p>Join a connected legal ecosystem designed to make legal services easier to access and manage.</p>
            </div>
            <div className="hy-cta-actions">
              <Link className="hy-btn hy-btn--light" to="/register">Create Account</Link>
              <Link className="hy-btn hy-btn--ghost-light" to="/login">Sign In</Link>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  )
}
