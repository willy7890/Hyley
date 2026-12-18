import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom"
import { Bell, Search, LogOut } from "lucide-react"
import { useEffect, useState } from "react"
import { ThemeProvider } from "@/lib/theme"
import { api, tokenStore } from "@/api/client"

import "./index.css"
import Dashboard from "./pages/Dashboard"
import Institutions from "./pages/Institutions"
import Verification from "./pages/Verification"
import Users from "./pages/Users"
import Finance from "./pages/Finance"
import Subscriptions from "./pages/Subscriptions"
import Settings from "./pages/Settings"
import Support from "./pages/Support"
import Notifications from "./pages/Notifications"
import System from "./pages/System"
import Sidebar from "./components/layout/Sidebar"
import ThemeToggle from "./components/layout/ThemeToggle"

type Me = { full_name: string; email: string; roles: string[] }

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("")
    try {
      const data = await api<{ access_token: string; refresh_token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password, platform: "admin_web" }) })
      tokenStore.set(data.access_token, data.refresh_token)
      onDone()
    } catch (err: any) { setError(err.message || "Login failed") } finally { setLoading(false) }
  }
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-md surface-card p-8">
        <div className="mb-6">
          <div className="text-sm font-semibold text-primary">SIBARY INNOVATION & TECHNOLOGY</div>
          <h1 className="text-2xl font-bold mt-2 text-foreground">Admin Portal Sign In</h1>
          <p className="text-sm text-muted-foreground mt-1">Sign in to manage the platform.</p>
        </div>
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <div><label className="form-label">Email</label><input className="form-input" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <div><label className="form-label">Password</label><input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
          <button disabled={loading} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50">{loading ? "Signing in..." : "Sign in"}</button>
        </form>
      </div>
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

export default function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const loadMe = async () => {
    if (!tokenStore.get()) { setMe(null); setLoading(false); return }
    try { setMe(await api<Me>("/auth/me")) } catch { tokenStore.clear(); setMe(null) } finally { setLoading(false) }
  }
  useEffect(() => { void loadMe() }, [])
  const logout = () => { tokenStore.clear(); setMe(null) }
  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>
  if (!me) return <ThemeProvider><Login onDone={loadMe} /></ThemeProvider>
  return (
    <Router>
      <ThemeProvider>
        <div className="min-h-screen bg-background text-foreground">
          <Sidebar />
          <TopBar me={me} onLogout={logout} />
          <main className="p-4 md:ml-64 md:p-8">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/institutions" element={<Institutions />} />
              <Route path="/verification" element={<Verification />} />
              <Route path="/users" element={<Users />} />
              <Route path="/finance" element={<Finance />} />
              <Route path="/subscriptions" element={<Subscriptions />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/support" element={<Support />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/system" element={<System />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </ThemeProvider>
    </Router>
  )
}
