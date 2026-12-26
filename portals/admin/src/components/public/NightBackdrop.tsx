/**
 * Legal-themed decorative backdrop for the night-themed admin entry pages.
 * Low-opacity outlined illustrations (scales, documents, gavel, courthouse,
 * stars) tiled behind the content.
 */
export default function NightBackdrop() {
  return (
    <svg className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="hy-admin-night" width="520" height="420" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="rgba(126, 180, 180, 0.16)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
            {/* scales of justice */}
            <g transform="translate(60 60)">
              <path d="M30 0v34" />
              <path d="M14 4h32" />
              <path d="M14 4 4 22h20L14 4Z" />
              <path d="M46 4 36 22h20L46 4Z" />
              <path d="M4 22c0 5 4.5 8 10 8s10-3 10-8" />
              <path d="M36 22c0 5 4.5 8 10 8s10-3 10-8" />
              <path d="M22 34h16" />
              <path d="M26 34v6h8v-6" />
            </g>
            {/* sparkle */}
            <g transform="translate(240 40) scale(1.1)">
              <path d="M0 -9C1 -3 3 -1 9 0C3 1 1 3 0 9C-1 3 -3 1 -9 0C-3 -1 -1 -3 0 -9Z" />
            </g>
            {/* document */}
            <g transform="translate(400 90)">
              <path d="M0 0h20l8 8v26H0Z" />
              <path d="M20 0v8h8" />
              <path d="M6 15h16M6 21h16M6 27h10" />
            </g>
            {/* courthouse */}
            <g transform="translate(90 210)">
              <path d="M0 12 22 0l22 12" />
              <path d="M4 12h36" />
              <path d="M8 16v18M17 16v18M27 16v18M36 16v18" />
              <path d="M2 38h40M0 44h44" />
            </g>
            {/* gavel */}
            <g transform="translate(330 250) rotate(-30)">
              <rect x="0" y="0" width="22" height="12" rx="2" />
              <path d="M11 12v22" />
              <path d="M-6 34h34" />
            </g>
            {/* star + dot */}
            <g transform="translate(470 300) scale(0.8)">
              <path d="M0 -8C1 -3 3 -1 8 0C3 1 1 3 0 8C-1 3 -3 1 -8 0C-3 -1 -1 -3 0 -8Z" />
            </g>
            <circle cx="200" cy="140" r="3" />
            <circle cx="470" cy="190" r="2" />
            {/* small book */}
            <g transform="translate(210 330)">
              <path d="M0 4c6-3 12-3 18 0v18c-6-3-12-3-18 0Z" />
              <path d="M36 4c-6-3-12-3-18 0v18c6-3 12-3 18 0Z" />
            </g>
            {/* diamond */}
            <g transform="translate(420 380) rotate(12)">
              <path d="M0 6 6 0 12 6 6 12Z" />
            </g>
            {/* gavel block */}
            <g transform="translate(40 350)">
              <path d="M0 14h26v6H0Z" />
              <path d="M8 14V4h10v10" />
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hy-admin-night)" />
    </svg>
  )
}
