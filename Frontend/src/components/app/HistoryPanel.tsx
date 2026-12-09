import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { History, MapPin } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { movementOf } from '../../lib/movement'
import type { Paginated, TrackerPoint } from '../../lib/types'
import { ErrorBox, nowLocal } from './ui'

/** "Where was my child at 2 pm?": pick a day, see each recorded position with its time. */
export default function HistoryPanel({ trackerId }: { trackerId: string }) {
  const { t, i18n } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [day, setDay] = useState(() => nowLocal().slice(0, 10)) // today, YYYY-MM-DD
  const [page, setPage] = useState<Paginated<TrackerPoint> | null>(null)
  const [points, setPoints] = useState<TrackerPoint[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    (pageNumber: number) => {
      // The whole chosen day, in the parent's local time
      const from = new Date(`${day}T00:00:00`).toISOString()
      const to = new Date(`${day}T23:59:59`).toISOString()
      api
        .get<Paginated<TrackerPoint>>(`/my/trackers/${trackerId}/history?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&page=${pageNumber}`)
        .then((res) => {
          setPage(res)
          setPoints((current) => (pageNumber === 1 ? res.data : [...current, ...res.data]))
          setError(null)
        })
        .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
    },
    [day, trackerId, t],
  )

  useEffect(() => {
    if (isOpen) load(1)
  }, [isOpen, load])

  return (
    <section className="card p-4">
      <button type="button" onClick={() => setIsOpen((open) => !open)} className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={isOpen}>
        <h2 className="flex items-center gap-2 text-2xl text-teal-deep">
          <History className="size-5" aria-hidden="true" />
          {t('app.history.title')}
        </h2>
        <span className="label-mono text-[0.65rem] text-teal underline underline-offset-4">{isOpen ? t('app.history.hide') : t('app.history.show')}</span>
      </button>

      {isOpen && (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="label-mono mb-1 block text-teal-deep">{t('app.history.day')}</span>
            <input type="date" value={day} max={nowLocal().slice(0, 10)} onChange={(e) => setDay(e.target.value)} className="field" />
          </label>
          <ErrorBox message={error} />

          {!page ? (
            <p className="text-sm text-muted">{t('app.common.loading')}</p>
          ) : points.length === 0 ? (
            <p className="text-sm text-muted">{t('app.history.empty')}</p>
          ) : (
            <ol className="max-h-80 space-y-1 overflow-y-auto pr-1">
              {points.map((p, i) => {
                const movement = movementOf(p)
                return (
                  <li key={`${p.recorded_at}-${i}`} className="flex items-center justify-between gap-2 rounded-md bg-cream px-3 py-2 text-sm">
                    <span className="font-mono tabular-nums text-teal-deep">
                      {new Date(p.recorded_at).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="flex-1 truncate text-slate">
                      {p.is_sos ? <strong className="text-red-700">SOS</strong> : movement ? t(`app.tracker.move.${movement}`) : ''}
                    </span>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex items-center gap-1 font-semibold text-teal underline underline-offset-4"
                    >
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {t('app.history.see')}
                    </a>
                  </li>
                )
              })}
            </ol>
          )}

          {page && page.current_page < page.last_page && (
            <button type="button" onClick={() => load(page.current_page + 1)} className="btn-secondary w-full">
              {t('app.history.more')}
            </button>
          )}
          <p className="text-xs text-muted">{t('app.history.kept')}</p>
        </div>
      )}
    </section>
  )
}
