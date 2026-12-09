import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BatteryMedium, MapPin, Plus, Siren } from 'lucide-react'
import ParentLayout, { AlertStatusBadge, StateBadge, deviceState } from '../../components/app/ParentLayout'
import PrivateImage from '../../components/app/PrivateImage'
import { ErrorBox } from '../../components/app/ui'
import { api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { Child, ChildListItem } from '../../lib/types'

const POLL_MS = 5000

export function ChildAvatar({ child, size = 'size-16' }: { child: Child; size?: string }) {
  if (child.has_photo) {
    return <PrivateImage path={`/my/children/${child.public_id}/photo`} alt="" className={`${size} shrink-0 rounded-full border-2 border-teal-deep`} />
  }
  return (
    <div aria-hidden="true" className={`${size} grid shrink-0 place-items-center rounded-full border-2 border-teal-deep bg-teal-soft text-2xl font-bold text-teal-deep`}>
      {child.name.charAt(0)}
    </div>
  )
}

/** /me: every child at a glance (live status of their device, active alert) + quick actions. */
export default function MeHomePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [items, setItems] = useState<ChildListItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () =>
      api
        .get<{ data: ChildListItem[] }>('/my/children')
        .then((res) => {
          if (cancelled) return
          setItems(res.data)
          setError(null)
        })
        .catch((err) => !cancelled && setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
    void load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [t])

  const unread = items?.reduce((sum, i) => sum + i.devices.reduce((s, d) => s + (d.unread_alerts ?? 0), 0), 0) ?? 0

  return (
    <ParentLayout
      title={t('app.me.hello', { name: user?.name.split(' ')[0] ?? '' })}
      actions={
        <Link to="/me/children?new=1" className="btn-secondary">
          <Plus className="size-4" aria-hidden="true" />
          {t('app.me.children.add')}
        </Link>
      }
    >
      <ErrorBox message={error} />

      {unread > 0 && (
        <p role="status" className="mb-4 rounded-md border-2 border-amber-deep bg-amber-soft p-3 font-semibold text-amber-deep">
          {t('app.me.unread', { count: unread })}
        </p>
      )}

      {items === null ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : items.length === 0 ? (
        <div className="card p-6">
          <h2 className="text-2xl text-teal-deep">{t('app.me.empty.title')}</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-pretty">
            <li>{t('app.me.empty.step1')}</li>
            <li>{t('app.me.empty.step2')}</li>
            <li>{t('app.me.empty.step3')}</li>
          </ol>
          <Link to="/me/children?new=1" className="btn-primary mt-5">
            {t('app.me.children.add')}
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map(({ child, devices, active_alert }) => (
            <li key={child.public_id} className="card flex flex-col p-4">
              <div className="flex items-center gap-3">
                <ChildAvatar child={child} />
                <div className="min-w-0">
                  <h2 className="truncate text-2xl text-teal-deep">{child.name}</h2>
                  <p className="text-sm text-muted">{child.age !== null ? t('app.me.age', { count: child.age }) : '–'}</p>
                </div>
              </div>

              <div className="mt-4 flex-1 space-y-2">
                {devices.length === 0 ? (
                  <p className="text-sm text-muted">
                    {t('app.me.noDevice')}{' '}
                    <Link to="/me/devices" className="font-semibold text-teal underline underline-offset-4">
                      {t('app.me.devices.claimTitle')}
                    </Link>
                  </p>
                ) : (
                  devices.map((d) => (
                    <div key={d.tracker.public_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-cream px-3 py-2">
                      <StateBadge state={deviceState(d)} />
                      <span className="flex items-center gap-1 font-mono text-xs text-muted tabular-nums">
                        <BatteryMedium className="size-4" aria-hidden="true" />
                        {d.tracker.battery ?? '–'}%
                      </span>
                      <Link to={`/tracker?id=${d.tracker.public_id}`} className="label-mono flex items-center gap-1 text-[0.7rem] text-teal underline underline-offset-4">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {t('app.me.openMap')}
                      </Link>
                      {(d.tracker.zones?.length ?? 0) === 0 && (
                        <Link to={`/tracker?id=${d.tracker.public_id}#zones`} className="w-full rounded-md bg-amber-soft px-2 py-1 text-xs font-semibold text-amber-deep underline underline-offset-4">
                          {t('app.me.setZone')}
                        </Link>
                      )}
                    </div>
                  ))
                )}
                {active_alert && (
                  <Link to="/me/alerts" className="flex items-center justify-between gap-2 rounded-md border-2 border-amber-deep bg-amber-soft px-3 py-2 text-sm font-semibold text-amber-deep">
                    {t('app.me.activeAlert')}
                    <AlertStatusBadge status={active_alert.status} />
                  </Link>
                )}
              </div>

              {!active_alert && (
                <Link to={`/me/children/${child.public_id}/alert`} className="btn-primary mt-4 w-full">
                  <Siren className="size-4" aria-hidden="true" />
                  {t('app.me.raiseAlert')}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </ParentLayout>
  )
}
