import { useState } from "react"
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom"
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Users,
  KeyRound,
  CreditCard,
  Receipt,
  RotateCcw,
  ScrollText,
  LifeBuoy,
  Settings,
  BarChart3,
  Scale,
  X,
  Menu,
  LogOut,
  Bell,
  Search,
} from "lucide-react"
import ThemeToggle from "./ThemeToggle"

type NavItem = { to: string; label: string; icon: any; end?: boolean }
type NavGroup = { label: string; items: NavItem[] }

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/admin/dashboard", label: "Platform Overview", icon: LayoutDashboard, end: true },
      { to: "/admin/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Governance",
    items: [
      { to: "/admin/institutions", label: "Institutions", icon: Building2 },
      { to: "/admin/verification", label: "Institution Verification", icon: ShieldCheck },
      { to: "/admin/users", label: "Users", icon: Users },
      { to: "/admin/roles", label: "Roles & Permissions", icon: KeyRound },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
      { to: "/admin/payments", label: "Payments", icon: Receipt },
      { to: "/admin/refunds", label: "Refunds", icon: RotateCcw },
    ],
  },
  {
    label: "Operations",
    items: [
      { to: "/admin/audit", label: "Audit Logs", icon: ScrollText },
      { to: "/admin/support", label: "Support", icon: LifeBuoy },
      { to: "/admin/settings", label: "System Settings", icon: Settings },
    ],
  },
]

export type AdminMe = { id?: string; full_name: string; email: string; roles: string[]; is_superadmin?: boolean }

function initials(name?: string) {
  if (!name) return "SA"
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || "S") + (parts[1]?.[0] || "A")).toUpperCase()
}

export default function Sidebar({
  me,
  onLogout,
}: {
  me: AdminMe | null
  onLogout: () => void
}) {
  const [open, setOpen] = useState(false)

  const NavContent = (
    <>
      <div className="app-brand">
        <span className="app-brand-mark"><Scale className="h-5 w-5" /></span>
        <div className="leading-tight">
          <span className="app-brand-name">Hyley</span>
          <span className="app-brand-sub">Administration</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="app-nav-label px-3">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) => `app-nav-item ${isActive ? "app-nav-item--active" : ""}`}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="app-user-card">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--sidebar-border)] bg-[var(--sidebar-bg-soft)] p-3">
          <span className="app-avatar">{initials(me?.full_name)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-xs font-semibold text-[var(--sidebar-text)]">{me?.full_name || "System Administrator"}</span>
            <span className="block truncate text-[10px] text-[var(--sidebar-text-muted)]">
              {me?.is_superadmin ? "Super Administrator" : me?.roles?.[0] || "Administrator"}
            </span>
          </div>
          <button
            onClick={onLogout}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--sidebar-text-muted)] transition hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  )

  return (
    <>
      {open && <button aria-label="Close navigation" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden" />}

      <aside
        className={`app-sidebar fixed left-0 top-0 z-50 flex h-full w-[272px] flex-col transition-transform duration-300 ease-in-out md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          onClick={() => setOpen(false)}
          className="absolute right-3 top-4 rounded-md p-1.5 text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)] md:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
        {NavContent}
      </aside>

      <div className="app-topbar sticky top-0 z-30 flex h-14 items-center justify-between px-4 md:hidden">
        <div className="flex items-center gap-3">
          <button onClick={() => setOpen(true)} className="app-icon-btn" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-[var(--text-main)]">Hyley Admin</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle compact />
          <button onClick={onLogout} className="app-icon-btn" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  )
}

export function AdminTopBar({ me, onLogout }: { me: AdminMe | null; onLogout: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const currentSection = NAV_GROUPS
    .flatMap((group) => group.items)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.label || "Platform Overview"
  const [query, setQuery] = useState("")
  const searchItems = NAV_GROUPS.flatMap((group) => group.items)
  const matches = query.trim()
    ? searchItems.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()))
    : []

  const go = (to: string) => { navigate(to); setQuery("") }

  return (
    <div className="app-topbar sticky top-0 z-20 hidden h-16 items-center justify-between px-6 md:flex md:ml-[272px]">
      <div className="flex items-center gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">
            System Administration
          </p>
          <p className="text-xs font-medium text-[var(--text-main)]">{currentSection}</p>
        </div>
        <div className="relative ml-4 hidden lg:block">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--muted)] px-3 py-2 text-sm text-[var(--text-secondary)]" style={{ minWidth: "280px" }}>
            <Search className="h-4 w-4 shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) { e.preventDefault(); go(matches[0].to) }
                if (e.key === "Escape") setQuery("")
              }}
              placeholder="Search admin sections"
              aria-label="Search admin sections"
              className="w-full bg-transparent text-sm text-[var(--text-main)] outline-none placeholder:text-[var(--text-secondary)]"
            />
          </div>
          {matches.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-md)]">
              {matches.slice(0, 6).map((item) => (
                <button
                  key={item.to}
                  onClick={() => go(item.to)}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-[var(--text-main)] transition hover:bg-[var(--accent)]"
                >
                  <item.icon className="h-4 w-4 text-[var(--text-secondary)]" />
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="hidden items-center gap-2 rounded-full border border-[var(--green-tint-strong)] bg-[var(--green-tint)] px-3 py-1.5 text-xs font-medium text-[var(--primary)] md:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary)]" />
          Environment secure
        </div>
        <Link
          to="/admin/notifications"
          aria-label="Notifications"
          className="app-icon-btn relative"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
        </Link>
        <ThemeToggle />
        <div className="ml-1 flex items-center gap-3 border-l border-[var(--border)] pl-3">
          <span className="app-avatar">{initials(me?.full_name)}</span>
          <div className="hidden leading-tight xl:block">
            <span className="block text-xs font-semibold text-[var(--text-main)]">{me?.full_name || "System Administrator"}</span>
            <span className="block text-[10px] text-[var(--text-secondary)]">{me?.email || "admin@hyley.com"}</span>
          </div>
          <button onClick={onLogout} className="app-signout">
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Sign out</span>
          </button>
        </div>
      </div>
    </div>
  )
}
