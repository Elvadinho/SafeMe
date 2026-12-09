import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { ArrowLeft, BatteryMedium, Eye } from 'lucide-react'
import { StateBadge, deviceState } from '../../components/app/ParentLayout'
import TrackerMap from '../../components/app/TrackerMap'
import { api, errorMessage } from '../../lib/api'
import type { TrackerDashboard } from '../../lib/types'
import AdminLayout, { ErrorBox, formatDate } from './AdminLayout'

type AdminDeviceView = TrackerDashboard & { owner: { name: string; email: string; phone: string | null } | null }

/**
 * /admin/devices/:id: the live position of one device, for an investigation.
 * EVERY opening is written in the audit log by the API (who looked, when, from where).
 */
export default function AdminDevicePage() {
  const { id = '' } = useParams()
  const { t, i18n } = useTranslation()
  const [view, setView] = useState<AdminDeviceView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<AdminDeviceView>(`/admin/devices/${id}`)
      .then(setView)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [id, t])

  const tracker = view?.tracker

  return (
    <AdminLayout title={tracker ? `${tracker.serial ?? ''} · ${tracker.child?.name ?? tracker.child_name ?? '–'}` : t('app.admin.devices.title')}>
      <Link to="/admin/devices" className="label-mono mb-4 inline-flex items-center gap-2 text-teal hover:text-amber-deep">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('app.admin.devices.title')}
      </Link>
      <p className="mb-4 flex items-center gap-2 rounded-md border-2 border-amber-deep bg-amber-soft p-3 text-sm font-semibold text-amber-deep">
        <Eye className="size-4 shrink-0" aria-hidden="true" />
        {t('app.admin.device.audited')}
      </p>
      <ErrorBox message={error} />

      {view && tracker && (
        <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
          <section className="card isolate h-[60vh] overflow-hidden p-0">
            <TrackerMap zones={view.zones} trail={view.trail} status={view.status} isOnline={view.is_online} />
          </section>
          <aside className="card space-y-3 p-4 text-sm">
            <StateBadge state={deviceState(view)} />
            <p className="flex items-center gap-1 font-mono tabular-nums">
              <BatteryMedium className="size-4" aria-hidden="true" />
              {tracker.battery ?? '–'}%
            </p>
            <p>
              <span className="label-mono block text-[0.65rem] text-muted">{t('app.admin.devices.lastSignal')}</span>
              {formatDate(tracker.last_seen_at, i18n.language)}
            </p>
            <p>
              <span className="label-mono block text-[0.65rem] text-muted">{t('app.admin.devices.owner')}</span>
              {view.owner ? (
                <>
                  <strong>{view.owner.name}</strong>
                  <br />
                  {view.owner.email}
                  {view.owner.phone && (
                    <>
                      <br />
                      <a href={`tel:${view.owner.phone}`} className="font-semibold text-teal underline">
                        {view.owner.phone}
                      </a>
                    </>
                  )}
                </>
              ) : (
                '–'
              )}
            </p>
            <p>
              <span className="label-mono block text-[0.65rem] text-muted">{t('app.zones.title')}</span>
              {view.zones.map((z) => z.name).join(', ') || '–'}
            </p>
          </aside>
        </div>
      )}
    </AdminLayout>
  )
}
