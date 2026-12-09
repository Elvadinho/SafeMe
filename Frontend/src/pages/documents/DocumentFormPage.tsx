import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import AppLayout from '../../components/app/AppLayout'
import SuccessCard from '../../components/app/SuccessCard'
import { ErrorBox, Field, scrollToFirstError } from '../../components/app/ui'
import { api, ApiError, errorMessage } from '../../lib/api'
import { DOC_KINDS } from './DocumentsPage'

type Mode = 'found' | 'lost'
type Result = { public_id: string; matches_found?: number }

// The fields of each form, in order. The API names are used as `name`, so FormData is the request body.
// `as const` keeps the exact names, so TypeScript checks that each label exists in the translations.
const FIELDS = {
  found: ['doc_type', 'owner_name', 'number_last_digits', 'found_city', 'found_place', 'found_at', 'finder_name', 'finder_phone'],
  lost: ['doc_type', 'owner_name', 'number_last_digits', 'lost_city', 'owner_phone'],
} as const
type FieldName = (typeof FIELDS)[Mode][number]
const OPTIONAL: FieldName[] = ['number_last_digits', 'found_place', 'lost_city']

/** /documents/found and /documents/lost — the same page, two modes. */
export default function DocumentFormPage({ mode }: { mode: Mode }) {
  const { t } = useTranslation()
  const [params] = useSearchParams() // pre-filled from the search: ?name=…&type=…
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body: Record<string, string> = {}
    for (const field of FIELDS[mode]) {
      const value = String(form.get(field) ?? '').trim()
      if (value) body[field] = value
    }

    setErrors({})
    setMessage(null)
    setIsSending(true)
    try {
      setResult(await api.post<Result>(mode === 'found' ? '/found-documents' : '/lost-documents', body))
      window.scrollTo({ top: 0 })
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrors(err.errors)
        setMessage(t('app.common.fixFields'))
        scrollToFirstError()
      } else if (err instanceof ApiError && err.status === 429) {
        setMessage(t('app.common.tooMany'))
      } else {
        setMessage(errorMessage(err, t('app.common.network'), t('app.common.error')))
      }
    } finally {
      setIsSending(false)
    }
  }

  if (result) {
    const matches = result.matches_found ?? 0
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl px-4 py-12">
          <SuccessCard
            title={t(`app.documents.${mode}SuccessTitle`)}
            text={mode === 'lost' && matches > 0 ? t('app.documents.lostSuccessMatch', { count: matches }) : t(`app.documents.${mode}SuccessText`)}
            code={result.public_id}
          >
            <Link to={`/suivi?type=${mode}&code=${result.public_id}`} className="btn-primary w-full">{t('app.follow.cta')}</Link>
            <Link to="/documents" className="btn-secondary w-full">{t('app.documents.back')}</Link>
          </SuccessCard>
        </div>
      </AppLayout>
    )
  }

  const error = (field: string) => errors[field]?.[0]
  const today = new Date().toISOString().slice(0, 10)

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Link to="/documents" className="label-mono mb-4 inline-flex items-center gap-2 text-teal hover:text-amber-deep">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('app.documents.back')}
        </Link>
        <h1 className="text-5xl text-balance text-teal-deep">{t(`app.documents.${mode}Title`)}</h1>
        <p className="mt-3 text-pretty">{t(`app.documents.${mode}Intro`)}</p>

        <p className="mt-4 flex items-start gap-2 rounded-md border-2 border-teal bg-teal-soft p-3 text-sm text-teal-deep">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('app.documents.privacy')}
        </p>

        <form onSubmit={onSubmit} className="card mt-6 grid gap-4 p-5 sm:grid-cols-2" noValidate>
          {FIELDS[mode].map((field) => {
            const label = t(`app.documents.fields.${field}`) + (OPTIONAL.includes(field) ? ` ${t('app.common.optional')}` : '')
            const wide = field === 'owner_name' || field === 'found_place'
            return (
              <div key={field} className={wide ? 'sm:col-span-2' : ''}>
                <Field label={label} error={error(field)}>
                  {field === 'doc_type' ? (
                    <select name="doc_type" required defaultValue={params.get('type') || 'national_id'} className="field">
                      {DOC_KINDS.map((kind) => (
                        <option key={kind} value={kind}>{t(`app.admin.docKind.${kind}`)}</option>
                      ))}
                    </select>
                  ) : field === 'found_at' ? (
                    <input name="found_at" type="date" required max={today} defaultValue={today} className="field" />
                  ) : field === 'number_last_digits' ? (
                    <input name={field} inputMode="numeric" pattern="[0-9]{2,4}" maxLength={4} placeholder="4821" className="field" />
                  ) : field.endsWith('_phone') ? (
                    <input name={field} type="tel" required autoComplete="tel" placeholder="6 90 00 00 00" className="field" />
                  ) : (
                    <input
                      name={field}
                      required={!OPTIONAL.includes(field)}
                      maxLength={160}
                      defaultValue={field === 'owner_name' ? (params.get('name') ?? '') : undefined}
                      autoComplete={field === 'finder_name' ? 'name' : 'off'}
                      className="field"
                    />
                  )}
                </Field>
                {field === 'owner_name' && <p className="mt-1 text-xs text-muted">{t('app.documents.nameHint')}</p>}
                {field === 'number_last_digits' && <p className="mt-1 text-xs text-muted">{t('app.documents.digitsHint')}</p>}
              </div>
            )
          })}

          <div className="sm:col-span-2">
            <ErrorBox message={message} />
            <button type="submit" disabled={isSending} className="btn-primary w-full sm:w-auto">
              {isSending ? t('app.report.sending') : t(`app.documents.${mode}Submit`)}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  )
}
