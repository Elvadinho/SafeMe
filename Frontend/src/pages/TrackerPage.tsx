import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BatteryMedium, Bell, BellRing, CircleAlert, MapPinOff, ShieldCheck, Siren, Wifi } from 'lucide-react'
import AppLayout from '../components/app/AppLayout'
import TrackerPhotos from '../components/app/TrackerPhotos'
import HistoryPanel from '../components/app/HistoryPanel'
import ZonesPanel from '../components/app/ZonesPanel'
import TrackerMap from '../components/app/TrackerMap'
import { DEMO_ENABLED } from '../demo/config'
import DemoBanner from '../demo/DemoBanner'
import { useDemoPlayer } from '../demo/useDemoPlayer'
import { api, errorMessage } from '../lib/api'
import { directionOf, movementOf } from '../lib/movement'
import { onTrackerUpdate, realtimeEnabled } from '../lib/realtime'
import { beep, unlockAudio } from '../lib/sound'
import type { TrackerAlert, TrackerDashboard, TrackerListItem } from '../lib/types'

// With real time (Reverb) the server tells us when there is news, so the regular refresh is
// only a safety net. Without it, the map asks the API every 2 seconds.
const POLL_MS = realtimeEnabled ? 15_000 : 2000

type DisplayState = 'safe' | 'outside' | 'sos' | 'unknown' | 'offline'

// One look per state. Red is ONLY for SOS (rule of the design system).
const STATE_STYLE: Record<DisplayState, { box: string; Icon: typeof ShieldCheck }> = {
  safe: { box: 'border-teal bg-teal-soft text-teal-deep', Icon: ShieldCheck },
  outside: { box: 'border-amber-deep bg-amber-soft text-amber-deep', Icon: CircleAlert },
  sos: { box: 'border-red-700 bg-red-50 text-red-800', Icon: Siren },
  offline: { box: 'border-slate bg-white text-slate', Icon: MapPinOff },
  unknown: { box: 'border-line bg-white text-muted', Icon: Wifi },
}

