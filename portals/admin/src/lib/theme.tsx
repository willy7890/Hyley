import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

export type Theme = "light" | "dark"
export type Accent = "green" | "brown" | "gold" | "gray"

export const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: "green", label: "Green", color: "#14A800" },
  { id: "brown", label: "Brown", color: "#8B5E3C" },
  { id: "gold", label: "Gold", color: "#A67C00" },
  { id: "gray", label: "Gray", color: "#4B5563" },
]

interface ThemeContextValue {
  theme: Theme
  resolvedTheme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  accent: Accent
  setAccent: (accent: Accent) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function readInitialTheme(): Theme {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return "dark"
  }
  return "light"
}

function readInitialAccent(): Accent {
  try {
    const value = localStorage.getItem("accent") as Accent | null
    return value && ACCENTS.some(a => a.id === value) ? value : "green"
  } catch {
    return "green"
  }
}

/** Lightweight theme provider (no script injected into the React tree). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readInitialTheme)
  const [accent, setAccent] = useState<Accent>(readInitialAccent)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", theme === "dark")
    root.style.colorScheme = theme
    try {
      localStorage.setItem("theme", theme)
    } catch {
      /* storage may be unavailable — theme still applies for this session */
    }
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.accent = accent
    try { localStorage.setItem("accent", accent) } catch { /* session only */ }
  }, [accent])

  const toggleTheme = () => setTheme((current) => (current === "dark" ? "light" : "dark"))

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme: theme, setTheme, toggleTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error("useTheme must be used within a ThemeProvider")
  return context
}
