import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

export type Theme = "light" | "dark"
export type Accent = "green" | "brown" | "gold" | "gray"

export const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: "green", label: "Teal", color: "#168F88" },
  { id: "brown", label: "Rose", color: "#B85C86" },
  { id: "gold", label: "Amber", color: "#A8761F" },
  { id: "gray", label: "Slate", color: "#5A6B7E" },
]

type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme) => void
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
      setTheme,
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

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
    </svg>
  )
}

/** Light / dark segmented control used on Settings pages. */
export function ThemeModePicker() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="segmented" role="group" aria-label="Color mode">
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={theme === "light"}
        className={`segmented-btn ${theme === "light" ? "segmented-btn--active" : ""}`}
      >
        <SunIcon /> Light
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={theme === "dark"}
        className={`segmented-btn ${theme === "dark" ? "segmented-btn--active" : ""}`}
      >
        <MoonIcon /> Dark
      </button>
    </div>
  )
}

/** Reusable colour-swatch picker — drop it on any Settings page. */
export function AccentPicker() {
  const { accent, setAccent } = useTheme()
  return (
    <div className="swatch-grid" role="group" aria-label="Accent color">
      {ACCENTS.map(a => (
        <button
          key={a.id}
          type="button"
          onClick={() => setAccent(a.id)}
          title={`Use ${a.label} accent`}
          aria-pressed={accent === a.id}
          className={`swatch ${accent === a.id ? "swatch--active" : ""}`}
        >
          <span className="swatch-dot" style={{ backgroundColor: a.color }} />
          {a.label}
          {accent === a.id && <span aria-hidden="true">✓</span>}
        </button>
      ))}
    </div>
  )
}

/** Combined appearance panel: color mode + accent. */
export function AppearancePanel() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <p className="form-label">Color mode</p>
        <ThemeModePicker />
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Applies instantly and is remembered on this device.</p>
      </div>
      <div>
        <p className="form-label">Accent color</p>
        <AccentPicker />
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Fine-tunes highlights, active navigation and focus rings.</p>
      </div>
    </div>
  )
}
