import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Baby, MapPin } from 'lucide-react'
import { useAuth } from '../lib/auth'
import AppLayout from '../components/app/AppLayout'
import FilePreviewInput from '../components/app/FilePreviewInput'
import LocationPicker, { type LatLng } from '../components/app/LocationPicker'
import PlaceSearch from '../components/app/PlaceSearch'
import SuccessCard from '../components/app/SuccessCard'
import { api, ApiError } from '../lib/api'
import { placeName } from '../lib/places'
import type { DocumentType } from '../lib/types'

type Relationship = 'parent' | 'guardian'

// Which proof documents each relationship needs (same rule as the backend Relationship enum).
const DOCUMENTS: Record<Relationship, { type: string; label: 'birthCertificate' | 'guardianshipOrder' | 'reporterId' }[]> = {
  parent: [
    { type: 'birth_certificate', label: 'birthCertificate' },
    { type: 'reporter_id', label: 'reporterId' },
  ],
  guardian: [
    { type: 'guardianship_order', label: 'guardianshipOrder' },
    { type: 'reporter_id', label: 'reporterId' },
  ],
}

type ReportResult = { public_id: string; missing_documents: string[] }

/** ISO date → the "YYYY-MM-DDTHH:mm" format of <input type="datetime-local"> (local time). */
function toLocalInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export default function ReportPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [params] = useSearchParams()

  // Scenario 3: coming from the tracker page, the last GPS position is already known.
  const fromTracker = params.get('from') === 'tracker'
  const startLat = Number(params.get('lat'))
  const startLng = Number(params.get('lng'))
  const startAt = params.get('at')

  const [location, setLocation] = useState<LatLng | null>(startLat && startLng ? { lat: startLat, lng: startLng } : null)
  const [relationship, setRelationship] = useState<Relationship>('parent')
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [result, setResult] = useState<ReportResult | null>(null)
  const [place, setPlace] = useState('')
  const [sentDocTypes, setSentDocTypes] = useState<string[]>([]) // order of the documents in the last send

  // From the tracker we know the GPS point but not its name: ask Photon for it ("reverse geocoding").
  useEffect(() => {
    if (!fromTracker || !startLat || !startLng) return
    let cancelled = false
    void placeName(startLat, startLng).then((name) => {
      if (name && !cancelled) setPlace((current) => current || name) // never erase what the parent typed
    })
    return () => {
      cancelled = true
    }
  }, [fromTracker, startLat, startLng])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!location) {
      setMessage(t('app.report.pickLocation'))
      document.querySelector('[role="combobox"][name="last_seen_place"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    const form = new FormData(event.currentTarget)
    const body = new FormData()
    for (const key of ['child_name', 'child_age', 'child_gender', 'description', 'last_seen_place', 'reporter_name', 'reporter_phone']) {
      const value = String(form.get(key) ?? '').trim()
      if (value) body.append(key, value)
    }
    body.append('child_photo', form.get('child_photo') as File)
    body.append('last_seen_at', new Date(String(form.get('last_seen_at'))).toISOString())
    body.append('last_seen_lat', String(location.lat))
    body.append('last_seen_lng', String(location.lng))
    body.append('relationship', relationship)
    if (form.get('declaration')) body.append('declaration', '1')

    // Only the documents the parent actually chose: documents[0][type], documents[0][file]…
    const sent: string[] = []
    for (const doc of DOCUMENTS[relationship]) {
      const file = form.get(`doc_${doc.type}`)
      if (file instanceof File && file.size > 0) {
        body.append(`documents[${sent.length}][type]`, doc.type)
        body.append(`documents[${sent.length}][file]`, file)
        sent.push(doc.type)
      }
    }
    setSentDocTypes(sent)

    setErrors({})
    setMessage(null)
    setIsSending(true)
    try {
      setResult(await api.post<ReportResult>('/reports', body))
      window.scrollTo({ top: 0 })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors)
        // One clear sentence on top; the detail is written under each wrong field.
        if (err.status === 0) setMessage(t('app.common.network'))
        else if (err.status === 422) setMessage(t('app.common.fixFields'))
        else if (err.status === 429) setMessage(t('app.common.tooMany'))
        else setMessage(t('app.common.error'))
        // Bring the first wrong field into view
        requestAnimationFrame(() => document.querySelector('[data-field-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      } else {
        setMessage(t('app.common.error'))
      }
    } finally {
      setIsSending(false)
    }
  }

  if (result) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl px-4 py-16">
          <SuccessCard title={t('app.report.successTitle')} text={t('app.report.successText')} code={result.public_id}>
            {result.missing_documents.length > 0 && (
              <p className="rounded-md bg-amber-soft p-3 text-sm text-pretty">
                {t('app.report.missingDocs')}{' '}
                <strong>{result.missing_documents.map((type) => t(`app.admin.docType.${type as DocumentType}`)).join(', ')}</strong>.{' '}
                {t('app.report.addLater')}
              </p>
            )}
            <Link to={`/suivi?type=report&code=${result.public_id}`} className="btn-primary w-full">
              {t('app.follow.cta')}
            </Link>
          </SuccessCard>
        </div>
      </AppLayout>
    )
  }

  const error = (field: string) => errors[field]?.[0]
  // Laravel names document errors by position ("documents.1.file"): find the position of this type.
  const documentError = (type: string) => {
    const index = sentDocTypes.indexOf(type)
    return index >= 0 ? (errors[`documents.${index}.file`]?.[0] ?? errors[`documents.${index}.type`]?.[0]) : undefined
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl px-4 py-10">
        {/* "without an account" would contradict the banner below for a logged-in parent */}
        {!user && <p className="label-mono text-amber-deep">{t('app.report.eyebrow')}</p>}
        <h1 className="mt-1 text-5xl text-balance text-teal-deep">{t('app.report.title')}</h1>
        <p className="mt-3 max-w-prose text-pretty">{t('app.report.text')}</p>

        {/* Two ways to report: say clearly which one this is, and offer the faster one */}
        {!fromTracker && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-teal bg-teal-soft p-4">
            <p className="max-w-prose text-sm text-pretty text-teal-deep">
              <strong>{user ? t('app.report.accountTitle') : t('app.report.noAccountTitle')}</strong>{' '}
              {user ? t('app.report.accountText') : t('app.report.noAccountText')}
            </p>
            {user ? (
              <Link to="/me" className="btn-primary h-10 min-h-0 px-4 text-sm">
                <Baby className="size-4" aria-hidden="true" />
                {t('app.report.accountButton')}
              </Link>
            ) : (
              <Link to="/login" state={{ mode: 'register', from: '/me' }} className="btn-secondary h-10 min-h-0 px-4 text-sm">
                {t('app.report.noAccountButton')}
              </Link>
            )}
          </div>
        )}

        {fromTracker && (
          <p className="mt-4 flex items-center gap-2 rounded-md border-2 border-teal bg-teal-soft p-3 text-sm font-semibold text-teal-deep">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            {t('app.report.fromTracker')}
          </p>
        )}

        <form onSubmit={onSubmit} className="mt-8 space-y-6" noValidate>
          <Fieldset title={t('app.report.child')}>
            <Field label={t('app.report.childName')} error={error('child_name')}>
              <input name="child_name" required defaultValue={params.get('child_name') ?? ''} className="field" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('app.report.childAge')} error={error('child_age')}>
                <input name="child_age" type="number" min={0} max={17} required className="field" />
              </Field>
              <Field label={t('app.report.childGender')} error={error('child_gender')}>
                <select name="child_gender" className="field" defaultValue="">
                  <option value="">–</option>
                  <option value="male">{t('app.report.male')}</option>
                  <option value="female">{t('app.report.female')}</option>
                </select>
              </Field>
            </div>
            <Field label={t('app.report.photo')} error={error('child_photo')}>
              <FilePreviewInput name="child_photo" accept="image/jpeg,image/png,image/webp" required />
            </Field>
            <Field label={t('app.report.description')} error={error('description')}>
              <textarea name="description" rows={3} maxLength={1000} className="field" />
            </Field>
          </Fieldset>

          <Fieldset title={t('app.report.lastSeen')}>
            {/* 1. The place, by name: suggestions appear while typing */}
            <Field label={t('app.report.lastSeenPlace')} error={error('last_seen_place')}>
              <PlaceSearch
                name="last_seen_place"
                value={place}
                onChange={setPlace}
                onPick={(picked) => setLocation({ lat: picked.lat, lng: picked.lng })}
                placeholder={t('app.places.placeholder')}
              />
            </Field>
            <Field label={t('app.report.lastSeenAt')} error={error('last_seen_at')}>
              <input
                name="last_seen_at"
                type="datetime-local"
                required
                max={toLocalInput(new Date())}
                defaultValue={toLocalInput(startAt ? new Date(startAt) : new Date())}
                className="field sm:max-w-xs"
              />
            </Field>
            {/* 2. The map only CONFIRMS the point (and lets an expert adjust it with a click) */}
            <p className="text-sm text-muted">{t('app.report.mapHint')}</p>
            <LocationPicker value={location} onChange={setLocation} />
            {(error('last_seen_lat') || error('last_seen_lng')) && <p data-field-error className="text-sm font-semibold text-amber-deep">{error('last_seen_lat') ?? error('last_seen_lng')}</p>}
          </Fieldset>

          <Fieldset title={t('app.report.reporter')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('app.report.reporterName')} error={error('reporter_name')}>
                <input name="reporter_name" required autoComplete="name" className="field" />
              </Field>
              <Field label={t('app.report.reporterPhone')} error={error('reporter_phone')}>
                <input name="reporter_phone" type="tel" required autoComplete="tel" placeholder="6 90 00 00 00" className="field" />
              </Field>
            </div>
            <Field label={t('app.report.relationship')} error={error('relationship')}>
              <select value={relationship} onChange={(e) => setRelationship(e.target.value as Relationship)} className="field">
                <option value="parent">{t('app.report.parent')}</option>
                <option value="guardian">{t('app.report.guardian')}</option>
              </select>
            </Field>

            <p className="label-mono pt-2 text-teal-deep">{t('app.report.documents')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {DOCUMENTS[relationship].map((doc) => (
                <Field key={doc.type} label={t(`app.report.${doc.label}`)} error={documentError(doc.type)}>
                  <FilePreviewInput name={`doc_${doc.type}`} accept="image/jpeg,image/png,application/pdf" />
                </Field>
              ))}
            </div>
          </Fieldset>

          <label className="flex items-start gap-3 text-sm">
            <input name="declaration" type="checkbox" required className="mt-1 size-5 accent-teal" />
            <span>{t('app.report.declaration')}</span>
          </label>
          {error('declaration') && <p data-field-error className="text-sm font-semibold text-amber-deep">{error('declaration')}</p>}

          {message && (
            <p role="alert" className="rounded-md border-2 border-amber-deep bg-amber-soft p-3 text-sm font-semibold text-amber-deep">
              {message}
            </p>
          )}

          <button type="submit" disabled={isSending} className="btn-primary w-full sm:w-auto">
            {isSending ? t('app.report.sending') : t('app.report.submit')}
          </button>
        </form>
      </div>
    </AppLayout>
  )
}

function Fieldset({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="card space-y-4 p-5">
      <legend className="label-mono rounded bg-teal px-2 py-1 text-white">{title}</legend>
      {children}
    </fieldset>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label-mono mb-1 block text-teal-deep">{label}</span>
      {children}
      {error && (
        <span data-field-error className="mt-1 block text-sm font-semibold text-amber-deep">
          {error}
        </span>
      )}
    </label>
  )
}
