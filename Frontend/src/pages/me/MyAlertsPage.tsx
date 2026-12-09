import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { CheckCircle2, ExternalLink, Lock, MapPin, MessageCircle, XCircle } from 'lucide-react'
import ParentLayout, { AlertStatusBadge } from '../../components/app/ParentLayout'
import AlertPoster from '../../components/app/AlertPoster'
import CaseSteps from '../../components/app/CaseSteps'
import PrivateImage from '../../components/app/PrivateImage'
import { ErrorBox, formatDate } from '../../components/app/ui'
import { api, errorMessage } from '../../lib/api'
import type { MyAlert, MyAlertView } from '../../lib/types'

/**
 * /me/alerts: the alerts raised by this parent, their review status, the PRIVATE tips
 * people sent (only this parent and the police see them), and "my child is found".
 */
export default function MyAlertsPage() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const [alerts, setAlerts] = useState<MyAlert[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [view, setView] = useState<MyAlertView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const created = (location.state as { created?: boolean } | null)?.created

  const showError = useCallback((err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))), [t])

  const load = useCallback(() => {
    api
      .get<{ data: MyAlert[] }>('/my/alerts')
      .then((res) => {
        setAlerts(res.data)
        setOpenId((id) => id ?? res.data.find((a) => a.status === 'approved' || a.status === 'pending')?.public_id ?? null)
      })
      .catch(showError)
  }, [showError])
  useEffect(load, [load])

  // Tips arrive at any time: refresh the open alert every 15 s
  useEffect(() => {
    if (!openId) return setView(null)
    let cancelled = false
    const fetchView = () =>
      api
        .get<MyAlertView>(`/my/alerts/${openId}`)
        .then((res) => !cancelled && setView(res))
        .catch(showError)
    void fetchView()
    const timer = setInterval(fetchView, 15_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [openId, showError])

  async function finish(alert: MyAlert, action: 'found' | 'close') {
    const question = action === 'found' ? t('app.me.alerts.confirmFound', { name: alert.child_name }) : t('app.me.alerts.confirmClose')
    if (!window.confirm(question)) return
    try {
      await api.post(`/my/alerts/${alert.public_id}/${action}`)
      load()
      setOpenId(null)
    } catch (err) {
      showError(err)
    }
  }

  return (
    <ParentLayout title={t('app.me.alerts.title')}>
      <ErrorBox message={error} />
      {created && (
        <p role="status" className="mb-4 rounded-md border-2 border-teal bg-teal-soft p-3 text-sm font-semibold text-teal-deep">
          {t('app.me.alerts.created')}
        </p>
      )}

      {alerts === null ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : alerts.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.me.alerts.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {alerts.map((alert) => {
            const isOpen = alert.public_id === openId
            const active = alert.status === 'pending' || alert.status === 'approved'
            return (
              <li key={alert.public_id} className={`card p-4 ${isOpen ? 'ring-2 ring-amber' : ''}`}>
                <button type="button" onClick={() => setOpenId(isOpen ? null : alert.public_id)} className="flex w-full flex-wrap items-center justify-between gap-3 text-left" aria-expanded={isOpen}>
                  <span>
                    <span className="block text-xl font-semibold text-teal-deep">{alert.child_name}</span>
                    <span className="block text-sm text-muted">
                      {formatDate(alert.created_at, i18n.language)} · {t('app.me.alerts.tips', { count: alert.sightings_count })} ·{' '}
                      {t('app.me.alerts.comments', { count: alert.comments_count })}
                    </span>
                  </span>
                  <AlertStatusBadge status={alert.status} />
                </button>

                {isOpen && (
                  <div className="mt-4 space-y-4 border-t-2 border-line pt-4">
                    <CaseSteps status={alert.status} />
                    <p className="text-sm text-pretty">{t(`app.me.alerts.explain.${alert.status}`)}</p>
                    {alert.status === 'rejected' && view?.rejection_reason && (
                      <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{view.rejection_reason}</p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {alert.status === 'approved' && <AlertPoster alert={alert} className="btn-primary h-10 min-h-0 px-3 text-sm" />}
                      {alert.status === 'approved' && (
                        <Link to={`/alerts/${alert.public_id}`} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                          <ExternalLink className="size-4" aria-hidden="true" />
                          {t('app.me.alerts.seePublic')}
                        </Link>
                      )}
                      {active && (
                        <>
                          <button type="button" onClick={() => void finish(alert, 'found')} className="btn-primary h-10 min-h-0 px-3 text-sm">
                            <CheckCircle2 className="size-4" aria-hidden="true" />
                            {t('app.me.alerts.found')}
                          </button>
                          <button type="button" onClick={() => void finish(alert, 'close')} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                            <XCircle className="size-4" aria-hidden="true" />
                            {t('app.me.alerts.close')}
                          </button>
                        </>
                      )}
                    </div>

                    <section>
                      <h3 className="flex items-center gap-2 text-lg font-semibold text-teal-deep">
                        <Lock className="size-4" aria-hidden="true" />
                        {t('app.me.alerts.tipsTitle')}
                      </h3>
                      <p className="text-sm text-muted">{t('app.me.alerts.tipsPrivate')}</p>
                      {!view ? (
                        <p className="mt-2 text-sm text-muted">{t('app.common.loading')}</p>
                      ) : view.sightings.length === 0 ? (
                        <p className="mt-2 text-sm text-muted">{t('app.me.alerts.noTips')}</p>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {view.sightings.map((s) => (
                            <li key={s.id} className="flex gap-3 rounded-md bg-cream p-3">
                              {s.has_photo && (
                                <PrivateImage path={`/my/alerts/${alert.public_id}/tips/${s.id}/photo`} alt="" className="size-20 shrink-0 rounded" />
                              )}
                              <div className="min-w-0 text-sm">
                                <p className="font-mono text-xs text-muted">
                                  {formatDate(s.seen_at, i18n.language)} · {t(`app.me.tipStatus.${s.status}`)}
                                </p>
                                {s.note && <p className="mt-1 text-pretty">{s.note}</p>}
                                <a
                                  href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=17/${s.lat}/${s.lng}`}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="mt-1 inline-flex items-center gap-1 font-semibold text-teal underline underline-offset-4"
                                >
                                  <MapPin className="size-3.5" aria-hidden="true" />
                                  {t('app.me.alerts.seeOnMap')}
                                </a>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                    {alert.comments_count > 0 && (
                      <p className="flex items-center gap-1 text-sm text-muted">
                        <MessageCircle className="size-4" aria-hidden="true" />
                        {t('app.me.alerts.comments', { count: alert.comments_count })}
                      </p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </ParentLayout>
  )
}
