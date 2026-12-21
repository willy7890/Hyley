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
  useEffect(() => { window.location.assign(url) }, [url])
  return (
    <div className="hy-gate">
      <div className="hy-gate-card">
        <h1 style={{ fontFamily: 'var(--hy-serif)', fontSize: 34, color: 'var(--hy-forest)', marginBottom: 12, fontWeight: 400 }}>Redirecting to System Administration</h1>
        <p style={{ fontSize: 15, lineHeight: 1.8, color: 'var(--hy-muted)' }}>Taking you to the authorized administration portal.</p>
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
