import { useState, useEffect } from "react"
import type { FormEvent } from "react"
import { Building2, Plus, Search, RefreshCw } from "lucide-react"
import { Table } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import PageHeader from "@/components/layout/PageHeader"
import { createInstitution, getInstitutions, updateInstitution } from "@/api/institutions"
import type { Institution } from "@/api/institutions"

function statusClass(status: string): string {
  if (status === "Approved") return "badge badge-green"
  if (status === "Rejected" || status === "Suspended") return "badge badge-danger"
  return "badge badge-neutral"
}

export default function Institutions() {
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [name, setName] = useState("")
  const [crn, setCrn] = useState("")
  const [email, setEmail] = useState("")
  const [adminPassword, setAdminPassword] = useState("")
  const [query, setQuery] = useState("")
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)

  const load = async () => {
    try {
      setInstitutions(await getInstitutions())
    } catch (err: any) {
      setMessage(err?.message || "Failed to load institutions")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setMessage("")
    try {
      await createInstitution({ name, crn, email: email || undefined, admin_password: adminPassword || undefined })
      setMessage(`Institution ${name} registered. It is awaiting verification.`)
      setName(""); setCrn(""); setEmail(""); setAdminPassword("")
      await load()
    } catch (err: any) {
      setMessage(err?.message || "Failed to register institution")
    }
  }

  const handleSuspend = async (id: string) => {
    if (!window.confirm("Suspend this institution? Its users will lose operational access.")) return
    setMessage("")
    try {
      await updateInstitution(id, { status: "Suspended" })
      setMessage("Institution suspended.")
      await load()
    } catch (err: any) {
      setMessage(err?.message || "Failed to suspend institution")
    }
  }

  const filtered = institutions.filter((i) =>
    `${i.name} ${i.crn ?? ""} ${i.status}`.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <section className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Institution Management"
          subtitle="Manage institution records, registration details and verification status."
          icon={<Building2 className="h-5 w-5" />}
          actions={
            <>
              <Button variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
              <Button onClick={() => document.getElementById("inst-name")?.focus()}>
                <Plus className="h-4 w-4" /> Register Institution
              </Button>
            </>
          }
        />
        {message && <div className="mb-4 rounded-lg border border-primary bg-green-tint px-4 py-3 text-sm">{message}</div>}

        {/* Register form */}
        <div className="surface-card mb-6 overflow-hidden fade-in-up">
          <div className="h-1 w-full" style={{ background: "var(--primary)" }} />
          <div className="p-6">
            <h3 className="font-semibold text-foreground">Register New Institution</h3>
            <p className="page-subtitle mb-5">Add a new legal institution to the platform.</p>
            <form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="form-label" htmlFor="inst-name">Institution Name</label>
                <input
                  id="inst-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="form-input"
                  placeholder="e.g. SIBARY Legal Chambers"
                  required
                />
              </div>
              <div>
                <label className="form-label" htmlFor="inst-crn">Registration No. (CRN)</label>
                <input id="inst-crn" value={crn} onChange={(e) => setCrn(e.target.value)} className="form-input" placeholder="e.g. REG-2026-001" required minLength={2} />
              </div>
              <div className="md:col-span-2">
                <label className="form-label" htmlFor="inst-email">Official email</label>
                <input id="inst-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="form-input" placeholder="admin@institution.example" />
              </div>
              <div className="md:col-span-2">
                <label className="form-label" htmlFor="inst-password">Administrator password (min. 8 characters)</label>
                <input id="inst-password" type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="form-input" minLength={8} placeholder="Leave empty to use the temporary default" />
              </div>
              <div className="md:col-span-2">
                <Button type="submit"><Plus className="h-4 w-4" /> Create Institution</Button>
              </div>
            </form>
          </div>
        </div>

        {/* Directory */}
        <div className="surface-card overflow-hidden fade-in-up">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5" style={{ borderColor: "var(--border)" }}>
            <div>
              <h3 className="font-semibold text-foreground">Institution Directory</h3>
              <p className="page-subtitle">{filtered.length} institution(s)</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search institutions…"
                  className="form-input w-56 pl-9"
                />
              </div>
              <span className="badge badge-neutral text-xs">Live API</span>
            </div>
          </div>
          <div className="p-5">
            <Table
              columns={[
                { header: "Name", accessorKey: "name" },
                { header: "CRN", accessorKey: "crn" },
                { header: "Status", accessorKey: "status" },
              ]}
              data={filtered}
              isLoading={loading}
              onDelete={handleSuspend}
              actionLabel="Suspend"
              renderCell={(column, value, row) =>
                column === "status" ? (
                  <span className={statusClass(String(value))}>{String(value)}</span>
                ) : undefined
              }
            />
          </div>
        </div>
      </div>
    </section>
  )
}
