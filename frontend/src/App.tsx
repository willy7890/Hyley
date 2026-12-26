import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from "react-router-dom"
import { Bell, Search, LogOut } from "lucide-react"
import { lazy, Suspense, useEffect, useState } from "react"
import { ThemeProvider } from "@/lib/theme"
import { api, tokenStore } from "@/api/client"
import { useFeedback, friendlyError } from "@/lib/feedback"

import "./index.css"
import Dashboard from "./pages/Dashboard"
import Institutions from "./pages/Institutions"
import Verification from "./pages/Verification"
import Users from "./pages/Users"
import Finance from "./pages/Finance"
import Subscriptions from "./pages/Subscriptions"
import Payments from "./pages/Payments"
import Settings from "./pages/Settings"
import Support from "./pages/Support"
import Notifications from "./pages/Notifications"
import System from "./pages/System"
import Sidebar from "./components/layout/Sidebar"
import ThemeToggle from "./components/layout/ThemeToggle"
import "./public/landing.css"
import { SplashPage } from "./public/SplashPage"
import { PortalWelcomePage } from "./public/PortalWelcomePage"
import { FirmSignInPage } from "./public/FirmSignInPage"
import { FirmRegistrationPage } from "./public/FirmRegistrationPage"
import { ForgotPasswordPage } from "./public/ForgotPasswordPage"
import { AboutPage } from "./public/AboutPage"
import { PrivacyPage } from "./public/PrivacyPage"
import { TermsPage } from "./public/TermsPage"
import { ServicesPage } from "./public/ServicesPage"

const ClientPortalAppRoutes = lazy(() =>
  import("@client/App").then(({ ClientPortalAppRoutes: Routes }) => ({ default: Routes })),
)

type Me = { full_name: string; email: string; roles: string[]; is_superadmin?: boolean }

