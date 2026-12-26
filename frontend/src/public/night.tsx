import { Briefcase, FileText, Landmark, Sparkles, Users, Scale } from 'lucide-react'
import { BrandMark } from './brand'

/**
 * Decorative doodle field used on the night-themed public pages.
 * Renders a tiled line-art pattern of clouds, sparkles, planes and
 * chat marks in a faint teal stroke, exactly in the spirit of the
 * reference design.
 */
export function NightField() {
  return (
    <svg className="hy-nt-stars" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="hy-night-tile" width="480" height="380" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="rgba(126, 180, 180, 0.20)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
            {/* cloud */}
            <g transform="translate(26 48)">
              <path d="M12 38c-7 0-12-5-12-11s5-11 12-11c1-9 8-16 18-16 9 0 16 6 18 14 7 0 12 6 12 13s-5 11-12 11z" />
            </g>
            {/* sparkle */}
            <g transform="translate(206 26) scale(1.35)">
              <path d="M0 -10C1 -3 3 -1 10 0C3 1 1 3 0 10C-1 3 -3 1 -10 0C-3 -1 -1 -3 0 -10Z" />
            </g>
            {/* small circle */}
            <circle cx="128" cy="176" r="3.5" />
            {/* chat bubble */}
            <g transform="translate(392 216)">
              <path d="M6 0h24a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H18l-8 8v-8H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6Z" />
              <circle cx="12" cy="12" r="1.3" />
              <circle cx="18" cy="12" r="1.3" />
              <circle cx="24" cy="12" r="1.3" />
            </g>
            {/* paper plane */}
            <g transform="translate(44 250) rotate(-8)">
              <path d="M0 7 27-4 15 15 10.5 7.5Z" />
              <path d="M10.5 7.5 15 15" />
            </g>
            {/* person pin */}
            <g transform="translate(262 118)">
              <circle cx="0" cy="-9" r="5.5" />
              <path d="M-10 9c0-6 4.5-10.5 10-10.5S10 3 10 9" />
            </g>
            {/* picture square */}
            <g transform="translate(150 300)">
              <rect x="0" y="0" width="22" height="22" rx="7" />
              <circle cx="11" cy="11" r="5" />
              <circle cx="17" cy="5" r="1.2" />
            </g>
            {/* small sparkle */}
            <g transform="translate(430 120) scale(0.8)">
              <path d="M0 -10C1 -3 3 -1 10 0C3 1 1 3 0 10C-1 3 -3 1 -10 0C-3 -1 -1 -3 0 -10Z" />
            </g>
            {/* triangle mark */}
            <g transform="translate(330 330)">
              <path d="M0 13 7 0 14 13Z" />
            </g>
            {/* diamond */}
            <g transform="translate(66 140) rotate(14)">
              <path d="M0 7 7 0 14 7 7 14Z" />
            </g>
            {/* dot */}
            <circle cx="366" cy="60" r="2.3" />
            {/* wide cloud, lower */}
            <g transform="translate(300 292) scale(0.9)">
              <path d="M12 38c-7 0-12-5-12-11s5-11 12-11c1-9 8-16 18-16 9 0 16 6 18 14 7 0 12 6 12 13s-5 11-12 11z" />
            </g>
            {/* tiny flag */}
            <g transform="translate(226 208) rotate(20)">
              <path d="M0 0v14" />
              <path d="M0 1h9l-3 3 3 3H0" />
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hy-night-tile)" />
    </svg>
  )
}

const HUB_NODES = [
  { icon: Briefcase, color: '#5EEAD4', label: 'Case Management', pos: 'cases', badge: '4', tone: 'teal' },
  { icon: FileText, color: '#7FB8F4', label: 'Legal Documents', pos: 'documents', badge: '5', tone: 'blue' },
  { icon: Landmark, color: '#F0A3C8', label: 'Institutions', pos: 'institutions', badge: '1', tone: 'pink' },
  { icon: Sparkles, color: '#F0A3C8', label: 'AI Legal Research', pos: 'research', badge: '2', tone: 'pink' },
  { icon: Users, color: '#7FB8F4', label: 'Clients', pos: 'clients', badge: '2', tone: 'blue' },
  { icon: Scale, color: '#5EEAD4', label: 'Legal Officials', pos: 'officials', badge: '3', tone: 'teal' },
]

/**
 * Connected Legal Hub: the Hyley centre mark orbited by the six sides of the
 * platform, joined by elegant curved lines (mirrors the reference layout).
 */
export function HubDiagram() {
  const paths = [
    'M280 127C280 105 280 85 280 61',
    'M315 148C355 134 392 118 428 103',
    'M315 192C355 206 392 222 428 237',
    'M280 213C280 235 280 255 280 279',
    'M245 192C205 206 168 222 132 237',
    'M245 148C205 134 168 118 132 103',
  ]
  return (
    <div className="hy-nt-hub" role="img" aria-label="Connected Legal Hub: Hyley at the centre of legal officials, clients, institutions, legal documents, AI legal research and case management">
      <svg className="hy-nt-hub-lines" viewBox="0 0 560 340" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="hy-hub-line" gradientUnits="userSpaceOnUse" cx="280" cy="170" r="240">
            <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#7FB8F4" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F0A3C8" stopOpacity="0.18" />
          </radialGradient>
        </defs>
        <g fill="none" stroke="url(#hy-hub-line)" strokeWidth="1.2">
          {paths.map((d, i) => <path key={d} d={d} style={{ animationDelay: `${0.15 + i * 0.08}s` }} />)}
        </g>
      </svg>
      {HUB_NODES.map((node, i) => (
        <div className={`hy-nt-node hy-nt-node--${node.pos}`} key={node.pos} title={node.label} style={{ animationDelay: `${0.45 + i * 0.09}s` }}>
          <span className="hy-nt-node-icon" style={{ color: node.color }}>
            <node.icon size={18} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className={`hy-nt-node-badge hy-nt-node-badge--${node.tone}`} style={{ animationDelay: `${0.2 + i * 0.3}s` }}>{node.badge}</span>
        </div>
      ))}
      <div className="hy-nt-hub-center">
        <BrandMark size={38} color="#04241F" />
      </div>
    </div>
  )
}

/** Official multi-colour Google mark (used by the sign-in page). */
export function GoogleMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.5 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7Z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.5 10.8l7.9-6.1Z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-3.9-13.6-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48Z" />
    </svg>
  )
}
