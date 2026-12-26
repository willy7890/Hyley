import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ChevronDown,
  FolderUser,
  Gavel,
  Globe2,
  Landmark,
  LockKeyhole,
  Scale,
  UserRound,
} from 'lucide-react'
import './portal-welcome.css'

type Portal = 'legal' | 'client'

type PortalDetail = {
  title: string
  roles: string
  description: string
  signIn: string
  primaryAction: string
  secondaryAction?: string
  secondaryHref?: string
  Icon: typeof Landmark
}

const portalDetails: Record<Portal, PortalDetail> = {
  legal: {
    title: 'Law Firm & Staff',
    roles: 'Advocates · Partners · Reception · Finance',
    description: 'Manage your institution registry, assign litigation & non-litigation cases, send e-signature requests, and search TanzLII & NALIS live.',
    signIn: (import.meta as any).env?.VITE_LEGAL_PORTAL_URL || '/legal-official/login',
    primaryAction: 'Sign In to Firm Workspace',
    secondaryAction: 'Register New Institution',
    secondaryHref: '/register',
    Icon: Landmark,
  },
  client: {
    title: 'Client Case Access',
    roles: 'CRN + SMS/Email OTP · PIN if configured',
    description: 'Enter the Case Reference Number (CRN) sent by your law firm via SMS or email to follow live case milestones, settle invoices, and join video hearings.',
    signIn: (import.meta as any).env?.VITE_CLIENT_PORTAL_URL || '/client/login',
    primaryAction: 'Continue with Case Ref (CRN)',
    Icon: FolderUser,
  },
}

export function PortalWelcomePage() {
  const [portal, setPortal] = useState<Portal>('legal')
  const details = portalDetails[portal]
  const PortalIcon = details.Icon

  return (
    <main className="hy-portal-entry">
      <div className="hy-portal-orb hy-portal-orb--top" aria-hidden="true" />
      <div className="hy-portal-orb hy-portal-orb--bottom" aria-hidden="true" />

      <header className="hy-portal-header">
        <div className="hy-portal-brand" aria-label="Hyley">
          <span className="hy-portal-brand-mark"><Scale size={22} strokeWidth={2.2} /></span>
          <span className="hy-portal-brand-name">HYLEY</span>
        </div>
        <div className="hy-portal-language" aria-label="Language: English">
          <Globe2 size={15} strokeWidth={2} />
          <span>EN</span>
          <ChevronDown size={14} strokeWidth={2} />
        </div>
      </header>

      <div className="hy-portal-main">
        <div className="hy-portal-tabs" role="tablist" aria-label="Choose a portal">
          <button
            id="hy-portal-tab-legal"
            className={`hy-portal-tab${portal === 'legal' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={portal === 'legal'}
            aria-controls="hy-portal-panel"
            onClick={() => setPortal('legal')}
          >
            <Gavel size={18} strokeWidth={2.6} />
            <span>Legal Official</span>
          </button>
          <button
            id="hy-portal-tab-client"
            className={`hy-portal-tab${portal === 'client' ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={portal === 'client'}
            aria-controls="hy-portal-panel"
            onClick={() => setPortal('client')}
          >
            <UserRound size={17} strokeWidth={2.1} />
            <span>Client Portal</span>
          </button>
        </div>

        <section
          className="hy-portal-card"
          id="hy-portal-panel"
          role="tabpanel"
          aria-labelledby={`hy-portal-tab-${portal}`}
          key={portal}
        >
          <div className="hy-portal-card-heading">
            <span className="hy-portal-card-icon"><PortalIcon size={30} strokeWidth={2.5} /></span>
            <div className="hy-portal-card-titles">
              <h1>{details.title}</h1>
              <p>{details.roles}</p>
            </div>
          </div>
          <p className="hy-portal-description">{details.description}</p>
          {/^https?:\/\//i.test(details.signIn) ? (
            <a className="hy-portal-action hy-portal-action--primary" href={details.signIn}>
              <span>{details.primaryAction}</span>
              <ArrowRight size={20} strokeWidth={2.2} />
            </a>
          ) : (
            <Link className="hy-portal-action hy-portal-action--primary" to={details.signIn}>
              <span>{details.primaryAction}</span>
              <ArrowRight size={20} strokeWidth={2.2} />
            </Link>
          )}
          {details.secondaryAction && details.secondaryHref && (
            <Link className="hy-portal-action hy-portal-action--secondary" to={details.secondaryHref}>
              {details.secondaryAction}
            </Link>
          )}
        </section>
      </div>

      <footer className="hy-portal-footer">
        <LockKeyhole size={15} strokeWidth={2} />
        <span>256-bit Encrypted · Multi-Tenant Isolated</span>
      </footer>
    </main>
  )
}
