import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Check, CircleCheckBig, FileWarning, Phone, Archive, X } from 'lucide-react'
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import CaseSteps from '../../components/app/CaseSteps'
import ProtectedFile from '../../components/app/ProtectedFile'
import { api, errorMessage } from '../../lib/api'
import type { AdminReportView, Sighting } from '../../lib/types'
import AdminLayout, { ErrorBox, formatDate } from './AdminLayout'

/** /admin/reports/:id — the police verify the proof, call the reporter, then decide. */
export default function AdminReportPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const [view, setView] = useState<AdminReportView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [showReject, setShowReject] = useState(false)

  const load = useCallback(() => {
    api
      .get<AdminReportView>(`/admin/reports/${id}`)
      .then(setView)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [id, t])

  useEffect(load, [load])

  /** Every button does the same thing: confirm → POST → reload (or show the error, e.g. 409). */
  async function act(path: string, confirmText: string | null, body?: unknown) {
    if (confirmText && !window.confirm(confirmText)) return
    setIsBusy(true)
    setError(null)
    try {
      await api.post(path, body)
      setShowReject(false)
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsBusy(false)
      load() // always show the real state from the server
    }
  }

  function onReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
    void act(`/admin/reports/${id}/reject`, null, { reason })
  }

  if (!view) {
    return (
      <AdminLayout title={t('app.admin.reports.title')}>
        <ErrorBox message={error} />
        {!error && <p className="text-muted">{t('app.common.loading')}</p>}
      </AdminLayout>
    )
  }

  const { report, missing_documents: missingDocs, search_zone: zone } = view
  const lat = Number(report.last_seen_lat)
  const lng = Number(report.last_seen_lng)

  return (
    <AdminLayout title={report.child_name}>
      <Link to={`/admin/reports?status=${report.status}`} className="label-mono mb-4 inline-flex items-center gap-2 text-teal hover:text-amber-deep">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('app.admin.reports.back')}
      </Link>
      <ErrorBox message={error} />

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          {/* ── The child ── */}
          <section className="card flex flex-wrap gap-5 p-5">
            <ProtectedFile path={`/alerts/${report.public_id}/photo`} label={report.child_name} size="lg" />
            <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Info label={t('app.admin.report.status')} value={t(`app.admin.status.${report.status}`)} />
              <Info label={t('app.report.childAge')} value={String(report.child_age)} />
              <Info label={t('app.report.childGender')} value={report.child_gender ? t(`app.report.${report.child_gender}`) : '–'} />
              <Info label={t('app.report.lastSeenAt')} value={formatDate(report.last_seen_at, i18n.language)} />
              <Info label={t('app.report.lastSeenPlace')} value={report.last_seen_place ?? '–'} wide />
              <Info label={t('app.report.description')} value={report.description ?? '–'} wide />
              {report.rejection_reason && <Info label={t('app.admin.report.rejectionReason')} value={report.rejection_reason} wide />}
            </dl>
          </section>

          {/* ── The proof documents ── */}
          <section className="card p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.admin.report.proof')}</h2>
            {missingDocs.length > 0 && (
              <p className="mt-2 flex items-center gap-2 rounded-md bg-amber-soft p-2 text-sm font-semibold text-amber-deep">
                <FileWarning className="size-4 shrink-0" aria-hidden="true" />
                {t('app.admin.report.missing')} {missingDocs.map((type) => t(`app.admin.docType.${type}`)).join(', ')}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-4">
              {(report.documents ?? []).map((doc) => (
                <figure key={doc.id} className="w-28">
                  <ProtectedFile path={`/admin/reports/${report.public_id}/documents/${doc.id}`} label={t(`app.admin.docType.${doc.type}`)} />
                  <figcaption className="mt-1 text-xs font-semibold">{t(`app.admin.docType.${doc.type}`)}</figcaption>
                </figure>
              ))}
              {(report.documents ?? []).length === 0 && <p className="text-sm text-muted">{t('app.admin.report.noDocuments')}</p>}
            </div>
          </section>

          {/* ── The map: last seen point + growing search zone + sightings ── */}
          <section className="card isolate overflow-hidden p-0">
            <MapContainer center={[zone.lat, zone.lng]} zoom={13} className="h-72 w-full">
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <Circle center={[zone.lat, zone.lng]} radius={zone.radius_km * 1000} pathOptions={{ color: '#c2660e', weight: 2, fillOpacity: 0.08 }} />
              <CircleMarker center={[lat, lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#0e4d64', fillOpacity: 1 }}>
                <Tooltip>{t('app.admin.report.lastSeenPoint')}</Tooltip>
              </CircleMarker>
              {(report.sightings ?? []).map((s) => (
                <CircleMarker
                  key={s.id}
                  center={[Number(s.lat), Number(s.lng)]}
                  radius={7}
                  pathOptions={{ color: '#fff', weight: 2, fillColor: s.status === 'confirmed' ? '#c2660e' : '#6b7f88', fillOpacity: 1 }}
                >
                  <Tooltip>{formatDate(s.seen_at, i18n.language)}</Tooltip>
                </CircleMarker>
              ))}
            </MapContainer>
            <p className="label-mono border-t-2 border-teal-deep px-4 py-2 text-[0.65rem] text-teal-deep">
              {t('app.admin.report.zone', { km: zone.radius_km })}
            </p>
          </section>

          {/* ── Sightings from citizens ── */}
          <section className="card p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.admin.report.sightings')}</h2>
            {(report.sightings ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-muted">{t('app.admin.report.noSightings')}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {(report.sightings ?? []).map((sighting) => (
                  <SightingRow key={sighting.id} sighting={sighting} isBusy={isBusy} onAct={act} />
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* ── Side panel: the reporter + the decision ── */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="card p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.admin.report.reporter')}</h2>
            <p className="mt-2 font-semibold">{report.reporter_name}</p>
            <p className="text-sm text-muted">{t(`app.report.${report.relationship}`)}</p>
            {/* tel: link → one tap to call from a phone. Calling the reporter IS the verification. */}
            <a href={`tel:${report.reporter_phone}`} className="btn-secondary mt-3 w-full font-mono normal-case">
              <Phone className="size-4" aria-hidden="true" />
              {report.reporter_phone}
            </a>
            <p className="mt-2 text-xs text-pretty text-muted">{t('app.admin.report.callHint')}</p>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.admin.report.decision')}</h2>
            <CaseSteps status={report.status} compact />

            {report.status === 'pending' && !showReject && (
              <>
                <button type="button" disabled={isBusy} onClick={() => void act(`/admin/reports/${id}/approve`, t('app.admin.report.confirmApprove'))} className="btn w-full bg-teal text-white hover:bg-teal-deep">
                  <Check className="size-4" aria-hidden="true" />
                  {t('app.admin.report.approve')}
                </button>
                <button type="button" disabled={isBusy} onClick={() => setShowReject(true)} className="btn-secondary w-full">
                  <X className="size-4" aria-hidden="true" />
                  {t('app.admin.report.reject')}
                </button>
              </>
            )}

            {report.status === 'pending' && showReject && (
              <form onSubmit={onReject} className="space-y-2">
                <label className="block">
                  <span className="label-mono text-teal-deep">{t('app.admin.report.reason')}</span>
                  <textarea name="reason" required minLength={5} maxLength={255} rows={3} className="field mt-1" />
                </label>
                <div className="flex gap-2">
                  <button type="submit" disabled={isBusy} className="btn-primary flex-1">
                    {t('app.admin.report.reject')}
                  </button>
                  <button type="button" onClick={() => setShowReject(false)} className="btn-secondary">
                    {t('app.admin.cancel')}
                  </button>
                </div>
              </form>
            )}

            {report.status === 'approved' && (
              <>
                <button type="button" disabled={isBusy} onClick={() => void act(`/admin/reports/${id}/found`, t('app.admin.report.confirmFound'))} className="btn w-full bg-teal text-white hover:bg-teal-deep">
                  <CircleCheckBig className="size-4" aria-hidden="true" />
                  {t('app.admin.report.found')}
                </button>
                <button type="button" disabled={isBusy} onClick={() => void act(`/admin/reports/${id}/close`, t('app.admin.report.confirmClose'))} className="btn-secondary w-full">
                  <Archive className="size-4" aria-hidden="true" />
                  {t('app.admin.report.close')}
                </button>
              </>
            )}

            {(report.status === 'rejected' || report.status === 'found' || report.status === 'closed') && (
              <p className="text-sm text-muted">
                {t('app.admin.report.done', { date: formatDate(report.reviewed_at, i18n.language), name: report.reviewer?.name ?? '–' })}
              </p>
            )}
          </section>
        </aside>
      </div>
    </AdminLayout>
  )
}

function Info({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <dt className="label-mono text-[0.65rem] text-muted">{label}</dt>
      <dd className="font-semibold text-teal-deep">{value}</dd>
    </div>
  )
}

function SightingRow({ sighting, isBusy, onAct }: { sighting: Sighting; isBusy: boolean; onAct: (path: string, confirmText: string | null) => Promise<void> }) {
  const { t, i18n } = useTranslation()
  const tone = sighting.status === 'confirmed' ? 'border-amber-deep' : sighting.status === 'dismissed' ? 'border-line opacity-60' : 'border-teal'

  return (
    <li className={`flex flex-wrap gap-4 rounded-md border-l-4 bg-cream p-3 ${tone}`}>
      <ProtectedFile path={`/admin/sightings/${sighting.id}/photo`} label={t('app.admin.report.sightingPhoto')} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-teal-deep">
          {formatDate(sighting.seen_at, i18n.language)} · {t(`app.admin.sightingStatus.${sighting.status}`)}
        </p>
        <p className="mt-1 text-pretty">{sighting.note ?? '–'}</p>
        {sighting.witness_phone && (
          <a href={`tel:${sighting.witness_phone}`} className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-teal underline">
            <Phone className="size-3" aria-hidden="true" />
            {sighting.witness_phone}
          </a>
        )}
      </div>
      {sighting.status === 'pending' && (
        <div className="flex flex-col gap-2">
          <button type="button" disabled={isBusy} onClick={() => void onAct(`/admin/sightings/${sighting.id}/confirm`, t('app.admin.report.confirmSighting'))} className="btn bg-teal px-3 text-white">
            {t('app.admin.report.confirm')}
          </button>
          <button type="button" disabled={isBusy} onClick={() => void onAct(`/admin/sightings/${sighting.id}/dismiss`, null)} className="btn-secondary px-3">
            {t('app.admin.report.dismiss')}
          </button>
        </div>
      )}
    </li>
  )
}
