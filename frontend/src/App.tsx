import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import { ThemeProvider } from '@shared/lib/theme'
import { ClientPortalAppRoutes } from '@client/App'
import { LegalOfficialPortalAppRoutes } from '@legal/App'
import './public/landing.css'
import { LandingPage } from './public/LandingPage'
import { LoginPage } from './public/LoginPage'
import { RegisterPage } from './public/RegisterPage'
import { ForgotPasswordPage } from './public/ForgotPasswordPage'
import { AboutPage } from './public/AboutPage'
import { PrivacyPage } from './public/PrivacyPage'
import { TermsPage } from './public/TermsPage'
import { ServicesPage } from './public/ServicesPage'
import { DashboardEntry } from './public/DashboardEntry'
import { ClientWorkspaceGuard, LegalWorkspaceGuard } from './public/WorkspaceGuards'
import { adminPortalUrl } from './public/auth'

function AdminRedirect() {
  const url = adminPortalUrl()
  // In production the admin portal is served from /admin by the deployment
  // rewrites, so this component only runs during local development (or when
  // VITE_ADMIN_URL points elsewhere). Never redirect to ourselves in a loop.
  const isSelf = url.startsWith('/') && typeof window !== 'undefined' && window.location.pathname === url.replace(/\/$/, '')
  useEffect(() => { if (!isSelf) window.location.assign(url) }, [url, isSelf])
  return (
    <div className="hy-gate">
      <div className="hy-gate-card">
        <h1 style={{ fontFamily: 'var(--hy-serif)', fontSize: 34, color: 'var(--hy-forest)', marginBottom: 12, fontWeight: 400 }}>System Administration</h1>
        {isSelf ? (
          <p style={{ fontSize: 15, lineHeight: 1.8, color: 'var(--hy-muted)' }}>
            The administration portal is not available at this address. Open <a href={url}>{url}</a> from the deployment that serves the admin application.
          </p>
        ) : (
          <p style={{ fontSize: 15, lineHeight: 1.8, color: 'var(--hy-muted)' }}>Taking you to the authorized administration portal.</p>
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/signup" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/dashboard" element={<DashboardEntry />} />
          <Route path="/admin/*" element={<AdminRedirect />} />
          <Route
            path="/client/*"
            element={(
              <ClientWorkspaceGuard>
                <ClientPortalAppRoutes />
              </ClientWorkspaceGuard>
            )}
          />
          <Route
            path="/legal-official/*"
            element={(
              <LegalWorkspaceGuard>
                <LegalOfficialPortalAppRoutes />
              </LegalWorkspaceGuard>
            )}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  )
}
