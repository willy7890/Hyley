import { Link } from 'react-router-dom'
import { PublicLayout } from './layout'
import { NightField } from './night'

export function TermsPage() {
  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <h1 className="hy-nt-auth-title">Terms of Service</h1>
          <p className="hy-nt-legal-updated">The rules for using Hyley.</p>
          <div className="hy-nt-legal">
            <p>
              Use of Hyley is provided for authorized legal service and institutional
              operations. Users are responsible for maintaining the confidentiality of their
              credentials and for using the platform in accordance with applicable law and
              institutional policy.
            </p>
            <p>
              Access is granted by role and may be limited or suspended where misuse is
              suspected. Content remains the responsibility of the institution that owns it.
            </p>
            <p>
              For terms inquiries, contact <a href="mailto:support@hyley.com">support@hyley.com</a>.
            </p>
          </div>
          <Link className="hy-nt-btn-outline inline-flex items-center justify-center" to="/">Back to home</Link>
        </div>
      </div>
    </PublicLayout>
  )
}
