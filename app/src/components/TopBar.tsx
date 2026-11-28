import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useUser, useClerk } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import { getInitials, MK_ADMIN_USER_IDS } from '../supabase'
import { useEffect, useRef, useState } from 'react'
import './TopBar.css'

// Stroke icons, 18px, inherit colour from their wrapper so active/hover states keep working.
const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const ICONS = {
  home:      <Svg><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></Svg>,
  events:    <Svg><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Svg>,
  network:   <Svg><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.4c2.2.7 3.5 2.6 3.5 5.6" /></Svg>,
  resources: <Svg><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z" /><path d="M4 19a2 2 0 012-2h13" /></Svg>,
  profile:   <Svg><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Svg>,
  community: <Svg><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>,
  signOut:   <Svg><path d="M9 4H5v16h4" /><path d="M16 8l4 4-4 4M20 12H10" /></Svg>,
}

const ADMIN_LINKS = [
  { tab: 'members',   icon: ICONS.network,   label: 'Members'   },
  { tab: 'events',    icon: ICONS.events,    label: 'Events'    },
  { tab: 'community', icon: ICONS.community, label: 'Community' },
] as const

const navClass = ({ isActive }: { isActive: boolean }) => `mkw-tab${isActive ? ' active' : ''}`

export default function TopBar() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const navigate = useNavigate()
  const location = useLocation()
  const { isOnboarding } = useKlub()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const isAdmin = !!user?.id && MK_ADMIN_USER_IDS.includes(user.id)
  const onAdmin = location.pathname === '/admin'
  const activeTab = onAdmin ? (new URLSearchParams(location.search).get('tab') || 'members') : null
  const onAccountPage = onAdmin || location.pathname === '/profile'

  const name = user?.fullName || user?.firstName || 'Member'
  const initials = getInitials(user?.fullName || user?.firstName || '')

  // Close after navigating
  useEffect(() => { setOpen(false) }, [location.pathname, location.search])

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <header className="mkw-top">
      <Link to="/home" className="mkw-top-brand">
        <img src="/logo.svg" alt="" />
        <span>Makers Klub</span>
      </Link>

      <nav className="mkw-tabs" aria-label="Main">
        <NavLink to="/home" className={navClass}>
          <span className="tab-ic">{ICONS.home}</span> Home
        </NavLink>
        {!isOnboarding && (
          <>
            <NavLink to="/events" className={navClass}>
              <span className="tab-ic">{ICONS.events}</span> Events
            </NavLink>
            <NavLink to="/network" className={navClass}>
              <span className="tab-ic">{ICONS.network}</span> Network
            </NavLink>
            <NavLink to="/resources" className={navClass}>
              <span className="tab-ic">{ICONS.resources}</span> Resources
            </NavLink>
          </>
        )}
      </nav>

      <div className="mkw-user" ref={menuRef}>
        <button
          ref={triggerRef}
          type="button"
          className={`mkw-user-btn${onAccountPage ? ' active' : ''}`}
          aria-expanded={open}
          aria-controls="mkw-user-menu"
          aria-label="Account menu"
          onClick={() => setOpen(o => !o)}
        >
          <span className="mkw-user-av">{initials}</span>
          <svg className="mkw-user-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>

        {open && (
          <div className="mkw-menu" id="mkw-user-menu">
            <div className="mkw-menu-who">
              <b>{name}</b>
              <span>{user?.emailAddresses[0]?.emailAddress}</span>
            </div>

            <div className="mkw-menu-group">
              <div className="mkw-menu-label">Account</div>
              <Link to="/profile" className={`mkw-menu-item${location.pathname === '/profile' ? ' active' : ''}`} onClick={() => setOpen(false)}>
                {ICONS.profile} Profile
              </Link>
            </div>

            {isAdmin && (
              <div className="mkw-menu-group">
                <div className="mkw-menu-label">Organiser</div>
                {ADMIN_LINKS.map(({ tab, icon, label }) => (
                  <Link
                    key={tab}
                    to={`/admin?tab=${tab}`}
                    className={`mkw-menu-item${activeTab === tab ? ' active' : ''}`}
                    onClick={() => setOpen(false)}
                  >
                    {icon} {label}
                  </Link>
                ))}
              </div>
            )}

            <div className="mkw-menu-group">
              <button type="button" className="mkw-menu-item mkw-menu-item--danger" onClick={() => signOut(() => navigate('/login'))}>
                {ICONS.signOut} Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
