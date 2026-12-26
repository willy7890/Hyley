import { Scale } from 'lucide-react'
import './splash.css'

export function SplashPage({ isExiting = false }: { isExiting?: boolean }) {
  return (
    <main className={`hy-splash${isExiting ? ' is-exiting' : ''}`} aria-label="Hyley">
      <div className="hy-splash-orb hy-splash-orb--top" aria-hidden="true" />
      <div className="hy-splash-orb hy-splash-orb--bottom" aria-hidden="true" />

      <section className="hy-splash-content" aria-labelledby="hy-splash-title">
        <div className="hy-splash-mark" aria-hidden="true">
          <Scale size={56} strokeWidth={2.5} />
        </div>
        <h1 className="hy-splash-title" id="hy-splash-title">HYLEY</h1>
        <span className="hy-splash-rule" aria-hidden="true" />
        <p className="hy-splash-tagline">Online Law Maker Office</p>
        <p className="hy-splash-caption">Law Suit &amp; Legal Practice Management</p>
      </section>

      <div className="hy-splash-indicator" aria-hidden="true">
        <span />
        <span />
        <span className="is-active" />
      </div>
    </main>
  )
}