function HomeExperience() {
  const [isExiting, setIsExiting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const exitTimer = window.setTimeout(() => setIsExiting(true), reducedMotion ? 250 : 1700)
    const portalTimer = window.setTimeout(
      () => navigate("/portal-entry", { replace: true }),
      reducedMotion ? 300 : 2120,
    )
    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(portalTimer)
    }
  }, [navigate])

  return <SplashPage isExiting={isExiting} />
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  // Staff/admin accounts must complete a second factor (SRS 11.1).
  const [stage, setStage] = useState<"credentials" | "otp">("credentials")
  const [otp, setOtp] = useState("")
  const [otpFieldError, setOtpFieldError] = useState("")
  const [challenge, setChallenge] = useState<{ hint: string | null; devCode?: string }>({ hint: null })
  const fb = useFeedback("Signing you in...")

  const finish = async (data: { access_token?: string; refresh_token?: string }, fallback: string) => {
    if (!data?.access_token) {
      fb.error(fallback, "Sign in failed")
      return
    }
    tokenStore.set(data.access_token, data.refresh_token)
    fb.success("Login successful!", "Welcome back. Redirecting you to your workspace...")
    await new Promise(r => setTimeout(r, 1000))
    onDone()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (stage === "otp") {
      const code = otp.trim()
      if (!/^\d{6}$/.test(code)) {
        setOtpFieldError("Enter the 6-digit code.")
        return
      }
      setOtpFieldError("")
      if (!fb.start("Verifying code...")) return
      try {
        const data = await api<{ access_token?: string; refresh_token?: string }>("/auth/login/mfa", {
          method: "POST",
          body: JSON.stringify({ email, password, otp: code, platform: "admin_web" }),
        })
        await finish(data, "The verification code is invalid or has expired. Please try again.")
      } catch (err: any) {
        fb.error(friendlyError(err, "Invalid email or password. Please try again."), "Sign in failed")
      }
      return
    }

    const errs: Record<string, string> = {}
    if (!email.trim()) errs.email = "Email address is required."
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "Enter a valid email address."
    if (!password) errs.password = "Password is required."
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return
    if (!fb.start("Signing you in...")) return
    try {
      const data = await api<{ access_token?: string; refresh_token?: string; mfa_required?: boolean; message?: string; destination_hint?: string; dev_code?: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password, platform: "admin_web" }) })
      if (data?.mfa_required) {
        setChallenge({ hint: data.destination_hint ?? null, devCode: data.dev_code })
        setOtp("")
        setOtpFieldError("")
        setStage("otp")
        fb.reset()
        return
      }
      await finish(data, "The server returned an incomplete response. Please try again.")
    } catch (err: any) {
      fb.error(friendlyError(err, "Invalid email or password. Please try again."), "Sign in failed")
    }
  }
  const set = (k: "email" | "password") => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (k === "email") setEmail(e.target.value); else setPassword(e.target.value)
    if (fieldErrors[k]) setFieldErrors({ ...fieldErrors, [k]: "" })
  }
  const fieldErr = (k: string) => fieldErrors[k] ? <p className="text-xs text-red-600 mt-1.5" role="alert">{fieldErrors[k]}</p> : null
  return (
    <div className="min-h-screen bg-background grid lg:grid-cols-2">
      <section className="hidden lg:flex relative overflow-hidden border-r p-12 xl:p-16 flex-col justify-between" style={{ borderColor: 'var(--border)', background: 'linear-gradient(160deg,#F7FAF7 0%,#EDF5EE 55%,#F6F8F6 100%)' }}>
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full border" style={{ borderColor: 'var(--border)' }} />
        <div className="absolute bottom-16 left-10 w-44 h-44 rounded-full border" style={{ borderColor: 'var(--border)' }} />
        <div className="relative flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-sm" style={{ backgroundColor: 'var(--primary)' }}>
            <span className="font-bold text-lg">H</span>
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-main)' }}>Hyley</div>
            <div className="text-xs tracking-[0.18em] uppercase text-muted-foreground">System Administration</div>
          </div>
        </div>
        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border bg-white/80 px-4 py-1.5 text-xs font-semibold mb-6" style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}>
            Secure admin access
          </p>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight" style={{ color: 'var(--text-main)' }}>
            Control the platform with confidence.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground max-w-lg">
            Manage institutions, verification, users, subscriptions, finance, and system operations from one secure administrative workspace.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4 max-w-lg">
            {[
              { t: 'Governance', d: 'Controlled access' },
              { t: 'Security', d: 'Audited actions' },
              { t: 'Operations', d: 'Platform oversight' },
            ].map((i) => (
              <div key={i.t} className="rounded-xl border bg-white/70 p-4" style={{ borderColor: 'var(--border)' }}>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-main)' }}>{i.t}</div>
                <div className="text-xs text-muted-foreground mt-1">{i.d}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-sm text-muted-foreground">Hyley</div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: 'var(--primary)' }}><span className="font-bold">H</span></div>
            <div><div className="font-semibold" style={{ color: 'var(--text-main)' }}>Hyley</div><div className="text-xs text-muted-foreground">Admin Portal</div></div>
          </div>

          <div className="mb-8">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase mb-3" style={{ color: 'var(--primary)' }}>{stage === "otp" ? "Two-factor verification" : "Administrator sign in"}</p>
            <h1 className="text-3xl font-bold tracking-tight" style={{ color: 'var(--text-main)' }}>{stage === "otp" ? "Check your email" : "Sign in"}</h1>
            <p className="text-muted-foreground mt-2 leading-relaxed">{stage === "otp" ? "Enter the verification code to finish signing in." : "Use your authorized administrator account to continue."}</p>
          </div>

          <div className="mb-5">{fb.NoticeBox}</div>

          <div className="surface-card p-6 sm:p-7">
            <form onSubmit={submit} noValidate className="space-y-5">
              {stage === "otp" ? (
                <>
                  <div>
                    <label className="form-label" htmlFor="admin-otp">Verification code</label>
                    <input id="admin-otp" className="form-input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp}
                      onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "")); if (otpFieldError) setOtpFieldError("") }}
                      placeholder="6-digit code" aria-invalid={!!otpFieldError} required autoFocus />
                    {otpFieldError && <p className="text-xs text-red-600 mt-1.5" role="alert">{otpFieldError}</p>}
                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                      Enter the code sent to {challenge.hint || "your email address"}.
                    </p>
                    {challenge.devCode && (
                      <p className="text-xs mt-2 rounded-lg border px-3 py-2" style={{ borderColor: "var(--border)", backgroundColor: "var(--card-bg)" }}>
                        Development mode — your code is <span className="font-semibold">{challenge.devCode}</span>
                      </p>
                    )}
                  </div>
                  <button type="submit" disabled={fb.submitting} className="w-full rounded-lg px-4 py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--primary)' }}>
                    {fb.submitting ? "Verifying..." : "Verify and continue"}
                  </button>
                  <button type="button" onClick={() => { setStage("credentials"); setOtp(""); setOtpFieldError(""); fb.reset() }}
                    className="w-full rounded-lg border px-4 py-2.5 text-sm font-semibold hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--text-main)" }}>
                    Back to sign in
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <label className="form-label" htmlFor="admin-email">Email address</label>
                    <input id="admin-email" className="form-input" type="email" value={email} onChange={set("email")} placeholder="admin@hymazon.co.tz" autoComplete="email" aria-invalid={!!fieldErrors.email} required />
                    {fieldErr("email")}
                  </div>
                  <div>
                    <label className="form-label" htmlFor="admin-password">Password</label>
                    <input id="admin-password" className="form-input" type="password" value={password} onChange={set("password")} placeholder="Enter your password" autoComplete="current-password" aria-invalid={!!fieldErrors.password} required />
                    {fieldErr("password")}
                  </div>
                  <button type="submit" disabled={fb.submitting} className="w-full rounded-lg px-4 py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--primary)' }}>
                    {fb.submitting ? "Signing you in..." : "Sign in securely"}
                  </button>
                </>
              )}
            </form>
          </div>

          <p className="text-xs text-muted-foreground mt-6 leading-relaxed">
            Restricted access. Administrator accounts are provisioned by authorized system owners and all actions are audited.
          </p>
        </div>
      </section>
    </div>
  )
}

