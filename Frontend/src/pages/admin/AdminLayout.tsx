import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Cpu, FileSearch, History, LayoutDashboard, MessageSquareWarning, Siren, Users } from 'lucide-react'
import AppLayout from '../../components/app/AppLayout'
import { useAuth } from '../../lib/auth'

/** The frame of every /admin page: the app header + a side menu. */
export default function AdminLayout({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation()
  const { user } = useAuth()

  const links = [
    { to: '/admin', label: t('app.admin.menu.overview'), Icon: LayoutDashboard, end: true },
    { to: '/admin/reports', label: t('app.admin.menu.reports'), Icon: Siren, end: false },
    { to: '/admin/comments', label: t('app.admin.menu.comments'), Icon: MessageSquareWarning, end: false },
    { to: '/admin/devices', label: t('app.admin.menu.devices'), Icon: Cpu, end: false },
    { to: '/admin/documents', label: t('app.admin.menu.documents'), Icon: FileSearch, end: false },
    // Only the super admin manages accounts and reads the audit trail (the API refuses the others anyway)
    ...(user?.role === 'super_admin'
      ? [
          { to: '/admin/users', label: t('app.admin.menu.users'), Icon: Users, end: false },
          { to: '/admin/audit', label: t('app.admin.menu.audit'), Icon: History, end: false },
        ]
      : []),
  ]

  return (
    <AppLayout>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 md:grid-cols-[13rem_1fr]">
        <nav aria-label={t('app.admin.menu.label')} className="md:sticky md:top-24 md:self-start">
          <p className="label-mono mb-2 hidden text-amber-deep md:block">
            {user?.role === 'super_admin' ? t('app.admin.superAdmin') : t('app.admin.police')}
          </p>
          <ul className="flex gap-2 overflow-x-auto md:flex-col">
            {links.map(({ to, label, Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex h-11 items-center gap-2 whitespace-nowrap rounded-md border-2 px-3 text-sm font-semibold transition-colors ${
                      isActive ? 'border-teal-deep bg-teal text-white shadow-hard-sm' : 'border-transparent text-teal-deep hover:bg-white'
                    }`
                  }
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <section className="min-w-0">
          <h1 className="mb-6 text-4xl text-balance text-teal-deep">{title}</h1>
          {children}
        </section>
      </div>
    </AppLayout>
  )
}

/** Tabs to filter a list by status (pending / approved…). */
export function StatusTabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-2 overflow-x-auto">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          onClick={() => onChange(option.value)}
          className={`label-mono h-10 whitespace-nowrap rounded-md border-2 px-3 text-[0.7rem] ${
            option.value === value ? 'border-teal-deep bg-amber text-teal-deep' : 'border-line bg-white text-muted hover:border-teal'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

// Shared helpers, re-exported so the admin pages can import them from here
export { ErrorBox, formatDate } from '../../components/app/ui'
