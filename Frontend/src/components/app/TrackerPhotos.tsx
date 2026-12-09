import { useTranslation } from 'react-i18next'
import type { TrackerPhoto } from '../../lib/types'
import PrivateImage from './PrivateImage'

/** The latest pictures from the tracker camera (private: only the parent sees them). */
export default function TrackerPhotos({ trackerId, photos }: { trackerId: string; photos: TrackerPhoto[] }) {
  const { t } = useTranslation()
  const [latest, ...older] = photos

  return (
    <section className="card p-4">
      <h2 className="text-2xl text-teal-deep">{t('app.tracker.camera')}</h2>
      {!latest ? (
        <p className="mt-2 text-sm text-muted">{t('app.tracker.noPhotos')}</p>
      ) : (
        <div className="mt-3 space-y-2">
          <PrivateImage path={`/my/trackers/${trackerId}/photos/${latest.id}`} alt={t('app.tracker.camera')} className="aspect-[4/3] w-full rounded-md" />
          <p className="font-mono text-xs text-muted tabular-nums">
            {latest.is_sos && <span className="mr-2 font-semibold text-red-700">SOS</span>}
            {new Date(latest.created_at).toLocaleTimeString()}
          </p>
          {older.length > 0 && (
            <div className="grid grid-cols-5 gap-1">
              {older.map((p) => (
                <PrivateImage key={p.id} path={`/my/trackers/${trackerId}/photos/${p.id}`} alt="" className="aspect-square w-full rounded" />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