function TopBar({ me, onLogout }: { me: Me | null; onLogout: () => void }) {
  return (
    <div className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b px-6 md:flex md:ml-64" style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--border)" }}>
      <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground" style={{ borderColor: "var(--border)", maxWidth: "22rem" }}>
        <Search className="h-4 w-4" />
        <span>Search institutions, cases, users…</span>
      </div>
      <div className="flex items-center gap-3">
        <button aria-label="Notifications" className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border text-muted-foreground hover:bg-accent hover:text-accent-foreground" style={{ borderColor: "var(--border)" }}>
          <Bell className="h-4 w-4" />
        </button>
        <ThemeToggle />
        <div className="flex items-center gap-2 border-l pl-3" style={{ borderColor: "var(--border)" }}>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-green-tint text-xs font-bold text-primary">SA</span>
          <div className="hidden leading-tight lg:block">
            <span className="block text-xs font-semibold text-foreground">{me?.full_name || "System Admin"}</span>
            <span className="block text-[10px] text-muted-foreground">{me?.roles?.[0] || "Administrator"}</span>
          </div>
        </div>
        <button onClick={onLogout} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border text-muted-foreground hover:bg-accent" style={{ borderColor: "var(--border)" }} aria-label="Logout"><LogOut className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

function PortalSelectionPage() {
  const portals = [
    { title: 'Client Portal', desc: 'For individuals and organizations seeking legal services and tracking their legal matters.', href: (import.meta as any).env?.VITE_CLIENT_PORTAL_URL || '/client/login', action: 'Continue to Client Portal' },
    { title: 'Institution Portal', desc: 'For registered law firms and legal institutions managing their legal operations.', href: (import.meta as any).env?.VITE_INSTITUTION_PORTAL_URL || '/institution/login', action: 'Continue to Institution Portal' },
    { title: 'Legal Official Portal', desc: 'For legal professionals and authorized staff managing cases, clients and legal operations.', href: (import.meta as any).env?.VITE_LEGAL_PORTAL_URL || '/legal-official/login', action: 'Continue to Legal Official Portal' },
  ]
  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#1A2E1A] flex flex-col" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="max-w-6xl mx-auto w-full px-6 py-7 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: '#1F5C45' }}><span className="font-bold">H</span></div>
          <span className="text-2xl" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Hyley</span>
        </div>
        <span className="text-xs text-[#5F6F61] font-medium">Secure access for authorized users</span>
      </header>
      <main className="max-w-6xl mx-auto w-full px-6 pb-10 flex-1">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase mb-4" style={{ color: '#1F5C45' }}>The legal workspace platform</p>
        <h1 className="text-5xl sm:text-6xl leading-tight mb-4" style={{ fontFamily: '"Instrument Serif", Georgia, serif', fontWeight: 400 }}>
          Welcome to <span style={{ color: '#1F5C45', fontStyle: 'italic' }}>Hyley</span>
        </h1>
        <p className="text-lg text-[#2E4435] max-w-2xl mb-2">A smarter platform connecting clients, legal institutions and legal professionals.</p>
        <p className="text-sm text-[#5F6F61] max-w-2xl mb-10">Choose your portal to sign in or get started.</p>

        <div className="grid gap-5 md:grid-cols-3">
          {portals.map((p) => (
            <a key={p.title} href={p.href} className="block bg-white/90 border border-[#DCE8DD] rounded-2xl p-7 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <h2 className="text-3xl mb-3 text-[#182C1E]" style={{ fontFamily: '"Instrument Serif", Georgia, serif', fontWeight: 400 }}>{p.title}</h2>
              <p className="text-sm text-[#5F6F61] leading-7 mb-6">{p.desc}</p>
              <span className="text-sm font-semibold" style={{ color: '#1F5C45' }}>{p.action} →</span>
            </a>
          ))}
        </div>

      </main>
      <footer className="max-w-6xl mx-auto w-full px-6 py-6 text-xs text-[#6E7C70] flex justify-between gap-4 flex-wrap">
        <span>© {new Date().getFullYear()} Hyley. Secure legal technology platform.</span>
        <span>Authorized access only.</span>
      </footer>
    </div>
  )
}

