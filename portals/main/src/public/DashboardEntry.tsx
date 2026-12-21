import { Navigate } from 'react-router-dom'
import { useSession, workspaceFor } from './auth'

/**
 * /dashboard entry point: sends signed-in users to the workspace that matches
 * their role and sends everyone else to sign in. Keeps one public entry point
 * for clients and legal officials.
 */
export function DashboardEntry() {
  const { me, loading, error, hasSession, refresh } = useSession()

  if (loading) {
    return (
      <div className="hy-gate">
        <div className="hy-gate-card" style={{ textAlign: 'center' }}>
          <h1>Opening your workspace</h1>
          <p style={{ marginBottom: 0 }}>Checking your secure session…</p>
        </div>
      </div>
    )
  }
  if (error && hasSession) {
    return (
      <div className="hy-gate">
        <div className="hy-gate-card" style={{ textAlign: 'center' }}>
          <h1>Connection problem</h1>
          <p>{error}</p>
          <div className="hy-gate-actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="hy-btn hy-btn--primary hy-btn--sm" onClick={() => void refresh()}>Retry</button>
            <a className="hy-btn hy-btn--outline hy-btn--sm" href="/login">Back to sign in</a>
          </div>
        </div>
      </div>
    )
  }
  if (!me) return <Navigate to="/login" replace />
  return <Navigate to={workspaceFor(me) === 'client' ? '/client' : '/legal-official'} replace />
}
