import { Link } from 'react-router-dom'
import { PublicLayout } from './layout'
import { NightField } from './night'

export function PrivacyPage() {
  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <h1 className="hy-nt-auth-title">Privacy Policy</h1>
          <p className="hy-nt-legal-updated">How Hyley handles your information.</p>
          <div className="hy-nt-legal">
            <p>
              Hyley collects and uses account information needed to provide secure access to
              legal workspaces and services. Access to information is controlled by role and
              institutional permissions.
            </p>
            <p>
              Legal records are kept within your institution&apos;s workspace and are available
              only to authorized users. Actions that touch sensitive information may be recorded
              for security and accountability.
            </p>
            <p>
              For privacy questions, contact <a href="mailto:support@hyley.com">support@hyley.com</a>.
            </p>
          </div>
          <Link className="hy-nt-btn-outline inline-flex items-center justify-center" to="/">Back to home</Link>
        </div>
      </div>
    </PublicLayout>
  )
}
