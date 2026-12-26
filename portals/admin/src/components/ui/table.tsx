import type { ReactNode } from "react"
import { Inbox } from "lucide-react"
import { cn } from "@/lib/utils"

interface TableColumn<TData> {
  header: string
  accessorKey: keyof TData
}

interface TableProps<TData> {
  columns: TableColumn<TData>[]
  data: TData[]
  isLoading?: boolean
  className?: string
  onDelete?: (id: string) => void
  actionLabel?: string
  renderCell?: (column: keyof TData, value: TData[keyof TData], row: TData) => ReactNode | undefined
}

export function Table<TData extends { id?: string }>({
  columns,
  data,
  isLoading = false,
  className,
  onDelete,
  actionLabel = "Delete",
  renderCell,
}: TableProps<TData>) {
  if (isLoading) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-muted-foreground"
        style={{ borderColor: "var(--border)" }}>
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="text-sm">Loading records…</span>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="empty-state rounded-xl border border-dashed" style={{ borderColor: "var(--border)" }}>
        <span className="empty-state-icon" aria-hidden="true"><Inbox className="h-4 w-4" /></span>
        <p className="empty-state-desc">No records found.</p>
      </div>
    )
  }

  return (
    <div className={cn("overflow-x-auto rounded-lg border", className)} style={{ borderColor: "var(--border)" }}>
      <table className="min-w-full divide-y" style={{ borderColor: "var(--border)" }}>
        <thead style={{ backgroundColor: "var(--muted-bg)" }}>
          <tr>
            {columns.map((column) => (
              <th key={String(column.accessorKey)} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {column.header}
              </th>
            ))}
            {onDelete && (
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{actionLabel}s</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y" style={{ borderColor: "var(--border)", backgroundColor: "var(--card-bg)" }}>
          {data.map((row, index) => (
            <tr key={row.id ?? index} className="transition-colors hover:bg-accent/40">
              {columns.map((column) => {
                const value = row[column.accessorKey]
                const custom = renderCell?.(column.accessorKey, value, row)
                return (
                  <td key={String(column.accessorKey)} className="whitespace-nowrap px-4 py-3 text-sm text-foreground">
                    {custom !== undefined ? custom : String(value ?? "—")}
                  </td>
                )
              })}
              {onDelete && (
                <td className="whitespace-nowrap px-4 py-3 text-sm">
                  <button onClick={() => row.id && onDelete(row.id)} className="font-medium text-destructive hover:underline">
                    {actionLabel}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