function ProtectedAdmin({ me, onLogout }: { me: Me; onLogout: () => void }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <TopBar me={me} onLogout={onLogout} />
      <main className="p-4 md:ml-64 md:p-8">
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/institutions" element={<Institutions />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/users" element={<Users />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/support" element={<Support />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/system" element={<System />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const loadMe = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    try { setMe(await api<Me>("/auth/me")) } catch { tokenStore.clear(); setMe(null) } finally { setLoading(false) }
  }
  useEffect(() => { void loadMe() }, [])
  const logout = () => { tokenStore.clear(); setMe(null) }

  if (loading && !["/", "/portal-entry", "/legal-official/login", "/register", "/signup"].includes(window.location.pathname)) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>
  }

  return (
    <Router>
      <ThemeProvider>
        <Routes>
          <Route path="/" element={<HomeExperience />} />
          <Route path="/portal-entry" element={<PortalWelcomePage />} />
          <Route path="/legal-official/login" element={<FirmSignInPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/register" element={<FirmRegistrationPage />} />
          <Route path="/signup" element={<FirmRegistrationPage />} />
          <Route
            path="/client/*"
            element={(
              <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading Client Portal…</div>}>
                <ClientPortalAppRoutes />
              </Suspense>
            )}
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/portals" element={<PortalSelectionPage />} />
          <Route path="/admin" element={me ? <Navigate to="/dashboard" replace /> : <Login onDone={loadMe} />} />
          <Route path="/login" element={me ? <Navigate to="/dashboard" replace /> : <Login onDone={loadMe} />} />
          <Route path="/*" element={me ? <ProtectedAdmin me={me} onLogout={logout} /> : <Navigate to="/admin" replace />} />
        </Routes>
      </ThemeProvider>
    </Router>
  )
}
