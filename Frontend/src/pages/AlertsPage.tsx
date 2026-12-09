import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Clock, LocateFixed, MapPin } from 'lucide-react'
import AppLayout from '../components/app/AppLayout'
import ViewSwitch from '../components/app/ViewSwitch'
import { api, apiUrl, errorMessage } from '../lib/api'
import type { PublicAlert } from '../lib/types'
import { ErrorBox, formatDate } from '../components/app/ui'

const NEAR_ME_KM = 20
type Position = { lat: number; lng: number }

/** /alerts — every verified alert, on a map and in a list. "Near me" uses the browser's location. */
export default function AlertsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [alerts, setAlerts] = useState<PublicAlert[] | null>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)

  const load = useCallback(
    (near: Position | null) => {
      const query = near ? `?lat=${near.lat}&lng=${near.lng}&radius_km=${NEAR_ME_KM}` : ''
      api
        .get<{ data: PublicAlert[] }>(`/alerts${query}`)
        .then((res) => setAlerts(res.data))
        .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
    },
    [t],
  )

  useEffect(() => load(null), [load])

  function nearMe() {
    if (!('geolocation' in navigator)) return setError(t('app.alerts.noLocation'))
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setPosition(here)
        setIsLocating(false)
        load(here)
      },
      () => {
        setIsLocating(false)
        setError(t('app.alerts.noLocation')) // refused or unavailable: the full list stays
      },
      { enableHighAccuracy: false, timeout: 10_000 },
    )
  }

  function showAll() {
    setPosition(null)
    load(null)
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-4xl text-balance text-teal-deep">{t('app.feed.title')}</h1>
          <ViewSwitch />
        </div>
        <p className="mt-3 max-w-prose text-pretty text-muted">{t('app.alerts.text')}</p>

        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={nearMe} disabled={isLocating} className="btn-primary">
            <LocateFixed className="size-4" aria-hidden="true" />
            {isLocating ? t('app.alerts.locating') : t('app.alerts.nearMe', { km: NEAR_ME_KM })}
          </button>
          {position && (
            <button type="button" onClick={showAll} className="btn-secondary">
              {t('app.alerts.showAll')}
            </button>
          )}
        </div>
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          {/* ── The map (isolate: stays under the sticky header) ── */}
          <section className="card isolate h-[50vh] overflow-hidden p-0 lg:h-[34rem]">
            <MapContainer
              key={position ? 'near' : 'all'} // a new center → a new map
              center={position ? [position.lat, position.lng] : [5.6, 12.3]}
              zoom={position ? 11 : 6}
              scrollWheelZoom={false}
              className="h-full w-full"
            >
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {position && <CircleMarker center={[position.lat, position.lng]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#0e4d64', fillOpacity: 1 }} />}
              {(alerts ?? []).map(({ alert, search_zone: zone }) => (
                <Circle
                  key={alert.public_id}
                  center={[zone.lat, zone.lng]}
                  radius={zone.radius_km * 1000}
                  pathOptions={{ color: '#c2660e', weight: 2, fillOpacity: 0.12 }}
                  eventHandlers={{ click: () => navigate(`/alerts/${alert.public_id}`) }}
                >
                  <Tooltip>{alert.child_name}</Tooltip>
                </Circle>
              ))}
            </MapContainer>
          </section>

          {/* ── The list ── */}
          <section aria-live="polite">
            {!alerts ? (
              <p className="text-muted">{t('app.common.loading')}</p>
            ) : alerts.length === 0 ? (
              <p className="card p-5 text-pretty">{position ? t('app.alerts.noneNear', { km: NEAR_ME_KM }) : t('app.alerts.none')}</p>
            ) : (
              <ul className="space-y-3">
                {alerts.map(({ alert, search_zone: zone, distance_km: distance }) => (
                  <li key={alert.public_id}>
                    <Link to={`/alerts/${alert.public_id}`} className="card flex gap-4 p-3 hover:bg-cream">
                      <img
                        src={apiUrl(`/alerts/${alert.public_id}/photo`)}
                        alt={alert.child_name}
                        className="size-20 shrink-0 rounded-lg object-cover outline outline-1 -outline-offset-1 outline-black/10"
                        loading="lazy"
                      />
                      <div className="min-w-0 text-sm">
                        <p className="text-lg font-bold text-teal-deep">
                          {alert.child_name} <span className="font-normal text-muted">· {t('app.admin.reports.age', { age: alert.child_age })}</span>
                        </p>
                        <p className="flex items-center gap-1 text-muted">
                          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{alert.last_seen_place ?? '–'}</span>
                        </p>
                        <p className="flex items-center gap-1 text-muted">
                          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                          {formatDate(alert.last_seen_at, i18n.language)}
                        </p>
                        <p className="label-mono mt-1 text-[0.65rem] text-amber-deep">
                          {t('app.alerts.zone', { km: zone.radius_km })}
                          {distance !== null && ` · ${t('app.alerts.distance', { km: distance })}`}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  )
}
