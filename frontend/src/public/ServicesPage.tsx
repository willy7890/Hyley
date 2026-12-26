import { Link } from 'react-router-dom'
import {
  ArrowRight, Briefcase, Users, FileText, CalendarDays, PenTool, Search,
} from 'lucide-react'
import { PublicLayout } from './layout'
import { NightField } from './night'

const SERVICES = [
  { icon: Briefcase, name: 'Case Management', desc: 'Organize and track legal matters from intake to resolution.' },
  { icon: Users, name: 'Client Management', desc: 'Maintain structured client information in one secure registry.' },
  { icon: FileText, name: 'Document Management', desc: 'Securely organize, store and access legal documents.' },
  { icon: CalendarDays, name: 'Meetings & Communication', desc: 'Coordinate meetings and legal communication in context.' },
  { icon: PenTool, name: 'eOffice & Electronic Signatures', desc: 'Support digital institutional workflows and signing.' },
  { icon: Search, name: 'Legal Research', desc: 'Access legal reference and research capabilities.' },
]

export function ServicesPage() {
  return (
    <PublicLayout night>
      <div className="hy-nt-auth">
        <NightField />
        <div className="hy-nt-auth-glow" aria-hidden="true" />
        <div className="hy-nt-auth-inner hy-nt-auth-inner--wide">
          <h1 className="hy-nt-auth-title">Services built for legal work.</h1>
          <p className="hy-nt-auth-sub">
            Everything an institution, legal professional or client needs to manage legal services in one place.
          </p>
          <div className="hy-nt-services">
            {SERVICES.map((item) => (
              <div className="hy-nt-service" key={item.name}>
                <span className="hy-nt-service-icon"><item.icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
                <div>
                  <h2>{item.name}</h2>
                  <p>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="hy-nt-actions" style={{ justifyContent: 'flex-start', marginTop: 26 }}>
            <Link className="hy-nt-btn hy-nt-btn--primary" to="/register">Get Started <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link className="hy-nt-btn hy-nt-btn--ghost" to="/">Back home</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
