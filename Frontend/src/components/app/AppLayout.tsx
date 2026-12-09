import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Navigate, useLocation } from 'react-router'
import { matchPath } from 'react-router'
import { ClipboardList, FileSearch, LayoutDashboard, LogIn, LogOut, Menu, Newspaper, PlayCircle, ShieldCheck, Siren, X } from 'lucide-react'
import LanguageSwitcher from '../landing/LanguageSwitcher'
import Logo from '../landing/Logo'
import { DEMO_ENABLED } from '../../demo/config'
import { useAuth } from '../../lib/auth'
import type { User } from '../../lib/types'

// The frame of every app page: teal header (same links everywhere) + cream page.
export default function AppLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const [isOpen, setIsOpen] = useState(false) // the phone menu

  // Same order on every page. Optional links only appear when they make sense.
  const links = [
    { to: '/feed', label: t('app.nav.feed'), Icon: Newspaper, also: '/alerts' },
    { to: '/documents', label: t('app.nav.documents'), Icon: FileSearch },
    ...(user ? [{ to: '/me', label: t('app.nav.mySpace'), Icon: LayoutDashboard }] : [{ to: '/suivi', label: t('app.nav.follow'), Icon: ClipboardList }]),
    ...(canModerate(user) ? [{ to: '/admin', label: t('app.nav.admin'), Icon: ShieldCheck }] : []),
    ...(DEMO_ENABLED ? [{ to: '/demo', label: t('nav.demo'), Icon: PlayCircle }] : []),
  ]

  const { pathname } = useLocation()
  // "/alerts" (the map) belongs to the same menu entry as "/feed" (the list)
  const classFor = (also?: string) => ({ isActive }: { isActive: boolean }) =>
    linkClass({ isActive: isActive || (also !== undefined && matchPath(`${also}/*`, pathname) !== null) })

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `label-mono flex h-10 items-center gap-2 rounded-md px-3 transition-colors duration-150 ${
      isActive ? 'bg-white/15 text-amber' : 'text-white/80 hover:text-amber'
    }`

  const account = user ? (
    <button type="button" onClick={() => void logout()} className="label-mono flex h-10 items-center gap-2 rounded-md px-3 text-white/80 hover:text-amber">
      <LogOut className="size-4" aria-hidden="true" />
      {t('app.nav.logout')}
    </button>
  ) : (
    <NavLink to="/login" className={linkClass}>
      <LogIn className="size-4" aria-hidden="true" />
      {t('app.nav.login')}
    </NavLink>
  )

  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      {/* z-[1000]: above the Leaflet map layers (they use z-index up to 800) */}
      <header className="sticky top-0 z-[1000] border-b-2 border-teal-deep bg-teal">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" aria-label={t('app.nav.home')} className="shrink-0 rounded-md">
            <Logo tone="dark" />
          </Link>

          {/* Desktop: everything in one row */}
          <nav className="hidden items-center gap-1 xl:flex" aria-label={t('nav.main')}>
            {links.map(({ to, label, Icon, also }) => (
              <NavLink key={to} to={to} className={classFor(also)}>
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <LanguageSwitcher tone="dark" />
            </div>
            {/* The ONE primary action of the app, always visible */}
            <Link to="/report" className="btn-primary h-10 min-h-0 px-3">
              <Siren className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t('app.nav.report')}</span>
            </Link>
            <div className="hidden xl:block">{account}</div>
            <button
              type="button"
              onClick={() => setIsOpen((open) => !open)}
              aria-expanded={isOpen}
              aria-controls="app-menu"
              aria-label={isOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              className="grid size-11 place-items-center rounded-md text-white xl:hidden"
            >
              {isOpen ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Phone / tablet menu */}
        {isOpen && (
          <nav id="app-menu" aria-label={t('nav.main')} className="border-t-2 border-teal-deep bg-teal px-4 pb-4 xl:hidden" onClick={() => setIsOpen(false)}>
            <ul className="mx-auto max-w-6xl space-y-1 pt-2">
              {links.map(({ to, label, Icon, also }) => (
                <li key={to}>
                  <NavLink to={to} className={classFor(also)}>
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </NavLink>
                </li>
              ))}
              <li>{account}</li>
            </ul>
            <div className="mt-3 sm:hidden" onClick={(e) => e.stopPropagation()}>
              <LanguageSwitcher tone="dark" />
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>
    </div>
  )
}

/** Admin and super admin: they can moderate. */
export function canModerate(user: User | null): boolean {
  return user?.role === 'admin' || user?.role === 'super_admin'
}

/**
 * Pages for some roles only (e.g. the admin dashboard).
 * This only HIDES the page: the real protection is the API, which answers 403 to anyone else.
 */
export function RequireRole({ roles, children }: { roles: User['role'][]; children: ReactNode }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  return (
    <RequireAuth>
      {user && roles.includes(user.role) ? (
        children
      ) : (
        <p role="alert" className="p-8 text-center font-semibold text-amber-deep">
          {t('app.admin.forbidden')}
        </p>
      )}
    </RequireAuth>
  )
}

/** Pages that need a login: waits while checking the saved token, redirects to /login if logged out. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()

  if (isLoading) return <p className="p-8 text-center text-muted">{t('app.common.loading')}</p>
  // keep the ?query too (e.g. /tracker?demo=safe), so we come back to the exact same page
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  return children
}
