import { Link } from 'react-router-dom'
import { KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { PublicLayout } from './layout'
import { NightField } from './night'

const PATHS = [
  {
    icon: <ShieldCheck size={18} aria-hidden="true" />,
    title: 'Institution and legal professional accounts',
    body: 'Password recovery for institution staff is handled by your institution administrator. Contact the administrator of your legal institution to have your password reset securely.',
  },
  {
    icon: <KeyRound size={18} aria-hidden="true" />,
    title: 'Client accounts',
    body: 'Clients receive access through their legal institution. If you cannot sign in with your CRN, contact the institution serving you to request a new one-time code or reset.',
  },
  {
    icon: <Mail size={18} aria-hidden="true" />,
    title: 'Still need help?',
    body: 'Our support team can guide you on the next step. Email support@hyley.com from the address registered to your account.',
  },
]

export function ForgotPasswordPage() {
  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <h1 className="hy-nt-auth-title">Password recovery</h1>
          <p className="hy-nt-auth-sub">Choose the path that matches your account. Identity is verified before any password is reset.</p>

          <div className="hy-nt-recovery">
            {PATHS.map((item) => (
              <div key={item.title} className="hy-nt-notice hy-nt-notice--info" role="note">
                <div className="hy-nt-notice-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {item.icon}
                  {item.title}
                </div>
                <div style={{ marginTop: 6 }}>{item.body}</div>
              </div>
            ))}
          </div>

          <div className="hy-nt-recovery-actions">
            <a className="hy-nt-btn-primary inline-flex items-center justify-center" href="mailto:support@hyley.com?subject=Password%20recovery%20request">
              Contact support
            </a>
            <Link className="hy-nt-btn-outline inline-flex items-center justify-center" to="/login">
              Back to sign in
            </Link>
          </div>

          <p className="hy-nt-signup">
            Need an account? <Link to="/register">Create one</Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  )
}
