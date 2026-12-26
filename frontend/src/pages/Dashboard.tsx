import { useEffect, useState } from "react"
import {
  LayoutDashboard, Building2, Clock3, CheckCircle2, Users, Briefcase,
  HardDrive, Activity, ClipboardList, DollarSign, CreditCard, HeartPulse,
} from "lucide-react"
import PageHeader from "@/components/layout/PageHeader"
import { api } from "@/api/client"

interface StatCard {
  title: string
  value: string | number
  subtitle: string
  icon: React.ReactNode
  highlight?: boolean
}

export default function Dashboard() {
  const [stats, setStats] = useState<StatCard[]>([])
  const [error, setError] = useState("")
  const [health, setHealth] = useState<any>(null)
  const [revenue, setRevenue] = useState<any>(null)
  const [statusBreakdown, setStatusBreakdown] = useState<Record<string, number>>({})

  useEffect(() => {
    const load = async () => {
      try {
        const d = await api<any>("/admin/dashboard")
        const breakdown = d.institutions_by_status || d.status_breakdown || {}
        const pending = (breakdown["Pending Verification"] || 0) + (breakdown["Under Review"] || 0) + (breakdown["Draft"] || 0) + (breakdown["Submitted"] || 0)
        const approved = breakdown["Approved"] || 0
        setStatusBreakdown(breakdown)
        setHealth(d.system_health)
        setRevenue(d.revenue)
        setStats([
          { title: "Institutions", value: d.total_institutions ?? 0, subtitle: `${approved} approved, ${pending} pending`, icon: <Building2 className="h-5 w-5" />, highlight: true },
          { title: "Users", value: d.total_users ?? 0, subtitle: "Registered users", icon: <Users className="h-5 w-5" /> },
          { title: "Clients", value: d.total_clients ?? 0, subtitle: "Client records", icon: <Users className="h-5 w-5" /> },
          { title: "Cases", value: d.total_cases ?? 0, subtitle: "All institutions", icon: <Briefcase className="h-5 w-5" />, highlight: true },
          { title: "Subscriptions", value: d.subscriptions?.total ?? 0, subtitle: "Institution subscriptions", icon: <CreditCard className="h-5 w-5" /> },
          { title: "Revenue (confirmed)", value: d.revenue ? `$${Number(d.revenue.confirmed_total || 0).toLocaleString()}` : "Restricted", subtitle: d.revenue ? "Confirmed payments only" : "Not authorized", icon: <DollarSign className="h-5 w-5" /> },
          { title: "System Health", value: d.system_health?.overall ?? "unknown", subtitle: d.system_health?.checked_at ? "Checked just now" : "No probe", icon: <HeartPulse className="h-5 w-5" /> },
          { title: "Alerts", value: d.alerts?.total ?? d.security_alerts ?? 0, subtitle: "High/critical security events", icon: <Activity className="h-5 w-5" /> },
        ])
      } catch (e: any) {
        setError(e.message || "Failed to load dashboard")
      }
    }
    void load()
  }, [])

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Dashboard" subtitle="Welcome back — here's what's happening across the platform." icon={<LayoutDashboard className="h-5 w-5" />}
          actions={<span className="badge badge-green inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" />Live API</span>} />
        {error && <div className="mb-4 rounded-lg border border-[var(--green-tint-strong)] bg-[var(--green-tint)] text-[var(--green-deep)] px-4 py-3 text-sm">Dashboard data unavailable: {error}</div>}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => (
            <div key={index} className="surface-card-hover relative overflow-hidden p-5 fade-in-up" style={{ animationDelay: `${index * 40}ms` }}>
              {stat.highlight && <span className="accent-bar" />}
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.title}</p>
                  <p className={`mt-2 text-2xl font-bold tracking-tight ${stat.highlight ? "text-primary" : "text-foreground"}`}>{typeof stat.value === "number" ? stat.value.toLocaleString() : stat.value}</p>
                </div>
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${stat.highlight ? "bg-green-tint text-primary" : "bg-muted text-muted-foreground"}`}>{stat.icon}</span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">{stat.subtitle}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">Institutions by status</h3>
            <div className="mt-4 space-y-2">
              {Object.keys(statusBreakdown).length === 0 && <p className="text-sm text-muted-foreground">No institution data.</p>}
              {Object.entries(statusBreakdown).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{status}</span>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="surface-card p-6">
            <h3 className="text-base font-semibold text-foreground">System health & revenue</h3>
            <div className="mt-4 space-y-2 text-sm">
              {health?.checks && Object.entries(health.checks).map(([name, v]: any) => (
                <div key={name} className="flex items-center justify-between">
                  <span className="text-muted-foreground capitalize">{name}</span>
                  <span className={v.status === "ok" ? "text-green-700 font-medium" : v.status === "error" ? "text-red-700 font-medium" : "text-amber-700 font-medium"}>{v.status}{v.detail ? ` (${v.detail})` : ""}</span>
                </div>
              ))}
              {!health && <p className="text-muted-foreground">No health data.</p>}
              <div className="border-t pt-3 mt-3" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Confirmed revenue</span>
                  <span className="font-medium">{revenue ? `$${Number(revenue.confirmed_total || 0).toLocaleString()}` : "Restricted / unavailable"}</span>
                </div>
                {revenue && <p className="mt-1 text-xs text-muted-foreground">{revenue.currency_note}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
