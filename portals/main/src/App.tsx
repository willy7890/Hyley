import { ClientPortalApp } from '../../client/src/App'
import { LegalOfficialPortalApp } from '../../legal-official/src/App'
import { UserPlatformApp } from '../../user-platform/src/App'

function RootRedirect() {
  if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '')) {
    window.location.replace('/user-platform')
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F6] text-[#1A2E1A]">
        <div className="text-sm tracking-wide">Loading HYMAZON CHARTER...</div>
      </div>
    )
  }
  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#1A2E1A] flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF5E8] text-[#166534] text-xs font-semibold tracking-wide uppercase">
            HYMAZON CHARTER
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight">
            Online Law Maker Office
          </h1>
          <p className="text-base text-[#5F6F61] max-w-xl leading-relaxed">
            A secure legal management platform for institutions, legal officials, and clients.
            Select your workspace to continue.
          </p>
        </div>

        <div className="bg-white border border-[#DCE8DD] rounded-2xl shadow-sm p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-semibold">Choose Portal</h2>
            <p className="text-sm text-[#5F6F61] mt-1">Use the portal assigned to your role.</p>
          </div>
          <div className="space-y-3">
            <a href="/user-platform" className="block rounded-xl border border-[#CFE3CF] bg-[#F7FBF7] hover:bg-[#EFF7EF] px-5 py-4 transition">
              <div className="font-semibold text-[#166534]">User Platform</div>
              <div className="text-sm text-[#5F6F61] mt-1">Registration, sign in, and role-based workspace access.</div>
            </a>
            <a href="/legal-official" className="block rounded-xl border border-[#DCE8DD] bg-white hover:bg-[#FAFCFA] px-5 py-4 transition">
              <div className="font-semibold">Legal Official Portal</div>
              <div className="text-sm text-[#5F6F61] mt-1">Cases, clients, documents, calendar, and institution operations.</div>
            </a>
            <a href="/client" className="block rounded-xl border border-[#DCE8DD] bg-white hover:bg-[#FAFCFA] px-5 py-4 transition">
              <div className="font-semibold">Client Portal</div>
              <div className="text-sm text-[#5F6F61] mt-1">Track cases, invoices, meetings, messages, and documents.</div>
            </a>
          </div>
          <p className="text-xs text-[#6B7A6D] mt-6">Authorized access only. Activity may be logged for security.</p>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const path = window.location.pathname
  if (path === '/client' || path.startsWith('/client/')) {
    return <ClientPortalApp basename="/client" />
  }
  if (path === '/legal-official' || path.startsWith('/legal-official/')) {
    return <LegalOfficialPortalApp basename="/legal-official" />
  }
  if (path === '/user-platform' || path.startsWith('/user-platform/')) {
    return <UserPlatformApp basename="/user-platform" />
  }
  return <RootRedirect />
}
