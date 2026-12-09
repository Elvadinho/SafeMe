import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Baby, Cpu, LayoutDashboard, MapPin, Siren } from 'lucide-react'
import AppLayout from './AppLayout'
import type { ReportStatus, TrackerListItem } from '../../lib/types'

/** The frame of every parent page (/me/...): the app header + a side menu, like the admin space. */
export default function ParentLayout({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()

  const links = [
    { to: '/me', label: t('app.me.menu.overview'), Icon: LayoutDashboard, end: true },
    { to: '/me/children', label: t('app.me.menu.children'), Icon: Baby, end: false },
    { to: '/me/devices', label: t('app.me.menu.devices'), Icon: Cpu, end: false },
    { to: '/tracker', label: t('app.me.menu.map'), Icon: MapPin, end: false },
    { to: '/me/alerts', label: t('app.me.menu.alerts'), Icon: Siren, end: false },
  ]

  return (
    <AppLayout>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 md:grid-cols-[13rem_1fr]">
        <nav aria-label={t('app.me.menu.label')} className="md:sticky md:top-24 md:self-start">
          <p className="label-mono mb-2 hidden text-amber-deep md:block">{t('app.me.menu.label')}</p>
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
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-4xl text-balance text-teal-deep">{title}</h1>
            {actions}
          </div>
          {children}
        </section>
      </div>
    </AppLayout>
  )
}

export type DeviceState = 'safe' | 'outside' | 'sos' | 'offline' | 'unknown'

/** One state per device, same rule as the live map: red ONLY for SOS. */
export function deviceState(item: Pick<TrackerListItem, 'status' | 'is_online'>): DeviceState {
  if (item.status === 'unknown') return 'unknown'
  if (!item.is_online) return 'offline'
  return item.status
}

const BADGE: Record<DeviceState, string> = {
  safe: 'border-teal bg-teal-soft text-teal-deep',
  outside: 'border-amber-deep bg-amber-soft text-amber-deep',
  sos: 'border-red-700 bg-red-50 text-red-800',
  offline: 'border-slate bg-white text-slate',
  unknown: 'border-line bg-white text-muted',
}

const PILL = 'label-mono inline-flex h-7 items-center whitespace-nowrap rounded-full border-2 px-2.5 text-[0.65rem]'

export function StateBadge({ state }: { state: DeviceState }) {
  const { t } = useTranslation()
  return <span className={`${PILL} ${BADGE[state]}`}>{t(`app.me.state.${state}`)}</span>
}

const ALERT_TONE: Record<string, string> = {
  approved: 'border-amber-deep bg-amber-soft text-amber-deep',
  found: 'border-teal bg-teal-soft text-teal-deep',
  rejected: 'border-red-700 bg-red-50 text-red-800',
}

/** Small colored pill for an alert status (pending / approved / found...). */
export function AlertStatusBadge({ status }: { status: ReportStatus }) {
  const { t } = useTranslation()
  return <span className={`${PILL} ${ALERT_TONE[status] ?? 'border-line bg-white text-muted'}`}>{t(`app.me.alertStatus.${status}`)}</span>
}
