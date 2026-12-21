import { Link } from 'react-router-dom'
import { PublicLayout } from './layout'
import { NightField } from './night'

/**
 * Minimal About page. Deliberately kept short until the full About
 * redesign is approved.
 */
export function AboutPage() {
  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <h1 className="hy-nt-auth-title">About Hyley</h1>
          <p className="hy-nt-auth-sub">
            Hyley brings clients, legal professionals, and institutions into one secure
            platform &mdash; making legal services easier to access, manage, and follow.
          </p>
          <div className="hy-nt-recovery">
            <div className="hy-nt-notice hy-nt-notice--info">
              <div className="hy-nt-notice-title">One trusted legal ecosystem</div>
              <div>Clients stay close to their matters, legal teams run their practice, and institutions keep their operations in order.</div>
            </div>
          </div>
          <div className="hy-nt-actions" style={{ justifyContent: 'flex-start', marginTop: 26 }}>
            <Link className="hy-nt-btn hy-nt-btn--primary" to="/register">Get Started</Link>
            <Link className="hy-nt-btn hy-nt-btn--ghost" to="/">Back home</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
