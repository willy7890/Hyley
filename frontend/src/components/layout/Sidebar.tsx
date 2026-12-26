import { useState } from "react"
import { Link, NavLink } from "react-router-dom"
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Users,
  Wallet,
  CreditCard,
  LifeBuoy,
  Settings,
  Scale,
  X,
  Menu,
} from "lucide-react"
import ThemeToggle from "./ThemeToggle"

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/institutions", label: "Institutions", icon: Building2, end: false },
  { to: "/verification", label: "Verification", icon: ShieldCheck, end: false },
  { to: "/users", label: "Users", icon: Users, end: false },
  { to: "/finance", label: "Finance", icon: Wallet, end: false },
  { to: "/subscriptions", label: "Subscriptions", icon: CreditCard, end: false },
  { to: "/payments", label: "Payments", icon: Wallet, end: false },
  { to: "/support", label: "Support", icon: LifeBuoy, end: false },
  { to: "/settings", label: "Settings", icon: Settings, end: false },
]

export default function Sidebar() {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <button
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 flex h-full w-64 flex-col text-sidebar-text transition-transform duration-300 ease-in-out md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ backgroundColor: "var(--sidebar-bg)" }}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-5 py-6">
          <Link to="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-sm">
              <Scale className="h-5 w-5 text-white" />
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight">Hyley</span>
              <span className="block text-[10px] uppercase tracking-widest text-sidebar-muted">
                Admin Portal
              </span>
            </div>
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="rounded-md p-1.5 text-sidebar-muted hover:bg-sidebar-soft hover:text-sidebar-text md:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation label */}
        <p className="px-5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">
          Workspace
        </p>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3">
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-sidebar-soft text-white"
                        : "text-sidebar-muted hover:bg-sidebar-soft hover:text-sidebar-text"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
                      )}
                      <Icon
                        className={`h-5 w-5 shrink-0 transition-colors ${
                          isActive ? "text-primary" : "text-sidebar-muted group-hover:text-sidebar-text"
                        }`}
                      />
                      <span>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Footer */}
        <div className="border-t p-3" style={{ borderColor: "var(--sidebar-border)" }}>
          <div className="flex items-center justify-between rounded-lg px-3 py-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                SA
              </span>
              <div className="leading-tight">
                <span className="block text-xs font-semibold text-sidebar-text">System Admin</span>
                <span className="block text-[10px] text-sidebar-muted">Hyley</span>
              </div>
            </div>
            <ThemeToggle compact />
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div
        className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 md:hidden"
        style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--border)" }}
      >
        <button
          onClick={() => setOpen(true)}
          className="rounded-md p-1.5 text-foreground"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-bold text-foreground">Hyley</span>
      </div>
    </>
  )
}
