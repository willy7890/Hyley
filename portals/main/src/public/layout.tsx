import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { BrandMark } from './brand'

const NAV = [
  { label: 'About', href: '/about' },
  { label: 'Services', href: '/#services' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Contact', href: '/#contact' },
]

function scrollToHash(hash: string) {
  const id = hash.replace('#', '')
  if (!id) return
  const el = document.getElementById(id)
  if (el) {
    const top = el.getBoundingClientRect().top + window.scrollY - 88
    window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' })
  }
}

export function SiteHeader({ night = false }: { night?: boolean }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const [day, setDay] = useState(() => {
    try { return localStorage.getItem('public-theme') === 'day' } catch { return false }
  })

  useEffect(() => {
    document.body.classList.toggle('hy-day', day)
    try { localStorage.setItem('public-theme', day ? 'day' : 'night') } catch { /* ignore */ }
    return () => { document.body.classList.remove('hy-day') }
  }, [day])

  useEffect(() => { setOpen(false) }, [location.pathname, location.hash])
  useEffect(() => {
    if (!open) return
    const onResize = () => { if (window.innerWidth > 980) setOpen(false) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open])

  useEffect(() => {
    if (location.pathname === '/' && location.hash) {
      // wait for layout
      setTimeout(() => scrollToHash(location.hash), 60)
    }
  }, [location.pathname, location.hash])

  const goToSection = (href: string) => (e: MouseEvent) => {
    e.preventDefault()
    setOpen(false)
    const hash = href.replace('/', '')
    if (location.pathname !== '/') {
      navigate('/' + hash)
      return
    }
    window.history.pushState(null, '', '/' + hash)
    scrollToHash(hash)
  }

  return (
    <header className={`hy-header ${night ? 'hy-header--night' : ''}`}>
      <div className="hy-header-inner">
        <Link className="hy-brand" to="/" aria-label="Hyley home" onClick={() => { setOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <span className="hy-brand-mark"><BrandMark /></span>
          <span className="hy-brand-name">Hyley</span>
        </Link>

        <button
          type="button"
          className="hy-menu-toggle"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="hy-nav"
          onClick={() => setOpen(v => !v)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>

        <nav id="hy-nav" className={`hy-nav ${night ? 'hy-nav--night' : ''} ${open ? 'is-open' : ''}`} aria-label="Primary">
          {night ? (
            <>
              <ul className="hy-nt-pills">
                <li><Link className="hy-nt-pill" to="/" onClick={() => setOpen(false)}>Home</Link></li>
                <li><Link className="hy-nt-pill" to="/about" onClick={() => setOpen(false)}>About</Link></li>
                <li><a className="hy-nt-pill" href="/#services" onClick={goToSection('/#services')}>Services</a></li>
                <li><NavLink className="hy-nt-pill" to="/login" onClick={() => setOpen(false)}>Login</NavLink></li>
              </ul>
              <div className="hy-nt-nav-actions">
                <button
                  type="button"
                  className="hy-nt-icon"
                  onClick={() => setDay(v => !v)}
                  aria-label={day ? 'Switch to dark theme' : 'Switch to light theme'}
                  title={day ? 'Dark mode' : 'Light mode'}
                >
                  {day ? <Moon size={15} /> : <Sun size={15} />}
                </button>
                <Link className="hy-nt-cta" to="/register" onClick={() => setOpen(false)}>Get started</Link>
              </div>
            </>
          ) : (
            <>
              <ul className="hy-nav-links">
                {NAV.map((item) => (
                  <li key={item.label}>
                    {item.href.startsWith('/#') ? (
                      <a className="hy-nav-link" href={item.href} onClick={goToSection(item.href)}>
                        {item.label}
                      </a>
                    ) : (
                      <Link className="hy-nav-link" to={item.href}>{item.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
              <div className="hy-nav-actions">
                <NavLink className="hy-nav-login" to="/login" onClick={() => setOpen(false)}>Login</NavLink>
                <Link className="hy-btn hy-btn--primary hy-btn--sm" to="/register" onClick={() => setOpen(false)}>Create Account</Link>
              </div>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  const navigate = useNavigate()
  const location = useLocation()
  const go = (href: string) => (e: MouseEvent) => {
    if (!href.startsWith('/#')) return
    e.preventDefault()
    const hash = href.replace('/', '')
    if (location.pathname !== '/') { navigate('/' + hash); return }
    window.history.pushState(null, '', '/' + hash)
    scrollToHash(hash)
  }
  return (
    <footer className="hy-footer" id="contact">
      <div className="hy-container">
        <div className="hy-footer-grid">
          <div>
            <Link className="hy-brand" to="/" aria-label="Hyley home" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
              <span className="hy-brand-mark"><BrandMark /></span>
              <span className="hy-brand-name">Hyley</span>
            </Link>
            <p className="hy-footer-brand-desc">
              A secure digital platform connecting clients, legal professionals and institutions through a smarter legal ecosystem.
            </p>
          </div>
          <div className="hy-footer-col">
            <h4>Explore</h4>
            <ul className="hy-footer-links">
              <li><Link className="hy-footer-link" to="/">Home</Link></li>
              <li><Link className="hy-footer-link" to="/about">About</Link></li>
              <li><a className="hy-footer-link" href="/#services" onClick={go('/#services')}>Services</a></li>
            </ul>
          </div>
          <div className="hy-footer-col">
            <h4>Access</h4>
            <ul className="hy-footer-links">
              <li><Link className="hy-footer-link" to="/login">Login</Link></li>
              <li><Link className="hy-footer-link" to="/register">Create Account</Link></li>
            </ul>
          </div>
          <div className="hy-footer-col">
            <h4>Contact &amp; legal</h4>
            <ul className="hy-footer-links">
              <li><a className="hy-footer-link" href="mailto:support@hyley.com">support@hyley.com</a></li>
              <li><Link className="hy-footer-link" to="/privacy">Privacy Policy</Link></li>
              <li><Link className="hy-footer-link" to="/terms">Terms of Service</Link></li>
            </ul>
          </div>
        </div>
        <div className="hy-footer-bottom">
          <p className="hy-footer-copy">© {new Date().getFullYear()} Hyley. All rights reserved.</p>
          <p className="hy-footer-note">Secure legal technology platform. Authorized access only.</p>
        </div>
      </div>
    </footer>
  )
}

export function PublicLayout({ children, night = false }: { children: ReactNode; night?: boolean }) {
  useEffect(() => {
    if (!night) return
    document.body.classList.add('hy-night-body')
    return () => document.body.classList.remove('hy-night-body')
  }, [night])

  return (
    <div className={`hy-public ${night ? 'hy-night' : ''}`}>
      <SiteHeader night={night} />
      {children}
      <SiteFooter />
    </div>
  )
}
