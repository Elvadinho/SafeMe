import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Siren } from 'lucide-react'
import LocationPicker, { type LatLng } from '../../components/app/LocationPicker'
import ParentLayout from '../../components/app/ParentLayout'
import { ErrorBox, Field, nowLocal, scrollToFirstError } from '../../components/app/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import type { Child, TrackerListItem } from '../../lib/types'
import { ChildAvatar } from './MeHomePage'

/**
 * /me/children/:id/alert: one tap from the child profile. Name, photo and age come from the profile;
 * the last known GPS position of the tracker is filled in automatically when there is one.
 * The alert stays PENDING until an officer verifies it.
 */
export default function ChildAlertPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const [child, setChild] = useState<Child | null>(null)
  const [location, setLocation] = useState<LatLng | null>(null)
  const [lastSeen, setLastSeen] = useState(() => nowLocal())
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)

  useEffect(() => {
    api
      .get<{ child: Child }>(`/my/children/${id}`)
      .then((res) => setChild(res.child))
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))

    // Pre-fill with the last position of a tracker worn by this child
    api
      .get<{ data: TrackerListItem[] }>('/my/trackers')
      .then((res) => {
        const tracker = res.data.find((d) => d.tracker.child?.public_id === id)?.tracker
        if (tracker?.last_lat != null && tracker.last_lng != null) {
          setLocation({ lat: tracker.last_lat, lng: tracker.last_lng })
          if (tracker.last_seen_at) setLastSeen(nowLocal(new Date(tracker.last_seen_at)))
        }
      })
      .catch(() => undefined)
  }, [id, t])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!location) {
      setErrors({ last_seen_lat: [t('app.report.pickLocation')] })
      scrollToFirstError()
      return
    }
    setIsSending(true)
    setErrors({})
    setError(null)
    try {
      await api.post(`/my/children/${id}/alerts`, {
        last_seen_at: new Date(lastSeen).toISOString(),
        last_seen_lat: location.lat,
        last_seen_lng: location.lng,
        last_seen_place: form.get('last_seen_place') || null,
        description: form.get('description') || null,
        child_age: form.get('child_age') || null,
        reporter_phone: form.get('reporter_phone'),
        relationship: form.get('relationship'),
        declaration: form.get('declaration') === 'on',
      })
      navigate('/me/alerts', { state: { created: true } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrors(err.errors)
        scrollToFirstError()
      }
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsSending(false)
    }
  }

  const fieldError = (name: string) => errors[name]?.[0]

  return (
    <ParentLayout title={t('app.me.alertForm.title')}>
      <ErrorBox message={error} />
      {child && (
        <form onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
          <div className="card flex items-center gap-4 p-4">
            <ChildAvatar child={child} />
            <div>
              <p className="text-2xl font-semibold text-teal-deep">{child.name}</p>
              <p className="text-sm text-muted">{t('app.me.alertForm.fromProfile')}</p>
            </div>
          </div>

          {!child.has_photo && <ErrorBox message={t('app.me.alertForm.needPhoto')} />}

          <div className="card space-y-4 p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.report.lastSeen')}</h2>
            <Field label={t('app.report.lastSeenAt')} error={fieldError('last_seen_at')}>
              <input type="datetime-local" value={lastSeen} max={nowLocal()} onChange={(e) => setLastSeen(e.target.value)} required className="field sm:max-w-xs" />
            </Field>
            <Field label={t('app.report.lastSeenPlace')} error={fieldError('last_seen_place')}>
              <input name="last_seen_place" maxLength={160} className="field" placeholder={t('app.me.alertForm.placeHint')} />
            </Field>
            <div>
              <p className="label-mono mb-1 text-teal-deep">{t('app.me.alertForm.mapLabel')}</p>
              <LocationPicker value={location} onChange={setLocation} />
              {fieldError('last_seen_lat') && <p data-field-error className="mt-1 text-sm font-semibold text-amber-deep">{fieldError('last_seen_lat')}</p>}
            </div>
            <Field label={t('app.report.description')} error={fieldError('description')}>
              <textarea name="description" rows={3} maxLength={2000} defaultValue={child.description ?? ''} className="field" placeholder={t('app.me.alertForm.descriptionHint')} />
            </Field>
            {child.age === null && (
              <Field label={t('app.report.childAge')} error={fieldError('child_age')}>
                <input name="child_age" type="number" min={0} max={17} required className="field sm:max-w-[8rem]" />
              </Field>
            )}
          </div>

          <div className="card space-y-4 p-5">
            <h2 className="text-2xl text-teal-deep">{t('app.report.reporter')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('app.me.alertForm.phone')} error={fieldError('reporter_phone')}>
                <input name="reporter_phone" type="tel" required inputMode="tel" placeholder="6XX XX XX XX" className="field" />
              </Field>
              <Field label={t('app.report.relationship')} error={fieldError('relationship')}>
                <select name="relationship" className="field" defaultValue="parent">
                  <option value="parent">{t('app.report.parent')}</option>
                  <option value="guardian">{t('app.report.guardian')}</option>
                </select>
              </Field>
            </div>
            <label className="flex items-start gap-3">
              <input name="declaration" type="checkbox" required className="mt-1 size-5 accent-teal" />
              <span className="text-sm text-pretty">{t('app.me.alertForm.declaration')}</span>
            </label>
            {fieldError('declaration') && <p data-field-error className="text-sm font-semibold text-amber-deep">{fieldError('declaration')}</p>}
          </div>

          <p className="text-sm text-muted text-pretty">{t('app.me.alertForm.review')}</p>
          <button type="submit" disabled={isSending || !child.has_photo} className="btn-primary w-full sm:w-auto">
            <Siren className="size-4" aria-hidden="true" />
            {isSending ? t('app.common.sending') : t('app.me.alertForm.submit')}
          </button>
        </form>
      )}
    </ParentLayout>
  )
}
