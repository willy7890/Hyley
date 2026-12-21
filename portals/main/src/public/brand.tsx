export function BrandMark({ size = 38, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3.5v3" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M9 7.5h14" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10.2 7.5 6.2 16.5h8L10.2 7.5Z" stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M21.8 7.5 17.8 16.5h8l-4-9Z" stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M6.2 16.5c0 2.2 1.8 3.8 4 3.8s4-1.6 4-3.8" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M17.8 16.5c0 2.2 1.8 3.8 4 3.8s4-1.6 4-3.8" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M16 7.5V23" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M11.5 26.5h9" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M13 23h6v3.5h-6z" stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}
