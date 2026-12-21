import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Scale } from 'lucide-react'
import { isClientUser, isStaffUser, isSystemAdmin, useSession } from './auth'

function WorkspaceGate({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="hy-gate">
      <div className="hy-gate-card" style={{ textAlign: 'center' }}>
        <div className="hy-gate-icon" style={{ margin: '0 auto 20px' }}><Scale size={22} aria-hidden="true" /></div>
        <h1>Preparing your workspace</h1>
        <p style={{ marginBottom: retry ? 20 : 0 }}>{message}</p>
        {retry && (
          <div className="hy-gate-actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="hy-btn hy-btn--primary hy-btn--sm" onClick={retry}>Retry</button>
            <a className="hy-btn hy-btn--outline hy-btn--sm" href="/login">Back to sign in</a>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * One shared entry for every user. The client workspace is available to
 * client accounts, and to the authorized administrator for oversight.
 * Unauthenticated visitors return to the shared public sign-in page.
 */
export function ClientWorkspaceGuard({ children }: { children: ReactNode }) {
  const { me, loading, error, hasSession, refresh } = useSession()
  if (loading) return <WorkspaceGate message="Checking your secure session…" />
  // A network failure must not look like a signed-out session.
  if (error && hasSession) return <WorkspaceGate message={error} retry={() => void refresh()} />
  if (!me) return <Navigate to="/login" replace />
  if (!isClientUser(me) && !isSystemAdmin(me)) {
    // Only bounce to the other workspace when the user actually belongs there,
    // otherwise the two guards would redirect to each other forever.
    if (isStaffUser(me)) return <Navigate to="/legal-official" replace />
    return <WorkspaceGate message="Your account does not have access to this workspace. Sign out and contact your institution administrator if you believe this is a mistake." />
  }
  return <>{children}</>
}

/**
 * The legal workspace is available to legal professionals, institution
 * staff, and the authorized administrator.
 */
export function LegalWorkspaceGuard({ children }: { children: ReactNode }) {
  const { me, loading, error, hasSession, refresh } = useSession()
  if (loading) return <WorkspaceGate message="Checking your secure session…" />
  if (error && hasSession) return <WorkspaceGate message={error} retry={() => void refresh()} />
  if (!me) return <Navigate to="/login" replace />
  if (!isStaffUser(me) && !isSystemAdmin(me)) {
    if (isClientUser(me)) return <Navigate to="/client" replace />
    return <WorkspaceGate message="Your account does not have access to this workspace. Sign out and contact your institution administrator if you believe this is a mistake." />
  }
  return <>{children}</>
}
