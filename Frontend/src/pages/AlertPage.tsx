import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { ArrowLeft, Clock, Eye, Lock, MapPin, Share2 } from 'lucide-react'
import AlertComments from '../components/app/AlertComments'
import AlertPoster from '../components/app/AlertPoster'
import { alertShareUrl } from '../lib/poster'
import AppLayout from '../components/app/AppLayout'
import FilePreviewInput from '../components/app/FilePreviewInput'
import PlaceSearch from '../components/app/PlaceSearch'
import SuccessCard from '../components/app/SuccessCard'
import { api, apiUrl, ApiError, errorMessage } from '../lib/api'
import type { PublicAlertView } from '../lib/types'
import { ErrorBox, Field, formatDate, nowLocal, scrollToFirstError } from '../components/app/ui'

/** /alerts/:id — one alert, its search zone, and the "I saw this child" form. */
export default function AlertPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const [view, setView] = useState<PublicAlertView | null>(null)
  const [error, setError] = useState<string | null>(null)

  // The sighting form
  const [place, setPlace] = useState('')
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null)
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({})
  const [formMessage, setFormMessage] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [sent, setSent] = useState(false)

  // Opened from a poster or a shared link (?tip=1): go straight to the "I saw this child" form
  const [searchParams] = useSearchParams()
  const wantsTip = searchParams.get('tip') === '1'
  const tipForm = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!wantsTip || !view) return
    tipForm.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    tipForm.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  }, [wantsTip, view])

  useEffect(() => {
    api
      .get<PublicAlertView>(`/alerts/${id}`)
      .then(setView)
      .catch((err) => setError(err instanceof ApiError && err.status === 404 ? t('app.alerts.notFound') : errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [id, t])

  async function sendSighting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!point) return setFormMessage(t('app.report.pickLocation'))

    const form = new FormData(event.currentTarget)
    const body = new FormData()
    body.append('lat', String(point.lat))
    body.append('lng', String(point.lng))
    body.append('seen_at', new Date(String(form.get('seen_at'))).toISOString())
    for (const key of ['note', 'witness_phone']) {
      const value = String(form.get(key) ?? '').trim()
      if (value) body.append(key, value)
    }
    const photo = form.get('photo')
    if (photo instanceof File && photo.size > 0) body.append('photo', photo)

    setFormErrors({})
    setFormMessage(null)
    setIsSending(true)
    try {
      await api.post(`/alerts/${id}/sightings`, body)
      setSent(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setFormErrors(err.errors)
        setFormMessage(t('app.common.fixFields'))
        scrollToFirstError()
      } else if (err instanceof ApiError && err.status === 429) {
        setFormMessage(t('app.common.tooMany'))
      } else {
        setFormMessage(errorMessage(err, t('app.common.network'), t('app.common.error')))
      }
    } finally {
      setIsSending(false)
    }
  }

  if (!view) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl px-4 py-10">
          <ErrorBox message={error} />
          {!error && <p className="text-muted">{t('app.common.loading')}</p>}
          <Link to="/alerts" className="label-mono text-teal underline">{t('app.alerts.back')}</Link>
        </div>
      </AppLayout>
    )
  }

  const { alert, search_zone: zone, sightings } = view
  const pageUrl = alertShareUrl(alert.public_id) // always the public link that opens the tip form
  // WhatsApp share: only the public link (never a phone number)
  const shareUrl = `https://wa.me/?text=${encodeURIComponent(`${t('app.alerts.shareText', { name: alert.child_name })} ${pageUrl}`)}`
  const fieldError = (name: string) => formErrors[name]?.[0]
  const isFound = alert.status === 'found'

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link to="/alerts" className="label-mono mb-4 inline-flex items-center gap-2 text-teal hover:text-amber-deep">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('app.alerts.back')}
        </Link>

        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          <div className="space-y-6">
            {/* ── The child ── */}
            <section className="card flex flex-wrap gap-5 p-5">
              <img src={apiUrl(`/alerts/${alert.public_id}/photo`)} alt={alert.child_name} className="size-40 rounded-lg object-cover outline outline-1 -outline-offset-1 outline-black/10" />
              <div className="min-w-0 flex-1">
                <p className={`label-mono inline-block rounded px-2 py-1 text-[0.65rem] text-white ${isFound ? 'bg-teal' : 'bg-amber-deep'}`}>
                  {isFound ? t('app.feed.found') : t('app.alerts.badge')}
                </p>
                <h1 className="mt-2 text-5xl text-balance text-teal-deep">{alert.child_name}</h1>
                <p className="mt-1 font-semibold">
                  {t('app.admin.reports.age', { age: alert.child_age })}
                  {alert.child_gender && ` · ${t(`app.report.${alert.child_gender}`)}`}
                </p>
                <p className="mt-3 flex items-center gap-2 text-sm"><MapPin className="size-4 text-amber-deep" aria-hidden="true" />{alert.last_seen_place ?? '–'}</p>
                <p className="mt-1 flex items-center gap-2 text-sm"><Clock className="size-4 text-amber-deep" aria-hidden="true" />{formatDate(alert.last_seen_at, i18n.language)}</p>
                {alert.description && <p className="mt-3 text-pretty">{alert.description}</p>}
                {!isFound && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <AlertPoster alert={alert} />
                    <a href={shareUrl} target="_blank" rel="noreferrer" className="btn-secondary">
                      <Share2 className="size-4" aria-hidden="true" />
                      {t('app.alerts.share')}
                    </a>
                  </div>
                )}
              </div>
            </section>

            {/* ── The map ── */}
            <section className="card isolate overflow-hidden p-0">
              <MapContainer center={[zone.lat, zone.lng]} zoom={13} scrollWheelZoom={false} className="h-80 w-full">
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <Circle center={[zone.lat, zone.lng]} radius={zone.radius_km * 1000} pathOptions={{ color: '#c2660e', weight: 2, fillOpacity: 0.1 }} />
                <CircleMarker center={[Number(alert.last_seen_lat), Number(alert.last_seen_lng)]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#0e4d64', fillOpacity: 1 }}>
                  <Tooltip>{t('app.admin.report.lastSeenPoint')}</Tooltip>
                </CircleMarker>
                {sightings.map((s) => (
                  <CircleMarker key={s.id} center={[Number(s.lat), Number(s.lng)]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#c2660e', fillOpacity: 1 }}>
                    <Tooltip>{formatDate(s.seen_at, i18n.language)}</Tooltip>
                  </CircleMarker>
                ))}
              </MapContainer>
              <p className="label-mono border-t-2 border-teal-deep px-4 py-2 text-[0.65rem] text-teal-deep">
                {t('app.admin.report.zone', { km: zone.radius_km })} · {t('app.alerts.confirmedSightings', { count: sightings.length })}
              </p>
            </section>

            <AlertComments alertId={alert.public_id} canWrite={!isFound} />
          </div>

          {/* ── "I saw this child" (PRIVATE tip) ── */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            {isFound ? (
              <SuccessCard title={t('app.feed.found')} text={t('app.feed.foundText')}>
                <Link to="/feed" className="btn-secondary w-full">{t('app.feed.back')}</Link>
              </SuccessCard>
            ) : sent ? (
              <SuccessCard title={t('app.alerts.sentTitle')} text={t('app.alerts.sentText')}>
                <Link to="/alerts" className="btn-secondary w-full">{t('app.alerts.back')}</Link>
              </SuccessCard>
            ) : (
              <form id="tip" ref={tipForm} onSubmit={sendSighting} className="card scroll-mt-24 space-y-4 p-5" noValidate>
                <h2 className="flex items-center gap-2 text-3xl text-teal-deep">
                  <Eye className="size-6 text-amber-deep" aria-hidden="true" />
                  {t('app.alerts.sawTitle')}
                </h2>
                <p className="text-sm text-pretty text-muted">{t('app.alerts.sawText')}</p>
                <p className="flex items-start gap-2 rounded-md bg-teal-soft p-3 text-sm font-semibold text-teal-deep">
                  <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {t('app.alerts.privateTip')}
                </p>

                <Field label={t('app.alerts.where')} error={fieldError('lat') ?? fieldError('lng')}>
                  <PlaceSearch name="place" value={place} onChange={setPlace} onPick={(p) => setPoint({ lat: p.lat, lng: p.lng })} placeholder={t('app.places.placeholder')} />
                </Field>
                <Field label={t('app.alerts.when')} error={fieldError('seen_at')}>
                  <input name="seen_at" type="datetime-local" required max={nowLocal()} defaultValue={nowLocal()} className="field" />
                </Field>
                <Field label={t('app.alerts.note')} error={fieldError('note')}>
                  <textarea name="note" rows={3} maxLength={1000} placeholder={t('app.alerts.notePlaceholder')} className="field" />
                </Field>
                <Field label={t('app.alerts.photo')} error={fieldError('photo')}>
                  <FilePreviewInput name="photo" accept="image/jpeg,image/png,image/webp" />
                </Field>
                <Field label={t('app.alerts.phone')} error={fieldError('witness_phone')}>
                  <input name="witness_phone" type="tel" autoComplete="tel" placeholder="6 90 00 00 00" className="field" />
                </Field>

                <ErrorBox message={formMessage} />
                <button type="submit" disabled={isSending} className="btn-primary w-full">
                  {isSending ? t('app.report.sending') : t('app.alerts.send')}
                </button>
                <p className="text-xs text-muted">{t('app.alerts.emergency')}</p>
              </form>
            )}
          </aside>
        </div>
      </div>
    </AppLayout>
  )
}
