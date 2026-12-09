import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { ApiError, api, errorMessage } from '../../lib/api'
import type { SafeZone } from '../../lib/types'
import LocationPicker, { type LatLng } from './LocationPicker'
import { ErrorBox, Field } from './ui'

const RADII = [100, 250, 500, 1000, 2000]

/** Safe zones of one device (school, home...): list, add on a map, delete. Max 10 per device. */
export default function ZonesPanel({
  trackerId,
  zones,
  center,
  onChange,
}: {
  trackerId: string
  zones: SafeZone[]
  center: LatLng | null
  onChange: (zones: SafeZone[]) => void
}) {
  const { t } = useTranslation()
  const [isAdding, setIsAdding] = useState(false)
  const [point, setPoint] = useState<LatLng | null>(center)
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [isSaving, setIsSaving] = useState(false)

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!point) return setError(t('app.report.pickLocation'))
    setIsSaving(true)
    setError(null)
    setErrors({})
    try {
      const res = await api.post<{ zone: SafeZone }>(`/my/trackers/${trackerId}/zones`, {
        name: String(form.get('name') ?? '').trim(),
        radius_m: Number(form.get('radius_m')),
        lat: point.lat,
        lng: point.lng,
      })
      onChange([...zones, res.zone])
      setIsAdding(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setErrors(err.errors)
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsSaving(false)
    }
  }

  async function remove(zone: SafeZone) {
    if (!window.confirm(t('app.zones.confirmDelete', { name: zone.name }))) return
    try {
      await api.del(`/my/trackers/${trackerId}/zones/${zone.id}`)
      onChange(zones.filter((z) => z.id !== zone.id))
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    }
  }

  return (
    <section id="zones" className="card scroll-mt-24 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl text-teal-deep">{t('app.zones.title')}</h2>
        {!isAdding && zones.length < 10 && (
          <button type="button" onClick={() => setIsAdding(true)} className="btn-secondary h-9 min-h-0 px-3 text-sm">
            <Plus className="size-4" aria-hidden="true" />
            {t('app.zones.add')}
          </button>
        )}
      </div>
      <ErrorBox message={error} />

      {zones.length === 0 && !isAdding && <p className="mt-2 text-sm text-muted text-pretty">{t('app.zones.empty')}</p>}
      <ul className="mt-2 space-y-2">
        {zones.map((zone) => (
          <li key={zone.id} className="flex items-center justify-between gap-2 rounded-md bg-cream px-3 py-2 text-sm">
            <span>
              <strong className="text-teal-deep">{zone.name}</strong> <span className="font-mono text-xs text-muted">· {zone.radius_m} m</span>
            </span>
            <button type="button" onClick={() => void remove(zone)} className="grid size-9 place-items-center rounded text-muted hover:text-amber-deep" aria-label={t('app.zones.delete', { name: zone.name })}>
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      {isAdding && (
        <form onSubmit={(e) => void add(e)} className="mt-3 space-y-3" noValidate>
          <Field label={t('app.zones.name')} error={errors.name?.[0]}>
            <input name="name" required maxLength={80} placeholder={t('app.zones.namePlaceholder')} className="field" />
          </Field>
          <Field label={t('app.zones.radius')} error={errors.radius_m?.[0]}>
            <select name="radius_m" defaultValue={250} className="field">
              {RADII.map((r) => (
                <option key={r} value={r}>
                  {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                </option>
              ))}
            </select>
          </Field>
          <div>
            <p className="label-mono mb-1 text-teal-deep">{t('app.zones.pick')}</p>
            <LocationPicker value={point} onChange={setPoint} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={isSaving} className="btn-primary h-10 min-h-0 px-4 text-sm">
              {isSaving ? t('app.common.sending') : t('app.me.save')}
            </button>
            <button type="button" onClick={() => setIsAdding(false)} className="btn-secondary h-10 min-h-0 px-4 text-sm">
              {t('app.me.cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
