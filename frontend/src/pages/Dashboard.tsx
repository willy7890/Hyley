import { useEffect, useState } from "react"
import {
  LayoutDashboard, Building2, Clock3, CheckCircle2, Users, DollarSign,
  HardDrive, Activity, ClipboardList, TrendingUp,
} from "lucide-react"
import PageHeader from "@/components/layout/PageHeader"
import { api } from "@/api/client"

interface StatCard {
  title: string
  value: string | number
  subtitle: string
  icon: React.ReactNode
  highlight?: boolean
  trend?: string
}

export default function Dashboard() {
  const [stats, setStats] = useState<StatCard[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    const load = async () => {
      try {
        const d = await api<any>("/admin/dashboard")
        const breakdown = d.status_breakdown || {}
        const pending = (breakdown["Pending Verification"] || 0) + (breakdown["Under Review"] || 0) + (breakdown["Draft"] || 0)
        const approved = breakdown["Approved"] || 0
        setStats([
          { title: "Total Institutions", value: d.total_institutions ?? 0, subtitle: "Across the platform", icon: <Building2 className="h-5 w-5" />, highlight: true },
          { title: "Pending Applications", value: pending, subtitle: "Awaiting verification", icon: <Clock3 className="h-5 w-5" /> },
          { title: "Approved Institutions", value: approved, subtitle: "Fully verified", icon: <CheckCircle2 className="h-5 w-5" /> },
          { title: "Active Users", value: d.total_users ?? 0, subtitle: "Registered users", icon: <Users className="h-5 w-5" /> },
          { title: "Total Cases", value: d.total_cases ?? 0, subtitle: "All institutions", icon: <DollarSign className="h-5 w-5" />, highlight: true },
          { title: "Storage Used", value: `${((d.storage_bytes || 0) / (1024*1024)).toFixed(1)} MB`, subtitle: "Private document storage", icon: <HardDrive className="h-5 w-5" /> },
          { title: "Security Alerts", value: d.security_alerts ?? 0, subtitle: "High/critical events", icon: <Activity className="h-5 w-5" /> },
          { title: "Documents", value: d.total_documents ?? 0, subtitle: "Stored documents", icon: <ClipboardList className="h-5 w-5" /> },
        ])
      } catch (e: any) {
        setError(e.message || "Failed to load dashboard")
        setStats([
          { title: "Total Institutions", value: "—", subtitle: "Connect backend", icon: <Building2 className="h-5 w-5" />, highlight: true },
          { title: "Pending Applications", value: "—", subtitle: "Connect backend", icon: <Clock3 className="h-5 w-5" /> },
          { title: "Approved Institutions", value: "—", subtitle: "Connect backend", icon: <CheckCircle2 className="h-5 w-5" /> },
          { title: "Active Users", value: "—", subtitle: "Connect backend", icon: <Users className="h-5 w-5" /> },
          { title: "Total Cases", value: "—", subtitle: "Connect backend", icon: <DollarSign className="h-5 w-5" />, highlight: true },
          { title: "Storage Used", value: "—", subtitle: "Connect backend", icon: <HardDrive className="h-5 w-5" /> },
          { title: "Security Alerts", value: "—", subtitle: "Connect backend", icon: <Activity className="h-5 w-5" /> },
          { title: "Documents", value: "—", subtitle: "Connect backend", icon: <ClipboardList className="h-5 w-5" /> },
        ])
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
                {stat.trend && <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary"><TrendingUp className="h-3 w-3" /> {stat.trend}</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="surface-card p-6">
          <h3 className="text-base font-semibold text-foreground">Platform summary</h3>
          <p className="mt-2 text-sm text-muted-foreground">This dashboard is now wired to the centralized backend (<code>/api/v1/admin/dashboard</code>). Use the Institutions and Verification pages to manage real records.</p>
        </div>
      </div>
    </section>
  )
}