/** 75 → "1 min 15 s" (short and readable on a phone) */
function shortDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`
}

export default function TrackerPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const wantedId = searchParams.get('id') // /tracker?id=... from the parent dashboard

  const [trackerId, setTrackerId] = useState<string | null>(null)
  const [hasNoTracker, setHasNoTracker] = useState(false)
  const [data, setData] = useState<TrackerDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [notifyOn, setNotifyOn] = useState(false)

  const seenAlerts = useRef<Set<number> | null>(null) // null = first load (no notification for old alerts)
  const showError = useCallback((err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))), [t])

  // PRESENTATION DEMO (src/demo): plays a scenario on the demo tracker when the URL asks for it.
  const demo = useDemoPlayer({
    onStart: (demoTrackerId) => {
      seenAlerts.current = null // a fresh run: no notification for the old alerts
      setTrackerId(demoTrackerId)
    },
    onError: showError,
  })

  // 1. Which tracker? The first one of this parent (unless a demo chose it).
  useEffect(() => {
    if (demo.scenario) return
    api
      .get<{ data: TrackerListItem[] }>('/my/trackers')
      .then((res) => {
        if (res.data.length === 0) setHasNoTracker(true)
        else setTrackerId((res.data.find((d) => d.tracker.public_id === wantedId) ?? res.data[0]).tracker.public_id)
      })
      .catch(showError)
  }, [demo.scenario, showError, wantedId])

  // Warn the parent about alerts that appeared since the last poll.
  const announce = useCallback(
    (alerts: TrackerAlert[], childName: string) => {
      const known = seenAlerts.current
      seenAlerts.current = new Set(alerts.map((a) => a.id))
      if (known === null) return // first load: these are old alerts

      const fresh = alerts.filter((a) => !known.has(a.id))
      if (fresh.length === 0) return

      beep()
      if (notifyOn && 'Notification' in window && Notification.permission === 'granted') {
        fresh.forEach(
          (alert) =>
            new Notification(t('app.tracker.notifTitle'), {
              body: `${childName}: ${t(`app.tracker.alertType.${alert.type}`, { zone: alert.zone_name ?? '' })}`,
              tag: `tracker-alert-${alert.id}`,
            }),
        )
      }
    },
    [notifyOn, t],
  )

  // 2. Poll the live data every 2 s. The cleanup stops the timer when we leave the page.
  useEffect(() => {
    if (!trackerId) return
    let cancelled = false

    const load = () =>
      api
        .get<TrackerDashboard>(`/my/trackers/${trackerId}`)
        .then((dashboard) => {
          if (cancelled) return
          setData(dashboard)
          setError(null)
          announce(dashboard.alerts, dashboard.tracker.child?.name ?? dashboard.tracker.child_name ?? '')
        })
        .catch((err) => !cancelled && showError(err))

    void load()
    const timer = setInterval(load, POLL_MS)
    const stopListening = onTrackerUpdate(trackerId, () => void load()) // instant refresh on news
    return () => {
      cancelled = true
      clearInterval(timer)
      stopListening()
    }
  }, [trackerId, announce, showError])

  // Opened with #zones (from "Set a safe zone"): scroll to the zones panel once it is on screen
  const hasData = data !== null
  useEffect(() => {
    if (hasData && window.location.hash === '#zones') document.getElementById('zones')?.scrollIntoView({ behavior: 'smooth' })
  }, [hasData])

  // A clock for "last signal 12 s ago"
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  async function enableNotifications() {
    unlockAudio() // browsers only allow sound after a click
    if ('Notification' in window && Notification.permission !== 'granted') {
      await Notification.requestPermission()
    }
    setNotifyOn(true)
    beep() // test sound
  }

  async function markRead() {
    if (!trackerId) return
    await api.post(`/my/trackers/${trackerId}/alerts/read`).catch(() => undefined)
    setData((d) => (d ? { ...d, unread_alerts: 0, alerts: d.alerts.map((a) => ({ ...a, read_at: a.read_at ?? new Date().toISOString() })) } : d))
  }

  // Scenario 3: open the report form with the last GPS position already filled in.
  function reportMissing() {
    if (!data) return
    const { tracker } = data
    // A child profile: the one-tap alert form. Otherwise the classic report form.
    if (tracker.child?.public_id) return navigate(`/me/children/${tracker.child.public_id}/alert`)
    const params = new URLSearchParams({ from: 'tracker', child_name: tracker.child_name ?? '' })
    if (tracker.last_lat !== null && tracker.last_lng !== null) {
      params.set('lat', String(tracker.last_lat))
      params.set('lng', String(tracker.last_lng))
    }
    if (tracker.last_seen_at) params.set('at', tracker.last_seen_at)
    navigate(`/report?${params.toString()}`)
  }

  // ── Render ─────────────────────────────────────────

  if (hasNoTracker) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl px-4 py-16">
          <div className="card p-6">
            <h1 className="text-3xl text-teal-deep">{t('app.tracker.empty')}</h1>
            <p className="mt-3 text-pretty">{t('app.tracker.emptyHint')}</p>
            {DEMO_ENABLED && (
              <Link to="/demo" className="btn-secondary mt-4">
                {t('demo.tracker.seeDemo')}
              </Link>
            )}
          </div>
        </div>
      </AppLayout>
    )
  }

  if (!data) {
    return (
      <AppLayout>
        <p className="p-8 text-center text-muted" role={error ? 'alert' : undefined}>
          {error ?? t('app.common.loading')}
        </p>
      </AppLayout>
    )
  }

  const { tracker } = data
  const name = (tracker.child?.name ?? tracker.child_name ?? '').split(' ')[0]
  const latest = data.trail.at(-1)
  const movement = data.is_online ? movementOf(latest) : null // an old speed would be misleading
  const direction = movement ? directionOf(latest) : null
  const state: DisplayState = data.status === 'unknown' ? 'unknown' : !data.is_online ? 'offline' : data.status
  const style = STATE_STYLE[state]
  const silentFor = tracker.last_seen_at ? Math.max(0, Math.round((now - Date.parse(tracker.last_seen_at)) / 1000)) : null
  const showMissing = state === 'outside' || state === 'sos' || state === 'offline'

  return (
    <AppLayout>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_22rem]">
        {/* ── The map ── */}
        <section className="card relative isolate h-[55vh] overflow-hidden p-0 lg:h-[calc(100dvh-8rem)]">
          <TrackerMap zones={data.zones} trail={data.trail} status={data.status} isOnline={data.is_online} />
          <ul className="label-mono pointer-events-none absolute bottom-3 left-3 z-[500] space-y-1 rounded-md border-2 border-teal-deep bg-white/95 p-2 text-[0.65rem] text-teal-deep">
            <li className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-dashed border-teal bg-teal/15" />{t('app.tracker.legendZone')}</li>
            <li className="flex items-center gap-2"><span className="h-1 w-3 rounded bg-amber-deep" />{t('app.tracker.legendTrail')}</li>
            <li className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-white bg-teal ring-1 ring-teal-deep" />{t('app.tracker.legendChild')}</li>
          </ul>
        </section>

        {/* ── The side panel ── */}
        <aside className="space-y-4">
          <DemoBanner scenario={demo.scenario} progress={demo.progress} />

          <div>
            <p className="label-mono text-amber-deep">{t('app.tracker.eyebrow')}</p>
            <h1 className="mt-1 text-4xl text-balance text-teal-deep">{t('app.tracker.title', { name })}</h1>
          </div>

          {/* aria-live: screen readers announce the status when it changes */}
          <div className={`rounded-xl border-2 p-4 ${style.box}`} aria-live="polite">
            <p className="flex items-center gap-2 text-lg font-bold">
              <style.Icon className={`size-5 ${state === 'sos' ? 'animate-blink' : ''}`} aria-hidden="true" />
              {t(`app.tracker.status.${state}`)}
            </p>
            <p className="mt-1 text-sm text-pretty">
              {state === 'safe' && data.zones.length === 0
                ? t('app.tracker.statusTextNoZone', { name }) // never claim "inside a safe zone" when there is none
                : t(`app.tracker.statusText.${state}`, { name, time: silentFor !== null ? shortDuration(silentFor) : '' })}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm tabular-nums">
              <div>
                <dt className="label-mono text-[0.65rem] opacity-80">{t('app.tracker.lastSignal')}</dt>
                <dd className="font-semibold">{silentFor === null ? t('app.tracker.never') : t('app.tracker.ago', { time: shortDuration(silentFor) })}</dd>
              </div>
              <div>
                <dt className="label-mono text-[0.65rem] opacity-80">{t('app.tracker.battery')}</dt>
                <dd className="flex items-center gap-1 font-semibold">
                  <BatteryMedium className="size-4" aria-hidden="true" />
                  {tracker.battery ?? '–'}%
                </dd>
              </div>
              {/* Ported GPS details, in plain words only (no km/h, degrees or HDOP on screen) */}
              {movement && (
                <div>
                  <dt className="label-mono text-[0.65rem] opacity-80">{t('app.tracker.movement')}</dt>
                  <dd className="font-semibold">
                    {t(`app.tracker.move.${movement}`)}
                    {direction && ` · ${t(`app.tracker.dir.${direction}`)}`}
                  </dd>
                </div>
              )}
              {latest?.fix_quality && (
                <div>
                  <dt className="label-mono text-[0.65rem] opacity-80">{t('app.tracker.precision')}</dt>
                  <dd className="font-semibold">{t(`app.tracker.quality.${latest.fix_quality}`)}</dd>
                </div>
              )}
            </dl>
          </div>

          {showMissing && (
            <div className="card border-amber-deep p-4">
              <h2 className="text-2xl text-teal-deep">{t('app.tracker.missingTitle')}</h2>
              <p className="mt-1 text-sm text-pretty">{t('app.tracker.missingText')}</p>
              <button type="button" onClick={reportMissing} className="btn-primary mt-3 w-full">
                <Siren className="size-4" aria-hidden="true" />
                {t('app.tracker.missingButton')}
              </button>
            </div>
          )}

          <button type="button" onClick={() => void enableNotifications()} disabled={notifyOn} className="btn-secondary w-full">
            {notifyOn ? <BellRing className="size-4" aria-hidden="true" /> : <Bell className="size-4" aria-hidden="true" />}
            {notifyOn ? t('app.tracker.notifyOn') : t('app.tracker.notifyButton')}
          </button>

          {trackerId && <TrackerPhotos trackerId={trackerId} photos={data.photos ?? []} />}

          {trackerId && !demo.scenario && <HistoryPanel trackerId={trackerId} />}

          {trackerId && !demo.scenario && (
            <ZonesPanel
              trackerId={trackerId}
              zones={data.zones}
              center={tracker.last_lat !== null && tracker.last_lng !== null ? { lat: tracker.last_lat, lng: tracker.last_lng } : null}
              onChange={(zones) => setData((d) => (d ? { ...d, zones } : d))}
            />
          )}

          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl text-teal-deep">
                {t('app.tracker.alerts')}
                {data.unread_alerts > 0 && (
                  <span className="ml-2 rounded-full bg-amber-deep px-2 py-0.5 align-middle font-mono text-xs text-white tabular-nums">{data.unread_alerts}</span>
                )}
              </h2>
              {data.unread_alerts > 0 && (
                <button type="button" onClick={() => void markRead()} className="label-mono text-[0.65rem] text-teal underline underline-offset-4">
                  {t('app.tracker.markRead')}
                </button>
              )}
            </div>

            {data.alerts.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{t('app.tracker.noAlerts')}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.alerts.map((alert) => (
                  <li
                    key={alert.id}
                    className={`rounded-md border-l-4 bg-cream px-3 py-2 text-sm ${
                      alert.type === 'sos' ? 'border-red-700' : alert.type === 'left_zone' ? 'border-amber-deep' : 'border-teal'
                    } ${alert.read_at ? 'opacity-70' : 'font-semibold'}`}
                  >
                    <p>{t(`app.tracker.alertType.${alert.type}`, { zone: alert.zone_name ?? '' })}</p>
                    <p className="font-mono text-xs text-muted tabular-nums">{new Date(alert.created_at).toLocaleTimeString()}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </AppLayout>
  )
}
