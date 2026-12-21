import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

export type Theme = "light" | "dark"
export type Accent = "green" | "brown" | "gold" | "gray"

export const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: "green", label: "Teal", color: "#76CFC3" },
  { id: "brown", label: "Rose", color: "#D58AAE" },
  { id: "gold", label: "Amber", color: "#E3B778" },
  { id: "gray", label: "Slate", color: "#A8B6C6" },
]

type ThemeContextValue = {
  theme: Theme
  toggle: () => void
  accent: Accent
  setAccent: (accent: Accent) => void
}

const Ctx = createContext<ThemeContextValue | null>(null)

function readAccent(): Accent {
  try {
    const stored = localStorage.getItem("accent") as Accent | null
    return stored && ACCENTS.some(a => a.id === stored) ? stored : "green"
  } catch {
    return "green"
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    // Dark is the signature Hyley mode; light is opt-in.
    const stored = (() => { try { return localStorage.getItem("theme") } catch { return null } })()
    if (stored === "light") return "light"
    return "dark"
  })
  const [accent, setAccentState] = useState<Accent>(readAccent)

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
    document.documentElement.style.colorScheme = theme
    localStorage.setItem("theme", theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.accent = accent
    localStorage.setItem("accent", accent)
  }, [accent])

  return (
    <Ctx.Provider value={{
      theme,
      toggle: () => setTheme(t => (t === "dark" ? "light" : "dark")),
      accent,
      setAccent: setAccentState,
    }}>
      {children}
    </Ctx.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useTheme requires ThemeProvider")
  return ctx
}

/** Reusable colour-swatch picker — drop it on any Settings page. */
export function AccentPicker() {
  const { accent, setAccent } = useTheme()
  return (
    <div className="flex flex-wrap gap-3">
      {ACCENTS.map(a => (
        <button
          key={a.id}
          type="button"
          onClick={() => setAccent(a.id)}
          title={`Use ${a.label} theme`}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            accent === a.id
              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--text-main)] shadow-sm"
              : "border-[var(--border)] bg-[var(--card)] text-[var(--text-secondary)] hover:bg-[var(--muted)]"
          }`}
        >
          <span className="w-4 h-4 rounded-full border border-black/10" style={{ backgroundColor: a.color }} />
          {a.label}
          {accent === a.id && <span className="ml-1 text-[var(--primary)]">✓</span>}
        </button>
      ))}
    </div>
  )
}
